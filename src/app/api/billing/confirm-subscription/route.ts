import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getStripeServerClient } from "@/lib/stripe/server";
import { matchPlanByStripePriceId } from "@/lib/billing/resolve-stripe-price";
import { emitSecurityEvent } from "@/lib/security/audit";
import { invalidateEntitlementsCache } from "@/lib/security/authorize";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { extractClientIp, verifyCsrfOrigin } from "@/lib/security/session";

const confirmSubscriptionSchema = z
  .object({
    subscriptionId: z
      .string()
      .trim()
      .regex(/^sub_[A-Za-z0-9_]+$/, "subscriptionId inválido.")
      .optional(),
    paymentIntentId: z
      .string()
      .trim()
      .regex(/^pi_[A-Za-z0-9_]+$/, "paymentIntentId inválido.")
      .optional(),
  })
  .refine((v) => Boolean(v.subscriptionId || v.paymentIntentId), {
    message: "Informe subscriptionId ou paymentIntentId.",
  });

const PLAN_LABELS: Record<string, string> = {
  start: "Start",
  starter: "Start",
  professional: "Professional",
  business: "Business",
};

function extractPeriodTimestamps(sub: Stripe.Subscription): {
  start: string | null;
  end: string | null;
} {
  const item = sub.items?.data?.[0];
  const rawStart = item?.current_period_start;
  const rawEnd = item?.current_period_end;
  return {
    start: typeof rawStart === "number" ? new Date(rawStart * 1000).toISOString() : null,
    end: typeof rawEnd === "number" ? new Date(rawEnd * 1000).toISOString() : null,
  };
}

