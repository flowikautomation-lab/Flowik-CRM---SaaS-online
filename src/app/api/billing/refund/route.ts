import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getStripeServerClient } from "@/lib/stripe/server";
import { readServerEnv } from "@/lib/env";
import {
  authorizeWorkspaceRequest,
  invalidateEntitlementsCache,
} from "@/lib/security/authorize";
import { checkRateLimit, buildRateLimitResponse } from "@/lib/security/rate-limit";
import { emitSecurityEvent } from "@/lib/security/audit";

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

interface RefundEligibility {
  eligible: boolean;
  withinWindow: boolean;
  daysRemaining: number;
  purchasedAt: string | null;
  refundDeadlineAt: string | null;
  amountCents: number | null;
  currency: string;
  planSlug: string | null;
  alreadyRefunded: boolean;
  reason?: string;
}

interface SubscriptionRow {
  id: string;
  organization_id: string;
  tenant_id: string | null;
  plan_slug: string | null;
  status: string | null;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  provider_subscription_id: string | null;
  current_period_start: string | null;
  current_period_end: string | null;
  created_at: string | null;
  metadata: Record<string, unknown> | null;
}

interface PaidInvoiceDetails {
  invoiceId: string;
  paidAtMs: number;
  amountCents: number;
  currency: string;
  paymentIntentId: string | null;
  chargeId: string | null;
}

function getIdString(
  val: string | { id: string } | null | undefined
): string | null {
  if (!val) return null;
  if (typeof val === "string") return val;
  if (typeof val === "object" && typeof val.id === "string") return val.id;
  return null;
}

async function resolvePaidInvoiceDetails(
  stripe: Stripe,
  sub: SubscriptionRow
): Promise<PaidInvoiceDetails | null> {
  const stripeSubId = sub.stripe_subscription_id || sub.provider_subscription_id || null;
  const listParams: Stripe.InvoiceListParams = stripeSubId
    ? {
        subscription: stripeSubId,
        status: "paid",
        limit: 10,
        expand: ["data.payments"],
      }
    : sub.stripe_customer_id
      ? {
          customer: sub.stripe_customer_id,
          status: "paid",
          limit: 10,
          expand: ["data.payments"],
        }
      : { limit: 1 };

  if (stripeSubId || sub.stripe_customer_id) {
    const list = await stripe.invoices.list(listParams);
    const paidInvoices = list.data.filter(
      (inv) => inv.status === "paid" && (inv.amount_paid || 0) > 0
    );
    if (paidInvoices.length > 0) {
      // Use the earliest paid invoice for the subscription when checking the 7-day statutory window
      const ordered = [...paidInvoices].sort((a, b) => a.created - b.created);
      const target = ordered[0];
      const paidAtSeconds = target.status_transitions?.paid_at || target.created;

      const invAny = target as unknown as {
        payment_intent?: string | { id: string } | null;
        charge?: string | { id: string } | null;
        payments?: {
          data?: Array<{
            payment?: { payment_intent?: string | { id: string } | null } | null;
          }>;
        };
      };

      let piId = getIdString(invAny.payment_intent);
      if (!piId && Array.isArray(invAny.payments?.data)) {
        for (const p of invAny.payments.data) {
          const found = getIdString(p?.payment?.payment_intent);
          if (found) {
            piId = found;
            break;
          }
        }
      }

      return {
        invoiceId: target.id,
        paidAtMs: paidAtSeconds * 1000,
        amountCents: target.amount_paid,
        currency: (target.currency || "brl").toUpperCase(),
        paymentIntentId: piId,
        chargeId: getIdString(invAny.charge),
      };
    }
  }

  // Fallback for upfront BRL installment PaymentIntents (no recurring Stripe invoice)
  const metaPiId =
    typeof sub.metadata?.payment_intent_id === "string"
      ? sub.metadata.payment_intent_id.trim()
      : null;
  if (metaPiId && metaPiId.startsWith("pi_")) {
    const pi = await stripe.paymentIntents.retrieve(metaPiId);
    if (pi.status === "succeeded" && (pi.amount_received || pi.amount) > 0) {
      return {
        invoiceId: pi.id,
        paidAtMs: pi.created * 1000,
        amountCents: pi.amount_received || pi.amount,
        currency: (pi.currency || "brl").toUpperCase(),
        paymentIntentId: pi.id,
        chargeId: getIdString(pi.latest_charge as string | { id: string } | null),
      };
    }
  }

  if (sub.stripe_customer_id) {
    const pis = await stripe.paymentIntents.list({
      customer: sub.stripe_customer_id,
      limit: 10,
    });
    const succeededPi = pis.data
      .filter((p) => p.status === "succeeded" && (p.amount_received || p.amount) > 0)
      .sort((a, b) => a.created - b.created)[0];
    if (succeededPi) {
      return {
        invoiceId: succeededPi.id,
        paidAtMs: succeededPi.created * 1000,
        amountCents: succeededPi.amount_received || succeededPi.amount,
        currency: (succeededPi.currency || "brl").toUpperCase(),
        paymentIntentId: succeededPi.id,
        chargeId: getIdString(succeededPi.latest_charge as string | { id: string } | null),
      };
    }
  }

  return null;
}

