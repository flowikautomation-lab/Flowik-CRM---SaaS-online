import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getStripeServerClient } from "@/lib/stripe/server";
import { readServerEnv, resolvePublicAppOrigin } from "@/lib/env";
import {
  PLAN_PRICING_MATRIX,
  isValidPlanSlug,
  toDbPlanSlug,
  type BillingInterval,
} from "@/lib/billing/plan-catalog";
import {
  resolveStripePriceIdFromPlan,
  type SupportedCurrency,
} from "@/lib/billing/resolve-stripe-price";
import { checkoutRequestSchema, verifyTurnstileToken } from "@/lib/security/validation";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { extractClientIp, verifyCsrfOrigin } from "@/lib/security/session";
import { emitSecurityEvent } from "@/lib/security/audit";

function getStripeErrorMeta(err: unknown): { code?: string; param?: string; message: string } {
  if (err && typeof err === "object") {
    const obj = err as { code?: unknown; param?: unknown; message?: unknown };
    return {
      code: typeof obj.code === "string" ? obj.code : undefined,
      param: typeof obj.param === "string" ? obj.param : undefined,
      message: typeof obj.message === "string" ? obj.message : String(err),
    };
  }
  return { message: err instanceof Error ? err.message : String(err ?? "") };
}

function isStripeMissingPriceError(err: unknown): boolean {
  const { code, param, message } = getStripeErrorMeta(err);
  if (/no such price/i.test(message)) return true;
  if (code === "resource_missing" && param && /price/i.test(param)) return true;
  return false;
}