export async function POST(req: NextRequest) {
  const requestId = req.headers.get("x-request-id") || crypto.randomUUID();
  const ipAddress = extractClientIp(req);

  try {
    if (!verifyCsrfOrigin(req)) {
      return NextResponse.json({ error: "CSRF validation failed" }, { status: 403 });
    }

    const supabase = await createSupabaseServerClient();
    const admin = createSupabaseAdminClient();
    const stripe = getStripeServerClient();

    if (!supabase || !admin || !stripe) {
      return NextResponse.json(
        { error: "Serviço de pagamento temporariamente indisponível." },
        { status: 503 }
      );
    }

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    const rl = await checkRateLimit("api", `confirm-sub:${user.id}`, {
      limit: 20,
      windowSeconds: 60,
    });
    if (!rl.allowed) return buildRateLimitResponse(rl);

    const rawBody = await req.json().catch(() => ({}));
    const parsed = confirmSubscriptionSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Assinatura inválida.", code: "invalid_subscription_id" },
        { status: 400 }
      );
    }

    if (parsed.data.paymentIntentId && !parsed.data.subscriptionId) {
      const pi = await stripe.paymentIntents.retrieve(parsed.data.paymentIntentId);
      const orgId = (pi.metadata?.organization_id || "").trim() || null;
      if (!orgId) {
        return NextResponse.json(
          { error: "Workspace não encontrado no pagamento." },
          { status: 400 }
        );
      }

      const [{ data: orgMember }, { data: profile }] = await Promise.all([
        admin
          .from("organization_members")
          .select("role")
          .eq("organization_id", orgId)
          .eq("user_id", user.id)
          .maybeSingle(),
        admin
          .from("profiles")
          .select("is_super_admin, onboarding_concluido_em")
          .eq("id", user.id)
          .maybeSingle(),
      ]);

      const isOwnerOrAdmin =
        Boolean(profile?.is_super_admin) ||
        orgMember?.role === "owner" ||
        orgMember?.role === "admin" ||
        pi.metadata?.user_id === user.id;

      if (!isOwnerOrAdmin) {
        return NextResponse.json(
          { error: "Acesso negado a este pagamento." },
          { status: 403 }
        );
      }

      if (pi.status !== "succeeded") {
        return NextResponse.json(
          {
            error: "Pagamento pendente de confirmação pela operadora.",
            code: "payment_pending",
            paymentIntentStatus: pi.status,
          },
          { status: 409 }
        );
      }

      const { data: plansList } = await admin
        .from("plans")
        .select("id, slug, stripe_price_id, limits, provider_ids");
      const allPlans = (plansList ?? []) as Array<{ id: string; slug: string }>;
      const hintedSlug = (pi.metadata?.plan_slug ?? "").toLowerCase();
      const normSlug = hintedSlug === "start" ? "starter" : hintedSlug;
      const resolvedPlan =
        allPlans.find((p) => p.id === pi.metadata?.plan_id) ||
        allPlans.find((p) => p.slug.toLowerCase() === normSlug) ||
        null;

      const { data: tenantRow } = await admin
        .from("tenants")
        .select("id")
        .eq("organization_id", orgId)
        .limit(1)
        .maybeSingle();
      const tenantId = pi.metadata?.tenant_id ?? tenantRow?.id ?? null;
      const billingInterval = pi.metadata?.billing_interval ?? "annual";
      const periodDays = billingInterval === "biennial" ? 730 : 365;
      const now = new Date();
      const nowIso = now.toISOString();
      const periodEndIso = new Date(now.getTime() + periodDays * 86_400_000).toISOString();
      const customerId = typeof pi.customer === "string" ? pi.customer : null;

      await admin.from("subscriptions").upsert(
        {
          organization_id: orgId,
          ...(tenantId ? { tenant_id: tenantId } : {}),
          ...(resolvedPlan?.id ? { plan_id: resolvedPlan.id } : {}),
          provider: "stripe",
          ...(customerId
            ? { provider_customer_id: customerId, stripe_customer_id: customerId }
            : {}),
          status: "active",
          trial_ends_at: null,
          read_only_mode: false,
          ai_paused: false,
          ai_paused_reason: null,
          current_period_start: nowIso,
          current_period_end: periodEndIso,
          cancel_at_period_end: true,
          metadata: {
            payment_mode: "installments_upfront",
            payment_intent_id: pi.id,
            billing_interval: billingInterval,
          },
          updated_at: nowIso,
        },
        { onConflict: "organization_id" }
      );

      await admin
        .from("organizations")
        .update({
          is_active: true,
          plan_status: "active",
          onboarding_completed: true,
          ...(customerId ? { stripe_customer_id: customerId } : {}),
          updated_at: nowIso,
        })
        .eq("id", orgId);

      await admin
        .from("profiles")
        .update({
          is_active: true,
          plan_status: "active",
          ...(customerId ? { stripe_customer_id: customerId } : {}),
          ...(!profile?.onboarding_concluido_em ? { onboarding_concluido_em: nowIso } : {}),
          updated_at: nowIso,
        })
        .eq("id", user.id);

      if (tenantId) {
        await admin
          .from("tenants")
          .update({
            ...(resolvedPlan?.slug ? { plano: resolvedPlan.slug } : {}),
            ia_ativa: true,
            atualizado_em: nowIso,
          })
          .eq("id", tenantId);
      }

      await admin.rpc("refresh_workspace_entitlements", { p_organization_id: orgId });
      invalidateEntitlementsCache(orgId);

      const slug = resolvedPlan?.slug ?? "professional";
      return NextResponse.json(
        {
          ok: true,
          status: "active",
          planSlug: slug,
          planName: PLAN_LABELS[slug.toLowerCase()] || "Professional",
          interval: billingInterval,
          organizationId: orgId,
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    const sub = await stripe.subscriptions.retrieve(parsed.data.subscriptionId!, {
      expand: ["latest_invoice"],
    });

    const orgId = (sub.metadata?.organization_id || "").trim() || null;
    if (!orgId) {
      return NextResponse.json(
        { error: "Workspace não encontrado na assinatura." },
        { status: 400 }
      );
    }

    // Strict multi-tenant ownership verification
    const [{ data: orgMember }, { data: profile }] = await Promise.all([
      admin
        .from("organization_members")
        .select("role")
        .eq("organization_id", orgId)
        .eq("user_id", user.id)
        .maybeSingle(),
      admin
        .from("profiles")
        .select("is_super_admin, onboarding_concluido_em")
        .eq("id", user.id)
        .maybeSingle(),
    ]);

    const isOwnerOrAdmin =
      Boolean(profile?.is_super_admin) ||
      orgMember?.role === "owner" ||
      orgMember?.role === "admin" ||
      sub.metadata?.user_id === user.id;

    if (!isOwnerOrAdmin) {
      await emitSecurityEvent({
        organizationId: orgId,
        requestId,
        actorUserId: user.id,
        eventType: "billing_confirm_subscription_forbidden",
        resource: "api:billing:write",
        severity: "warning",
        ipAddress,
        metadata: { subscriptionId: parsed.data.subscriptionId },
      });
      return NextResponse.json(
        { error: "Acesso negado a esta assinatura." },
        { status: 403 }
      );
    }

    const latestInvoice =
      sub.latest_invoice && typeof sub.latest_invoice === "object"
        ? (sub.latest_invoice as Stripe.Invoice)
        : null;

    const isPaid =
      sub.status === "active" || latestInvoice?.status === "paid";

    if (!isPaid) {
      return NextResponse.json(
        {
          error: "Pagamento pendente de confirmação pela operadora.",
          code: "payment_pending",
          subscriptionStatus: sub.status,
          invoiceStatus: latestInvoice?.status ?? null,
        },
        { status: 409 }
      );
    }

    const priceId = sub.items?.data?.[0]?.price?.id ?? null;
    const period = extractPeriodTimestamps(sub);

    const { data: plansList } = await admin
      .from("plans")
      .select("id, slug, stripe_price_id, limits, provider_ids");

    const allPlans = (plansList ?? []) as Array<{
      id: string;
      slug: string;
      stripe_price_id?: string | null;
      limits?: unknown;
      provider_ids?: unknown;
    }>;

    let resolvedPlan: { id: string; slug: string } | null = null;
    const hintedPlanId = sub.metadata?.plan_id ?? null;
    if (hintedPlanId) {
      const match = allPlans.find((p) => p.id === hintedPlanId);
      if (match) resolvedPlan = { id: match.id, slug: match.slug };
    }
    if (!resolvedPlan && priceId) {
      resolvedPlan = matchPlanByStripePriceId(allPlans, priceId);
    }
    const hintedSlug = (sub.metadata?.plan_slug ?? "").toLowerCase();
    if (!resolvedPlan && hintedSlug) {
      const norm = hintedSlug === "start" ? "starter" : hintedSlug;
      const match = allPlans.find((p) => p.slug.toLowerCase() === norm);
      if (match) resolvedPlan = { id: match.id, slug: match.slug };
    }

    const { data: tenantRow } = await admin
      .from("tenants")
      .select("id")
      .eq("organization_id", orgId)
      .limit(1)
      .maybeSingle();
    const tenantId = sub.metadata?.tenant_id ?? tenantRow?.id ?? null;

    const nowIso = new Date().toISOString();
    const customerId = typeof sub.customer === "string" ? sub.customer : null;

    await admin.from("subscriptions").upsert(
      {
        organization_id: orgId,
        ...(tenantId ? { tenant_id: tenantId } : {}),
        ...(resolvedPlan?.id ? { plan_id: resolvedPlan.id } : {}),
        provider: "stripe",
        ...(customerId
          ? { provider_customer_id: customerId, stripe_customer_id: customerId }
          : {}),
        provider_subscription_id: sub.id,
        stripe_subscription_id: sub.id,
        ...(priceId ? { stripe_price_id: priceId } : {}),
        status: "active",
        trial_ends_at: null,
        read_only_mode: false,
        ai_paused: false,
        ai_paused_reason: null,
        ...(period.start ? { current_period_start: period.start } : {}),
        ...(period.end ? { current_period_end: period.end } : {}),
        cancel_at_period_end: Boolean(sub.cancel_at_period_end),
        updated_at: nowIso,
      },
      { onConflict: "organization_id" }
    );

    const { data: orgRow } = await admin
      .from("organizations")
      .update({
        is_active: true,
        plan_status: "active",
        onboarding_completed: true,
        ...(customerId ? { stripe_customer_id: customerId } : {}),
        updated_at: nowIso,
      })
      .eq("id", orgId)
      .select("owner_id")
      .maybeSingle();

    const targetOwnerId = orgRow?.owner_id || user.id;
    await admin
      .from("profiles")
      .update({
        is_active: true,
        plan_status: "active",
        ...(customerId ? { stripe_customer_id: customerId } : {}),
        ...(!profile?.onboarding_concluido_em ? { onboarding_concluido_em: nowIso } : {}),
        updated_at: nowIso,
      })
      .eq("id", targetOwnerId);

    if (tenantId) {
      await admin
        .from("tenants")
        .update({
          ...(resolvedPlan?.slug ? { plano: resolvedPlan.slug } : {}),
          ia_ativa: true,
          atualizado_em: nowIso,
        })
        .eq("id", tenantId);
    }

    await admin.rpc("refresh_workspace_entitlements", { p_organization_id: orgId });
    invalidateEntitlementsCache(orgId);

    await emitSecurityEvent({
      organizationId: orgId,
      requestId,
      actorUserId: user.id,
      eventType: "stripe_billing:custom_subscription_confirmed",
      resource: "api:billing:write",
      severity: "info",
      ipAddress,
      metadata: {
        subscriptionId: sub.id,
        planSlug: resolvedPlan?.slug ?? null,
      },
    });

    const slug = resolvedPlan?.slug ?? "professional";
    return NextResponse.json(
      {
        ok: true,
        status: "active",
        planSlug: slug,
        planName: PLAN_LABELS[slug.toLowerCase()] || "Professional",
        interval: sub.metadata?.billing_interval ?? "monthly",
        organizationId: orgId,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erro ao confirmar assinatura.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