async function loadSubscriptionRow(
  admin: NonNullable<ReturnType<typeof createSupabaseAdminClient>>,
  organizationId: string
): Promise<SubscriptionRow | null> {
  const { data, error } = await admin
    .from("subscriptions")
    .select(
      "id, organization_id, tenant_id, plan_id, status, stripe_customer_id, stripe_subscription_id, provider_subscription_id, current_period_start, current_period_end, created_at, metadata"
    )
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !data) return null;

  let planSlug: string | null = null;
  if (data.plan_id) {
    const { data: planRow } = await admin
      .from("plans")
      .select("slug")
      .eq("id", data.plan_id)
      .maybeSingle();
    planSlug = typeof planRow?.slug === "string" ? planRow.slug : null;
  }

  return {
    id: String(data.id),
    organization_id: String(data.organization_id),
    tenant_id: data.tenant_id ? String(data.tenant_id) : null,
    plan_slug: planSlug,
    status: data.status ? String(data.status) : null,
    stripe_customer_id: data.stripe_customer_id ? String(data.stripe_customer_id) : null,
    stripe_subscription_id: data.stripe_subscription_id ? String(data.stripe_subscription_id) : null,
    provider_subscription_id: data.provider_subscription_id ? String(data.provider_subscription_id) : null,
    current_period_start: data.current_period_start ? String(data.current_period_start) : null,
    current_period_end: data.current_period_end ? String(data.current_period_end) : null,
    created_at: data.created_at ? String(data.created_at) : null,
    metadata: (data.metadata as Record<string, unknown> | null) || null,
  };
}

async function computeEligibility(
  stripe: Stripe | null,
  sub: SubscriptionRow | null
): Promise<{ eligibility: RefundEligibility; invoice: PaidInvoiceDetails | null }> {
  if (!sub) {
    return {
      invoice: null,
      eligibility: {
        eligible: false,
        withinWindow: false,
        daysRemaining: 0,
        purchasedAt: null,
        refundDeadlineAt: null,
        amountCents: null,
        currency: "BRL",
        planSlug: null,
        alreadyRefunded: false,
        reason: "Nenhuma assinatura paga encontrada para esta organização.",
      },
    };
  }

  const meta = (sub.metadata || {}) as Record<string, unknown>;
  const alreadyRefunded = Boolean(meta.refunded_7d_at || meta.stripe_refund_id);
  if (alreadyRefunded) {
    return {
      invoice: null,
      eligibility: {
        eligible: false,
        withinWindow: false,
        daysRemaining: 0,
        purchasedAt: typeof meta.refunded_7d_at === "string" ? meta.refunded_7d_at : null,
        refundDeadlineAt: null,
        amountCents: null,
        currency: "BRL",
        planSlug: sub.plan_slug,
        alreadyRefunded: true,
        reason: "O reembolso de 7 dias já foi processado para esta assinatura.",
      },
    };
  }

  const statusLower = (sub.status || "").toLowerCase();
  if (statusLower === "trialing" || statusLower === "pending") {
    return {
      invoice: null,
      eligibility: {
        eligible: false,
        withinWindow: false,
        daysRemaining: 0,
        purchasedAt: null,
        refundDeadlineAt: null,
        amountCents: null,
        currency: "BRL",
        planSlug: sub.plan_slug,
        alreadyRefunded: false,
        reason: "Sua conta está em período de teste gratuito sem cobrança efetuada.",
      },
    };
  }

  if (statusLower !== "active" && statusLower !== "past_due") {
    return {
      invoice: null,
      eligibility: {
        eligible: false,
        withinWindow: false,
        daysRemaining: 0,
        purchasedAt: sub.current_period_start,
        refundDeadlineAt: null,
        amountCents: null,
        currency: "BRL",
        planSlug: sub.plan_slug,
        alreadyRefunded: false,
        reason: "Apenas assinaturas ativas são elegíveis ao reembolso de 7 dias.",
      },
    };
  }

  let invoice: PaidInvoiceDetails | null = null;
  if (stripe) {
    try {
      invoice = await resolvePaidInvoiceDetails(stripe, sub);
    } catch {
      invoice = null;
    }
  }
  const fallbackStartMs = sub.current_period_start
    ? new Date(sub.current_period_start).getTime()
    : sub.created_at
      ? new Date(sub.created_at).getTime()
      : NaN;

  // Prefer Stripe paid invoice timestamp when present, otherwise real DB subscription start
  const paidAtMs = invoice?.paidAtMs ?? fallbackStartMs;
  if (!Number.isFinite(paidAtMs)) {
    return {
      invoice,
      eligibility: {
        eligible: false,
        withinWindow: false,
        daysRemaining: 0,
        purchasedAt: null,
        refundDeadlineAt: null,
        amountCents: invoice?.amountCents ?? null,
        currency: invoice?.currency ?? "BRL",
        planSlug: sub.plan_slug,
        alreadyRefunded: false,
        reason: "Não foi possível confirmar a data do pagamento na Stripe.",
      },
    };
  }

  const elapsedMs = Date.now() - paidAtMs;
  const deadlineMs = paidAtMs + SEVEN_DAYS_MS;
  const withinWindow = elapsedMs >= -60_000 && elapsedMs <= SEVEN_DAYS_MS;
  const daysRemaining = withinWindow
    ? Math.max(1, Math.ceil((deadlineMs - Date.now()) / (24 * 60 * 60 * 1000)))
    : 0;

  return {
    invoice,
    eligibility: {
      eligible: withinWindow && Boolean(invoice),
      withinWindow,
      daysRemaining,
      purchasedAt: new Date(paidAtMs).toISOString(),
      refundDeadlineAt: new Date(deadlineMs).toISOString(),
      amountCents: invoice?.amountCents ?? null,
      currency: invoice?.currency ?? "BRL",
      planSlug: sub.plan_slug,
      alreadyRefunded: false,
      reason: !withinWindow
        ? "O prazo legal de 7 dias corridos após a contratação foi encerrado."
        : !invoice
          ? "Nenhuma fatura paga foi encontrada na Stripe para estorno automático."
          : undefined,
    },
  };
}

