import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getStripeServerClient } from "@/lib/stripe/server";
import { readServerEnv } from "@/lib/env";
import {
  isValidPlanSlug,
  toDbPlanSlug,
  type BillingInterval,
} from "@/lib/billing/plan-catalog";
import { PLAN_CATALOG, normalizePlanSlug } from "../../../../../config/plans";
import {
  resolveStripePriceIdFromPlan,
  type SupportedCurrency,
} from "@/lib/billing/resolve-stripe-price";
import { checkoutRequestSchema } from "@/lib/security/validation";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { extractClientIp, verifyCsrfOrigin } from "@/lib/security/session";
import { emitSecurityEvent } from "@/lib/security/audit";

const PLAN_LABELS: Record<string, string> = {
  start: "Start",
  starter: "Start",
  professional: "Professional",
  business: "Business",
};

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

async function extractClientSecret(
  stripe: Stripe,
  subscription: Stripe.Subscription
): Promise<{ clientSecret: string | null; amountMinor: number | null }> {
  const latestInvoice = subscription.latest_invoice;
  if (!latestInvoice) return { clientSecret: null, amountMinor: null };

  const invoiceObj =
    typeof latestInvoice === "string"
      ? await stripe.invoices.retrieve(latestInvoice, {
          expand: ["confirmation_secret", "payment_intent"],
        })
      : latestInvoice;

  const amountMinor =
    typeof invoiceObj.amount_due === "number" ? invoiceObj.amount_due : null;

  // Stripe SDK v23+ API exposes invoice.confirmation_secret.client_secret
  const confirmationSecret = (
    invoiceObj as unknown as {
      confirmation_secret?: { client_secret?: string | null } | null;
    }
  ).confirmation_secret?.client_secret;

  if (confirmationSecret && typeof confirmationSecret === "string") {
    return { clientSecret: confirmationSecret, amountMinor };
  }

  // Fallback for classic invoices API exposing invoice.payment_intent
  const rawPi = (
    invoiceObj as unknown as {
      payment_intent?: string | Stripe.PaymentIntent | null;
    }
  ).payment_intent;

  if (rawPi && typeof rawPi === "object" && typeof rawPi.client_secret === "string") {
    return { clientSecret: rawPi.client_secret, amountMinor };
  }

  if (typeof rawPi === "string" && rawPi.startsWith("pi_")) {
    const pi = await stripe.paymentIntents.retrieve(rawPi);
    if (pi.client_secret) {
      return { clientSecret: pi.client_secret, amountMinor };
    }
  }

  // Fallback: check invoice payments array if present on newer Stripe API versions
  const invoicePayments = (
    invoiceObj as unknown as {
      payments?: {
        data?: Array<{
          payment?: { payment_intent?: string | Stripe.PaymentIntent | null } | null;
        }>;
      };
    }
  ).payments?.data;

  if (Array.isArray(invoicePayments)) {
    for (const p of invoicePayments) {
      const piRef = p?.payment?.payment_intent;
      if (piRef && typeof piRef === "object" && typeof piRef.client_secret === "string") {
        return { clientSecret: piRef.client_secret, amountMinor };
      }
      if (typeof piRef === "string" && piRef.startsWith("pi_")) {
        const pi = await stripe.paymentIntents.retrieve(piRef);
        if (pi.client_secret) {
          return { clientSecret: pi.client_secret, amountMinor };
        }
      }
    }
  }

  return { clientSecret: null, amountMinor };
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
        { error: "Credenciais do Supabase não configuradas neste ambiente." },
        { status: 503 }
      );
    }

    if (!stripe) {
      return NextResponse.json(
        { error: "Chave secreta da Stripe não configurada neste ambiente." },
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

    const rl = await checkRateLimit("api", `sub-intent:${user.id}`, {
      limit: 15,
      windowSeconds: 60,
    });
    if (!rl.allowed) {
      return buildRateLimitResponse(rl);
    }

    const rawBody = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const parsedBody = checkoutRequestSchema.safeParse(rawBody);
    if (!parsedBody.success) {
      return NextResponse.json(
        { error: "Seleção de plano inválida.", details: parsedBody.error.flatten() },
        { status: 400 }
      );
    }

    const rawPlanSlug = parsedBody.data.planSlug;
    const billingInterval: BillingInterval = parsedBody.data.billingInterval;
    const currency = parsedBody.data.currency;
    const installmentsEnabled = Boolean(rawBody?.installmentsEnabled);

    if (!isValidPlanSlug(rawPlanSlug)) {
      return NextResponse.json({ error: "Plano inválido." }, { status: 400 });
    }
    const planSlug = toDbPlanSlug(rawPlanSlug);

    // Resolve plan strictly from trusted database catalog (never trust client prices)
    const { data: plan, error: planError } = await admin
      .from("plans")
      .select("*")
      .eq("slug", planSlug)
      .eq("is_active", true)
      .maybeSingle();

    if (planError || !plan) {
      return NextResponse.json({ error: "Plano não encontrado no catálogo." }, { status: 404 });
    }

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

    // Ensure user has an organization; enforce owner-only when membership already exists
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
          eventType: "billing_subscription_intent_forbidden_role",
          resource: "api:billing:write",
          severity: "warning",
          ipAddress,
          metadata: { role: membership.role },
        });
        return NextResponse.json(
          { error: "Apenas o proprietário do workspace pode alterar o plano.", code: "forbidden" },
          { status: 403 }
        );
      }
      organizationId = membership.organization_id;
    } else {
      const displayName = user.user_metadata?.full_name
        ? `${user.user_metadata.full_name}'s Workspace`
        : "Meu Workspace FLOWIK";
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
        return NextResponse.json(
          { error: "Falha ao inicializar workspace para pagamento." },
          { status: 500 }
        );
      }
      organizationId = newOrg.id;
      await admin.from("organization_members").insert({
        organization_id: organizationId,
        user_id: user.id,
        role: "owner",
      });
    }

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

    const publishableKey =
      readServerEnv("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY") ||
      process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ||
      "";

    // Optional BRL upfront card installments (up to 12x) for annual/biennial plans
    let installmentsFallback = false;
    if (
      normalizedCurrency === "BRL" &&
      (billingInterval === "annual" || billingInterval === "biennial") &&
      installmentsEnabled
    ) {
      const canonical = normalizePlanSlug(planSlug) ?? "professional";
      const brlSet = PLAN_CATALOG[canonical].prices.BRL;
      const totalBrl =
        billingInterval === "biennial" ? brlSet.biennialTotal : brlSet.annualTotal;
      const amountCentavos = Math.round(totalBrl * 100);

      if (amountCentavos > 0) {
        try {
          const pi = await stripe.paymentIntents.create({
            amount: amountCentavos,
            currency: "brl",
            customer: stripeCustomerId,
            allowed_payment_method_types: ["card"],
            payment_method_options: {
              card: {
                installments: {
                  enabled: true,
                },
              },
            },
            setup_future_usage: "off_session",
            description: `Flowik ${PLAN_LABELS[plan.slug.toLowerCase()] || plan.name} (${
              billingInterval === "biennial" ? "24 meses" : "Anual"
            }) — parcelamento em até 12x`,
            metadata: {
              user_id: user.id,
              organization_id: organizationId,
              ...(tenantId ? { tenant_id: tenantId } : {}),
              plan_id: plan.id,
              plan_slug: plan.slug,
              billing_interval: billingInterval,
              currency: "BRL",
              payment_mode: "installments_upfront",
              source: "flowik_custom_checkout",
            },
          });

          if (pi.client_secret) {
            return NextResponse.json(
              {
                clientSecret: pi.client_secret,
                paymentIntentId: pi.id,
                subscriptionId: pi.id,
                paymentMode: "installments_upfront",
                installmentsEnabled: true,
                installmentsFallback: false,
                publishableKey,
                planSlug: plan.slug,
                planName: PLAN_LABELS[plan.slug.toLowerCase()] || plan.name,
                billingInterval,
                currency: normalizedCurrency,
                amountMinor: amountCentavos,
                organizationId,
              },
              { headers: { "Cache-Control": "no-store" } }
            );
          }
        } catch (err) {
          console.warn(
            "[subscription-intent] BRL installments unavailable on Stripe account, falling back to recurring subscription:",
            err instanceof Error ? err.message : String(err)
          );
          installmentsFallback = true;
        }
      }
    }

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

    // Reuse a recent incomplete subscription for the same customer+price to prevent double billing
    let existingIncomplete: Stripe.Subscription | null = null;
    try {
      const recentSubs = await stripe.subscriptions.list({
        customer: stripeCustomerId,
        status: "incomplete",
        limit: 5,
        expand: ["data.latest_invoice.confirmation_secret", "data.latest_invoice.payment_intent"],
      });
      const cutoffSec = Math.floor(Date.now() / 1000) - 30 * 60;
      existingIncomplete =
        recentSubs.data.find(
          (s) =>
            s.created >= cutoffSec &&
            s.items.data.some((item) => item.price?.id === stripePriceId)
        ) ?? null;
    } catch {
      // Non-fatal; fallback to idempotent create below
    }

    const idempotencyBucket = Math.floor(Date.now() / (10 * 60 * 1000));
    const subIdempotencyKey = `flowik_sub_${organizationId}_${plan.slug}_${billingInterval}_${normalizedCurrency}_${idempotencyBucket}`;

    const createIncompleteSub = (customerId: string, priceId: string, attemptIdx: number) =>
      stripe.subscriptions.create(
        {
          customer: customerId,
          items: [{ price: priceId, quantity: 1 }],
          payment_behavior: "default_incomplete",
          payment_settings: {
            save_default_payment_method: "on_subscription",
          },
          metadata: {
            user_id: user.id,
            organization_id: organizationId,
            ...(tenantId ? { tenant_id: tenantId } : {}),
            plan_id: plan.id,
            plan_slug: plan.slug,
            billing_interval: billingInterval,
            currency: normalizedCurrency,
            source: "flowik_custom_checkout",
          },
          expand: ["latest_invoice.confirmation_secret", "latest_invoice.payment_intent"],
        },
        {
          idempotencyKey:
            attemptIdx === 0 ? subIdempotencyKey : `${subIdempotencyKey}_r${attemptIdx}`,
        }
      );

    let activeCustomerId = stripeCustomerId;
    let activePriceId = stripePriceId;
    let triedCustomerRecovery = false;
    let triedPriceLookupRecovery = false;
    let subscription: Stripe.Subscription | null = existingIncomplete;

    for (let attempt = 0; attempt < 3 && !subscription; attempt++) {
      try {
        subscription = await createIncompleteSub(activeCustomerId, activePriceId, attempt);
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
            lookup_keys: [currencyLookupKey, defaultLookupKey],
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
          return NextResponse.json(
            {
              error:
                "Os preços deste plano não correspondem ao modo Stripe configurado no servidor. Verifique STRIPE_SECRET_KEY.",
              code: "stripe_price_mode_mismatch",
            },
            { status: 422 }
          );
        }
        throw err;
      }
    }

    if (!subscription) {
      return NextResponse.json(
        { error: "Não foi possível iniciar a assinatura na Stripe." },
        { status: 500 }
      );
    }

    const { clientSecret, amountMinor } = await extractClientSecret(stripe, subscription);
    if (!clientSecret) {
      return NextResponse.json(
        {
          error:
            "A Stripe não retornou o token seguro de pagamento para este plano. Tente o checkout alternativo.",
          code: "missing_client_secret",
        },
        { status: 502 }
      );
    }

    // Record pending subscription intent only if workspace is not already active/trialing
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
          provider_subscription_id: subscription.id,
          stripe_customer_id: activeCustomerId,
          stripe_subscription_id: subscription.id,
          stripe_price_id: activePriceId,
          status: "pending",
        },
        { onConflict: "organization_id" }
      );
    }

    return NextResponse.json(
      {
        clientSecret,
        subscriptionId: subscription.id,
        paymentMode: "recurring",
        installmentsEnabled: false,
        installmentsFallback,
        publishableKey,
        planSlug: plan.slug,
        planName: PLAN_LABELS[plan.slug.toLowerCase()] || plan.name,
        billingInterval,
        currency: normalizedCurrency,
        amountMinor,
        organizationId,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Falha ao iniciar pagamento.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