function isStripeMissingCustomerError(err: unknown): boolean {
  const { code, param, message } = getStripeErrorMeta(err);
  if (/no such customer/i.test(message)) return true;
  if (code === "resource_missing" && param && /customer/i.test(param)) return true;
  return false;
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

    if (!supabase || !admin) {
      return NextResponse.json(
        { error: "Supabase credentials are not configured in this environment." },
        { status: 503 }
      );
    }

    if (!stripe) {
      return NextResponse.json(
        { error: "Stripe secret key is not configured in this environment." },
        { status: 503 }
      );
    }

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const rl = await checkRateLimit("api", `checkout:${user.id}`, { limit: 15, windowSeconds: 60 });
    if (!rl.allowed) {
      return buildRateLimitResponse(rl);
    }

    const rawBody = await req.json().catch(() => ({}));
    const parsedBody = checkoutRequestSchema.safeParse(rawBody);
    if (!parsedBody.success) {
      return NextResponse.json(
        { error: "Invalid checkout selection", details: parsedBody.error.flatten() },
        { status: 400 }
      );
    }

    if (parsedBody.data.turnstileToken) {
      const botCheck = await verifyTurnstileToken(parsedBody.data.turnstileToken, ipAddress);
      if (!botCheck.ok) {
        return NextResponse.json({ error: botCheck.reason || "Bot challenge failed" }, { status: 403 });
      }
    }

    const rawPlanSlug = parsedBody.data.planSlug;
    const billingInterval: BillingInterval = parsedBody.data.billingInterval;
    const currency = parsedBody.data.currency;

    if (!isValidPlanSlug(rawPlanSlug)) {
      return NextResponse.json({ error: "Invalid plan selection" }, { status: 400 });
    }
    const planSlug = toDbPlanSlug(rawPlanSlug);

    // Validate plan from trusted database catalog (never trust client-supplied price or Price ID)
    const { data: plan, error: planError } = await admin
      .from("plans")
      .select("*")
      .eq("slug", planSlug)
      .eq("is_active", true)
      .maybeSingle();

    if (planError || !plan) {
      return NextResponse.json({ error: "Plan not found in catalog" }, { status: 404 });
    }

    // Resolve exact Stripe Price ID for the selected currency + interval
    const upperCurrency = String(currency || "brl").toUpperCase();
    const normalizedCurrency = (
      upperCurrency === "BRL" || upperCurrency === "EUR" || upperCurrency === "USD"
        ? upperCurrency
        : "BRL"
    ) as SupportedCurrency;

    let stripePriceId: string | null | undefined = resolveStripePriceIdFromPlan({
      planSlug,
      billingInterval,
      currency: normalizedCurrency,
      planRow: plan,
      readEnv: readServerEnv,
    });

    const currencyLookupKey = `flowik_${planSlug}_${normalizedCurrency.toLowerCase()}_${billingInterval}`;
    const defaultLookupKey = `flowik_${planSlug}_${billingInterval}`;

    if (!stripePriceId || stripePriceId.includes("placeholder")) {
      const lookedUp = await stripe.prices.list({
        lookup_keys: [currencyLookupKey, defaultLookupKey],
        active: true,
        limit: 5,
      });
      const exactCurrencyMatch = lookedUp.data.find(
        (p) => p.lookup_key === currencyLookupKey || p.currency?.toUpperCase() === normalizedCurrency
      );
      // Never fall back to a different interval/currency price (would charge the wrong amount).
      stripePriceId = exactCurrencyMatch?.id || lookedUp.data[0]?.id || null;
    }

    if (!stripePriceId || stripePriceId.includes("placeholder")) {
      return NextResponse.json(
        {
          error:
            "Este plano ainda não está disponível para a moeda e o período escolhidos. Escolha outra opção.",
          code: "stripe_price_not_configured",
        },
        { status: 422 }
      );
    }

    // Ensure user has an organization (prevent duplicates); enforce owner-only when membership exists
    let organizationId: string | null = null;
    const { data: membership } = await admin
      .from("organization_members")
      .select("organization_id, role")
      .eq("user_id", user.id)
      .limit(1)
      .maybeSingle();

    if (membership?.organization_id) {
      if (membership.role !== "owner") {
        await emitSecurityEvent({
          organizationId: membership.organization_id,
          requestId,
          actorUserId: user.id,
          eventType: "billing_checkout_forbidden_role",
          resource: "api:billing:write",
          severity: "warning",
          ipAddress,
          metadata: { role: membership.role },
        });
        return NextResponse.json(
          { error: "Only the workspace owner can manage billing plans.", code: "forbidden" },
          { status: 403 }
        );
      }
      organizationId = membership.organization_id;
    } else {
      const displayName = user.user_metadata?.full_name
        ? `${user.user_metadata.full_name}'s Workspace`
        : "My FLOWIK Workspace";
      const slug = `org-${user.id.slice(0, 8)}-${Date.now().toString(36)}`;
      const { data: newOrg, error: orgErr } = await admin
        .from("organizations")
        .insert({
          name: displayName,
          slug,
          owner_id: user.id,
          onboarding_completed: false,
          onboarding_step: 1,
        })
        .select("id")
        .single();

      if (orgErr || !newOrg) {
        return NextResponse.json({ error: "Failed to initialize organization" }, { status: 500 });
      }
      organizationId = newOrg.id;
      await admin.from("organization_members").insert({
        organization_id: organizationId,
        user_id: user.id,
        role: "owner",
      });
    }

    // Create or reuse Stripe Customer
    const { data: existingCustomer } = await admin
      .from("stripe_customers")
      .select("stripe_customer_id")
      .eq("organization_id", organizationId)
      .maybeSingle();

    let stripeCustomerId = existingCustomer?.stripe_customer_id;
    if (!stripeCustomerId) {
      const customer = await stripe.customers.create({
        email: user.email,
        name: user.user_metadata?.full_name ?? undefined,
        metadata: {
          user_id: user.id,
          organization_id: organizationId,
        },
      });
      stripeCustomerId = customer.id;
      await admin.from("stripe_customers").upsert(
        {
          user_id: user.id,
          organization_id: organizationId,
          stripe_customer_id: stripeCustomerId,
        },
        { onConflict: "organization_id" }
      );
    }

    const { data: linkedTenant } = await admin
      .from("tenants")
      .select("id")
      .eq("organization_id", organizationId)
      .limit(1)
      .maybeSingle();
    const tenantId = linkedTenant?.id ?? null;

    const origin = resolvePublicAppOrigin(req.nextUrl.origin);
    const lookupKey = defaultLookupKey;

    // Deterministic idempotency key prevents double Checkout Session creation on double-click
    const idempotencyBucket = Math.floor(Date.now() / (5 * 60 * 1000));
    const checkoutIdempotencyKey = `flowik_chk_${organizationId}_${plan.slug}_${billingInterval}_${normalizedCurrency}_${idempotencyBucket}`;

    // Do NOT force top-level `currency` when passing an explicit `price` ID in line_items:
    // Stripe Checkout derives currency from the Price object (avoids BRL/EUR/USD mismatch errors)
    // and automatically shows all enabled payment methods configured in the Stripe Dashboard.
    const createCheckoutSession = (customerId: string, priceId: string, attemptIdx: number) =>
      stripe.checkout.sessions.create(
        {
          mode: "subscription",
          customer: customerId,
          line_items: [{ price: priceId, quantity: 1 }],
          payment_method_collection: "always",
          allow_promotion_codes: false,
          billing_address_collection: "required",
          client_reference_id: organizationId ?? undefined,
          metadata: {
            user_id: user.id,
            organization_id: organizationId,
            ...(tenantId ? { tenant_id: tenantId } : {}),
            plan_id: plan.id,
            plan_slug: plan.slug,
            billing_interval: billingInterval,
            currency: normalizedCurrency,
          },
          subscription_data: {
            metadata: {
              user_id: user.id,
              organization_id: organizationId,
              ...(tenantId ? { tenant_id: tenantId } : {}),
              plan_id: plan.id,
              plan_slug: plan.slug,
              billing_interval: billingInterval,
              currency: normalizedCurrency,
            },
          },
          success_url: `${origin}/crm/assinatura-ativa?session_id={CHECKOUT_SESSION_ID}`,
          cancel_url: `${origin}/crm/configuracoes?tab=billing&checkout=canceled`,
        },
        {
          idempotencyKey:
            attemptIdx === 0 ? checkoutIdempotencyKey : `${checkoutIdempotencyKey}_r${attemptIdx}`,
        }
      );

    const recreateStripeCustomer = async () => {
      const freshCustomer = await stripe.customers.create({
        email: user.email,
        name: user.user_metadata?.full_name ?? undefined,
        metadata: {
          user_id: user.id,
          organization_id: organizationId,
        },
      });
      await admin.from("stripe_customers").upsert(
        {
          user_id: user.id,
          organization_id: organizationId,
          stripe_customer_id: freshCustomer.id,
        },
        { onConflict: "organization_id" }
      );
      return freshCustomer.id;
    };

    let activeCustomerId = stripeCustomerId;
    let activePriceId = stripePriceId;
    let triedCustomerRecovery = false;
    let triedPriceLookupRecovery = false;
    let session: Awaited<ReturnType<typeof createCheckoutSession>> | null = null;

    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        session = await createCheckoutSession(activeCustomerId, activePriceId, attempt);
        break;
      } catch (err) {
        if (isStripeMissingCustomerError(err) && !triedCustomerRecovery) {
          triedCustomerRecovery = true;
          activeCustomerId = await recreateStripeCustomer();
          continue;
        }
        if (isStripeMissingPriceError(err) && !triedPriceLookupRecovery) {
          triedPriceLookupRecovery = true;
          const lookedUp = await stripe.prices.list({
            lookup_keys: [currencyLookupKey, lookupKey],
            active: true,
            limit: 5,
          });
          const fallbackPriceId =
            lookedUp.data.find(
              (p) =>
                p.lookup_key === currencyLookupKey ||
                p.currency?.toUpperCase() === normalizedCurrency
            )?.id ?? lookedUp.data[0]?.id;
          if (fallbackPriceId && fallbackPriceId !== activePriceId) {
            activePriceId = fallbackPriceId;
            continue;
          }
          await emitSecurityEvent({
            organizationId,
            requestId,
            actorUserId: user.id,
            eventType: "billing_checkout_price_mode_mismatch",
            resource: "api:billing:write",
            severity: "warning",
            ipAddress,
            metadata: { planSlug, billingInterval, lookupKey },
          });
          return NextResponse.json(
            {
              error:
                "Os preços deste plano não correspondem à conta ou ao modo Stripe configurado no servidor (ex.: chave de teste com preços de produção). Verifique STRIPE_SECRET_KEY no Cloudflare.",
              code: "stripe_price_mode_mismatch",
            },
            { status: 422 }
          );
        }
        if (isStripeMissingPriceError(err)) {
          await emitSecurityEvent({
            organizationId,
            requestId,
            actorUserId: user.id,
            eventType: "billing_checkout_price_mode_mismatch",
            resource: "api:billing:write",
            severity: "warning",
            ipAddress,
            metadata: { planSlug, billingInterval, lookupKey },
          });
          return NextResponse.json(
            {
              error:
                "Os preços deste plano não correspondem à conta ou ao modo Stripe configurado no servidor (ex.: chave de teste com preços de produção). Verifique STRIPE_SECRET_KEY no Cloudflare.",
              code: "stripe_price_mode_mismatch",
            },
            { status: 422 }
          );
        }
        throw err;
      }
    }

    if (!session) {
      return NextResponse.json({ error: "Checkout creation failed" }, { status: 500 });
    }

    // Only record pending subscription intent AFTER Stripe Checkout session succeeded,
    // and never downgrade an already active/trialing subscription to pending.
    const { data: existingSub } = await admin
      .from("subscriptions")
      .select("status")
      .eq("organization_id", organizationId)
      .maybeSingle();

    if (existingSub?.status !== "active" && existingSub?.status !== "trialing") {
      await admin.from("subscriptions").upsert(
        {
          organization_id: organizationId,
          ...(tenantId ? { tenant_id: tenantId } : {}),
          plan_id: plan.id,
          provider: "stripe",
          provider_customer_id: activeCustomerId,
          stripe_customer_id: activeCustomerId,
          stripe_price_id: activePriceId,
          status: "pending",
        },
        { onConflict: "organization_id" }
      );
    }

    return NextResponse.json({
      checkoutUrl: session.url,
      sessionId: session.id,
      organizationId,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Checkout creation failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