export async function GET(req: NextRequest) {
  try {
    const authz = await authorizeWorkspaceRequest(req, "api:billing:manage", {
      skipCsrf: true,
      requireReauth: false,
    });
    if (!authz.ok) return authz.response;

    const admin = createSupabaseAdminClient();
    const stripe = getStripeServerClient();
    if (!admin) {
      return NextResponse.json(
        { error: "Banco de dados indisponível no momento." },
        { status: 503 }
      );
    }

    const sub = await loadSubscriptionRow(admin, authz.ctx.organizationId);
    const { eligibility } = await computeEligibility(stripe, sub);
    return NextResponse.json(eligibility);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erro ao verificar elegibilidade de reembolso." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const authz = await authorizeWorkspaceRequest(req, "api:billing:manage", {
      requireReauth: readServerEnv("FLOWIK_ENFORCE_STRICT_REAUTH") === "true",
    });
    if (!authz.ok) return authz.response;

    if (authz.ctx.role !== "owner") {
      return NextResponse.json(
        { error: "Apenas o proprietário (Owner) da conta pode solicitar reembolso." },
        { status: 403 }
      );
    }

    const rl = await checkRateLimit("api", `billing-refund:${authz.ctx.userId}`, {
      limit: 5,
      windowSeconds: 300,
    });
    if (!rl.allowed) return buildRateLimitResponse(rl);

    const admin = createSupabaseAdminClient();
    const stripe = getStripeServerClient();
    if (!admin || !stripe) {
      return NextResponse.json(
        { error: "Supabase e Stripe precisam estar configurados." },
        { status: 503 }
      );
    }

    let userReason = "";
    try {
      const body = (await req.json()) as { reason?: unknown };
      if (typeof body?.reason === "string") {
        userReason = body.reason.trim().slice(0, 400);
      }
    } catch {
      // Optional body
    }

    const sub = await loadSubscriptionRow(admin, authz.ctx.organizationId);
    const { eligibility, invoice } = await computeEligibility(stripe, sub);

    if (!sub || !eligibility.eligible || !invoice) {
      return NextResponse.json(
        {
          error:
            eligibility.reason ||
            "O prazo legal de 7 dias para reembolso automático já expirou ou não há pagamento elegível.",
          code: eligibility.alreadyRefunded ? "already_refunded" : "refund_not_eligible",
        },
        { status: 422 }
      );
    }

    // Resolve payment_intent or charge (in newer Stripe API versions invoices may only expose payment list)
    let paymentIntentId = invoice.paymentIntentId;
    let chargeId = invoice.chargeId;

    if (!paymentIntentId && !chargeId && sub.stripe_customer_id) {
      const charges = await stripe.charges.list({
        customer: sub.stripe_customer_id,
        limit: 10,
      });
      const matchingCharge = charges.data.find(
        (ch) => ch.paid && !ch.refunded && ch.amount === invoice.amountCents
      );
      if (matchingCharge) {
        chargeId = matchingCharge.id;
        paymentIntentId = getIdString(matchingCharge.payment_intent);
      }
    }

    if (!paymentIntentId && !chargeId) {
      return NextResponse.json(
        {
          error:
            "Não encontramos o identificador da transação na Stripe para estorno automático. Fale com suporte@flowik.online.",
          code: "missing_charge_reference",
        },
        { status: 422 }
      );
    }

    const refundParams: Stripe.RefundCreateParams = paymentIntentId
      ? {
          payment_intent: paymentIntentId,
          reason: "requested_by_customer",
          metadata: {
            organization_id: authz.ctx.organizationId,
            user_id: authz.ctx.userId,
            policy: "cdc_7_days",
          },
        }
      : {
          charge: chargeId!,
          reason: "requested_by_customer",
          metadata: {
            organization_id: authz.ctx.organizationId,
            user_id: authz.ctx.userId,
            policy: "cdc_7_days",
          },
        };

    const refund = await stripe.refunds.create(refundParams, {
      idempotencyKey: `refund7d:${authz.ctx.organizationId}:${invoice.invoiceId}`,
    });

    const stripeSubId = sub.stripe_subscription_id || sub.provider_subscription_id;
    if (stripeSubId) {
      try {
        await stripe.subscriptions.cancel(stripeSubId);
      } catch {
        // Subscription may already be canceled on Stripe
      }
    }

    const nowIso = new Date().toISOString();
    const nextMeta = {
      ...(sub.metadata || {}),
      refunded_7d_at: nowIso,
      stripe_refund_id: refund.id,
      refund_reason: userReason || "requested_by_customer",
      refund_invoice_id: invoice.invoiceId,
    };

    await admin
      .from("subscriptions")
      .update({
        status: "canceled",
        cancel_at_period_end: false,
        read_only_mode: true,
        ai_paused: true,
        ai_paused_reason: "refund_7d",
        metadata: nextMeta,
      })
      .eq("id", sub.id)
      .eq("organization_id", authz.ctx.organizationId);

    // Sync canceled state to organizations, profiles & tenants
    const { data: orgRow } = await admin
      .from("organizations")
      .update({
        is_active: false,
        plan_status: "canceled",
        updated_at: nowIso,
      })
      .eq("id", authz.ctx.organizationId)
      .select("owner_id")
      .maybeSingle();

    if (orgRow?.owner_id) {
      await admin
        .from("profiles")
        .update({
          is_active: false,
          plan_status: "canceled",
          updated_at: nowIso,
        })
        .eq("id", orgRow.owner_id);
    }

    await admin
      .from("tenants")
      .update({
        ia_ativa: false,
        plano: "canceled",
        atualizado_em: nowIso,
      })
      .eq("organization_id", authz.ctx.organizationId);

    // Cancel any pending affiliate commissions tied to this refunded organization
    const { data: orgReferrals } = await admin
      .from("affiliate_referrals")
      .select("id")
      .eq("referred_organization_id", authz.ctx.organizationId);
    const referralIds = (orgReferrals || [])
      .map((r) => String((r as { id?: string }).id || ""))
      .filter(Boolean);
    if (referralIds.length > 0) {
      await admin
        .from("affiliate_commissions")
        .update({ status: "cancelled" })
        .in("referral_id", referralIds)
        .eq("status", "pending");
    }

    // Refresh workspace entitlements cache immediately
    try {
      await admin.rpc("refresh_workspace_entitlements", {
        p_organization_id: authz.ctx.organizationId,
      });
    } catch {
      // ignore if RPC fails transiently
    }
    invalidateEntitlementsCache(authz.ctx.organizationId);

    // Audit trail
    await admin.from("billing_events").insert({
      provider: "stripe",
      event_id: refund.id,
      tipo: "subscription.refunded_7d",
      tenant_id: sub.tenant_id,
      organization_id: authz.ctx.organizationId,
      status: "processed",
      payload: {
        refund_id: refund.id,
        refund_status: refund.status,
        invoice_id: invoice.invoiceId,
        amount_cents: refund.amount,
        currency: refund.currency,
        reason: userReason || "requested_by_customer",
        actor_user_id: authz.ctx.userId,
      },
      processado_em: nowIso,
    });

    await emitSecurityEvent({
      organizationId: authz.ctx.organizationId,
      requestId: authz.ctx.requestId,
      actorUserId: authz.ctx.userId,
      eventType: "billing_refund_7d_executed",
      resource: "api:billing:manage",
      severity: "warning",
      ipAddress: authz.ctx.ipAddress,
    });

    return NextResponse.json({
      ok: true,
      refundId: refund.id,
      status: refund.status,
      message:
        "Reembolso integral solicitado com sucesso. O estorno aparecerá na sua fatura ou conta conforme o prazo da operadora.",
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Não foi possível processar o reembolso agora. Tente novamente ou fale com suporte@flowik.online.",
      },
      { status: 500 }
    );
  }
}
