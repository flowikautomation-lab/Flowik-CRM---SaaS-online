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

const confirmSchema = z.object({
  sessionId: z
    .string()
    .trim()
    .regex(/^cs_(test|live)_[A-Za-z0-9_]+$/, "sessionId inválido."),
});

const PLAN_LABELS: Record<string, string> = {
  start: "Start",
  starter: "Start",
  professional: "Professional",
  business: "Business",
};

function extractPeriodTimestamps(sub: Stripe.Subscription | null): {
  start: string | null;
  end: string | null;
} {
  if (!sub) return { start: null, end: null };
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

    const rl = await checkRateLimit("api", `confirm-checkout:${user.id}`, {
      limit: 20,
      windowSeconds: 60,
    });
    if (!rl.allowed) return buildRateLimitResponse(rl);

    const rawBody = await req.json().catch(() => ({}));
    const parsed = confirmSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Sessão de checkout inválida.", code: "invalid_session_id" },
        { status: 400 }
      );
    }

    const session = await stripe.checkout.sessions.retrieve(parsed.data.sessionId, {
      expand: ["subscription"],
    });

    const orgId =
      (session.metadata?.organization_id || session.client_reference_id || "").trim() || null;

    if (!orgId) {
      return NextResponse.json(
        { error: "Workspace não encontrado na sessão de pagamento." },
        { status: 400 }
      );
    }

    // Strict multi-tenant ownership verification (zero cross-tenant leakage)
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
      session.metadata?.user_id === user.id;

    if (!isOwnerOrAdmin) {
      await emitSecurityEvent({
        organizationId: orgId,
        requestId,
        actorUserId: user.id,
        eventType: "billing_confirm_checkout_forbidden",
        resource: "api:billing:write",
        severity: "warning",
        ipAddress,
        metadata: { sessionId: parsed.data.sessionId },
      });
      return NextResponse.json(
        { error: "Acesso negado a esta sessão de pagamento." },
        { status: 403 }
      );
    }

    if (session.status !== "complete") {
      return NextResponse.json(
        {
          error: "O pagamento ainda está sendo processado. Aguarde alguns instantes.",
          code: "checkout_incomplete",
          sessionStatus: session.status,
        },
        { status: 409 }
      );
    }

    const paidOrConfirmed =
      session.payment_status === "paid" || session.payment_status === "no_payment_required";
    if (!paidOrConfirmed) {
      return NextResponse.json(
        {
          error: "Pagamento pendente de confirmação pela operadora.",
          code: "payment_pending",
          paymentStatus: session.payment_status,
        },
        { status: 409 }
      );
    }

    const sub =
      session.subscription && typeof session.subscription === "object"
        ? (session.subscription as Stripe.Subscription)
        : session.subscription
        ? await stripe.subscriptions.retrieve(String(session.subscription))
        : null;

    const priceId = sub?.items?.data?.[0]?.price?.id ?? null;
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
    const hintedPlanId = session.metadata?.plan_id ?? sub?.metadata?.plan_id ?? null;
    if (hintedPlanId) {
      const match = allPlans.find((p) => p.id === hintedPlanId);
      if (match) resolvedPlan = { id: match.id, slug: match.slug };
    }
    if (!resolvedPlan && priceId) {
      resolvedPlan = matchPlanByStripePriceId(allPlans, priceId);
    }
    const hintedSlug = (session.metadata?.plan_slug ?? sub?.metadata?.plan_slug ?? "").toLowerCase();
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
    const tenantId = session.metadata?.tenant_id ?? tenantRow?.id ?? null;

    const nowIso = new Date().toISOString();
    const customerId =
      typeof sub?.customer === "string"
        ? sub.customer
        : typeof session.customer === "string"
        ? session.customer
        : null;

    await admin.from("subscriptions").upsert(
      {
        organization_id: orgId,
        ...(tenantId ? { tenant_id: tenantId } : {}),
        ...(resolvedPlan?.id ? { plan_id: resolvedPlan.id } : {}),
        provider: "stripe",
        ...(customerId
          ? { provider_customer_id: customerId, stripe_customer_id: customerId }
          : {}),
        ...(sub?.id
          ? { provider_subscription_id: sub.id, stripe_subscription_id: sub.id }
          : {}),
        ...(priceId ? { stripe_price_id: priceId } : {}),
        status: "active",
        trial_ends_at: null,
        read_only_mode: false,
        ai_paused: false,
        ai_paused_reason: null,
        ...(period.start ? { current_period_start: period.start } : {}),
        ...(period.end ? { current_period_end: period.end } : {}),
        cancel_at_period_end: Boolean(sub?.cancel_at_period_end),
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
      eventType: "stripe_billing:checkout_confirmed_active",
      resource: "api:billing:write",
      severity: "info",
      ipAddress,
      metadata: {
        sessionId: parsed.data.sessionId,
        planSlug: resolvedPlan?.slug ?? null,
        subscriptionId: sub?.id ?? null,
      },
    });

    const slug = resolvedPlan?.slug ?? "professional";
    return NextResponse.json(
      {
        ok: true,
        status: "active",
        planSlug: slug,
        planName: PLAN_LABELS[slug.toLowerCase()] || "Professional",
        interval: session.metadata?.billing_interval ?? sub?.metadata?.billing_interval ?? "monthly",
        organizationId: orgId,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erro ao confirmar assinatura.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
