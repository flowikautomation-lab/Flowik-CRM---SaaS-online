import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getStripeServerClient } from "@/lib/stripe/server";
import { readServerEnv } from "@/lib/env";
import { mapStripeStatusToLocal } from "@/lib/billing/subscription-state";
import { matchPlanByStripePriceId } from "@/lib/billing/resolve-stripe-price";
import { emitSecurityEvent } from "@/lib/security/audit";
import { invalidateEntitlementsCache } from "@/lib/security/authorize";
import { extractClientIp } from "@/lib/security/session";
import { recordAffiliateCommissionForPayment } from "@/lib/affiliates/commission";
import { dispatchPostPaymentNotifications } from "@/lib/billing/post-payment-notifications";

const MAX_REPLAY_AGE_SECONDS = 300;

const HANDLED_EVENTS = new Set([
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.paused",
  "customer.subscription.resumed",
  "invoice.paid",
  "invoice.payment_failed",
  "payment_intent.succeeded",
  "charge.refunded",
]);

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

function parseStripeTimestamp(sigHeader: string): number | null {
  const match = sigHeader.match(/(?:^|,)t=(\d+)/);
  return match ? Number(match[1]) : null;
}

type AdminClient = NonNullable<ReturnType<typeof createSupabaseAdminClient>>;

async function resolvePlanFromDb(
  admin: AdminClient,
  hints: {
    planId?: string | null;
    planSlug?: string | null;
    priceId?: string | null;
  }
): Promise<{ id: string; slug: string } | null> {
  const { data: plans } = await admin
    .from("plans")
    .select("id, slug, stripe_price_id, limits, provider_ids");

  const list = (plans ?? []) as Array<{
    id: string;
    slug: string;
    stripe_price_id?: string | null;
    limits?: unknown;
    provider_ids?: unknown;
  }>;

  if (hints.planId) {
    const byId = list.find((p) => p.id === hints.planId);
    if (byId) return { id: byId.id, slug: byId.slug };
  }

  if (hints.priceId) {
    const byPrice = matchPlanByStripePriceId(list, hints.priceId);
    if (byPrice) return byPrice;
  }

  if (hints.planSlug) {
    const normalized =
      hints.planSlug.trim().toLowerCase() === "start"
        ? "starter"
        : hints.planSlug.trim().toLowerCase();
    const bySlug = list.find((p) => p.slug.toLowerCase() === normalized);
    if (bySlug) return { id: bySlug.id, slug: bySlug.slug };
  }

  return null;
}

async function resolveTenantIdByOrg(admin: AdminClient, orgId: string): Promise<string | null> {
  const { data } = await admin
    .from("tenants")
    .select("id")
    .eq("organization_id", orgId)
    .limit(1)
    .maybeSingle();
  return data?.id ?? null;
}

async function recordBillingEventAudit(
  admin: AdminClient,
  params: {
    eventId: string;
    eventType: string;
    organizationId: string;
    tenantId?: string | null;
    payload: Record<string, unknown>;
    status?: string;
  }
): Promise<void> {
  try {
    await admin.from("billing_events").upsert(
      {
        provider: "stripe",
        event_id: params.eventId,
        tipo: params.eventType,
        organization_id: params.organizationId,
        ...(params.tenantId ? { tenant_id: params.tenantId } : {}),
        payload: params.payload,
        status: params.status || "processado",
        processado_em: new Date().toISOString(),
      },
      { onConflict: "provider,event_id" }
    );
  } catch {
    // Non-fatal audit insert
  }
}

async function cancelPendingAffiliateCommissionsForOrg(
  admin: AdminClient,
  organizationId: string
): Promise<void> {
  try {
    const { data: referrals } = await admin
      .from("affiliate_referrals")
      .select("id")
      .eq("referred_organization_id", organizationId);
    const referralIds = (referrals || [])
      .map((r) => String((r as { id?: string }).id || ""))
      .filter(Boolean);
    if (referralIds.length > 0) {
      await admin
        .from("affiliate_commissions")
        .update({ status: "cancelled" })
        .in("referral_id", referralIds)
        .eq("status", "pending");
    }
  } catch {
    // Non-fatal
  }
}

export async function POST(req: NextRequest) {
  const requestId = req.headers.get("x-request-id") || crypto.randomUUID();
  const ipAddress = extractClientIp(req);
  const signature = req.headers.get("stripe-signature");
  const webhookSecret = readServerEnv("STRIPE_WEBHOOK_SECRET");
  const stripe = getStripeServerClient();
  const admin = createSupabaseAdminClient();

  if (!signature || !webhookSecret || !stripe || !admin) {
    return NextResponse.json(
      { error: "Webhook configuration or signature missing" },
      { status: 400 }
    );
  }

  // Strict replay protection before verifying HMAC payload
  const sigTs = parseStripeTimestamp(signature);
  if (!sigTs || Math.abs(Math.floor(Date.now() / 1000) - sigTs) > MAX_REPLAY_AGE_SECONDS) {
    await emitSecurityEvent({
      requestId,
      actorType: "webhook",
      eventType: "stripe_webhook_replay_rejected",
      resource: "api:webhooks:stripe",
      severity: "warning",
      ipAddress,
      metadata: { sigTs },
    });
    return NextResponse.json({ error: "Stale webhook timestamp" }, { status: 400 });
  }

  const rawBody = await req.text();

  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(
      rawBody,
      signature,
      webhookSecret,
      MAX_REPLAY_AGE_SECONDS
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid signature";
    await emitSecurityEvent({
      requestId,
      actorType: "webhook",
      eventType: "stripe_webhook_invalid_signature",
      resource: "api:webhooks:stripe",
      severity: "critical",
      ipAddress,
      metadata: { reason: message },
    });
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const { data: existingEvent } = await admin
    .from("webhook_events")
    .select("id, processing_status")
    .eq("stripe_event_id", event.id)
    .maybeSingle();

  if (existingEvent?.processing_status === "processed") {
    return NextResponse.json({ received: true, duplicate: true });
  }

  await admin.from("webhook_events").upsert(
    {
      stripe_event_id: event.id,
      event_type: event.type,
      processing_status: "processing",
    },
    { onConflict: "stripe_event_id" }
  );

  if (!HANDLED_EVENTS.has(event.type)) {
    await admin
      .from("webhook_events")
      .update({ processing_status: "ignored", processed_at: new Date().toISOString() })
      .eq("stripe_event_id", event.id);
    return NextResponse.json({ received: true, ignored: true });
  }

  let affectedOrgId: string | null = null;

  try {
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": {
        const session = event.data.object as Stripe.Checkout.Session;
        const orgId = session.metadata?.organization_id ?? session.client_reference_id;
        if (orgId && session.subscription) {
          affectedOrgId = orgId;
          const sub = await stripe.subscriptions.retrieve(String(session.subscription));
          const priceId = sub.items.data[0]?.price?.id ?? null;
          const period = extractPeriodTimestamps(sub);
          const resolvedPlan = await resolvePlanFromDb(admin, {
            planId: session.metadata?.plan_id ?? sub.metadata?.plan_id ?? null,
            planSlug: session.metadata?.plan_slug ?? sub.metadata?.plan_slug ?? null,
            priceId,
          });
          const tenantId =
            session.metadata?.tenant_id ??
            sub.metadata?.tenant_id ??
            (await resolveTenantIdByOrg(admin, orgId));

          const mappedStatus = mapStripeStatusToLocal(sub.status);
          const isOperational = mappedStatus === "active" || mappedStatus === "trialing";

          await admin.from("subscriptions").upsert(
            {
              organization_id: orgId,
              ...(tenantId ? { tenant_id: tenantId } : {}),
              plan_id: resolvedPlan?.id ?? null,
              provider: "stripe",
              provider_customer_id: String(sub.customer),
              provider_subscription_id: sub.id,
              stripe_customer_id: String(sub.customer),
              stripe_subscription_id: sub.id,
              stripe_price_id: priceId,
              status: mappedStatus,
              trial_ends_at: sub.trial_end ? new Date(sub.trial_end * 1000).toISOString() : null,
              read_only_mode: !isOperational,
              ai_paused: !isOperational,
              ai_paused_reason: isOperational ? null : "subscription_inactive",
              current_period_start: period.start,
              current_period_end: period.end,
              cancel_at_period_end: Boolean(sub.cancel_at_period_end),
            },
            { onConflict: "organization_id" }
          );

          if (typeof session.amount_total === "number" && session.amount_total > 0) {
            const billingInterval =
              session.metadata?.billing_interval ?? sub.metadata?.billing_interval ?? null;
            await recordBillingEventAudit(admin, {
              eventId: event.id,
              eventType: event.type,
              organizationId: orgId,
              tenantId,
              payload: {
                sessionId: session.id,
                subscriptionId: sub.id,
                amountTotal: session.amount_total,
                currency: session.currency,
                planSlug: resolvedPlan?.slug ?? null,
                billingInterval,
              },
            });
            await recordAffiliateCommissionForPayment({
              admin,
              stripeEventId: event.id,
              stripeObjectId: session.id,
              organizationId: orgId,
              planSlug: resolvedPlan?.slug ?? session.metadata?.plan_slug ?? null,
              currency: session.currency ?? "brl",
              saleAmountCents: session.amount_total,
              billingInterval,
            }).catch(() => undefined);
            if (isOperational) {
              await dispatchPostPaymentNotifications({
                admin,
                stripeEventId: event.id,
                organizationId: orgId,
                planSlug: resolvedPlan?.slug ?? session.metadata?.plan_slug ?? null,
                billingInterval,
                amountMinor: session.amount_total,
                currency: session.currency ?? "brl",
                buyerEmailHint: session.customer_details?.email ?? session.customer_email ?? null,
                buyerUserIdHint: session.metadata?.user_id ?? sub.metadata?.user_id ?? null,
              }).catch(() => undefined);
            }
          }
        }
        break;
      }
      case "checkout.session.async_payment_failed": {
        const session = event.data.object as Stripe.Checkout.Session;
        const orgId = session.metadata?.organization_id ?? session.client_reference_id;
        if (orgId) {
          affectedOrgId = orgId;
          await admin
            .from("subscriptions")
            .update({
              status: "past_due",
              read_only_mode: true,
              ai_paused: true,
              ai_paused_reason: "payment_failed",
            })
            .eq("organization_id", orgId);
        }
        break;
      }
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
      case "customer.subscription.paused":
      case "customer.subscription.resumed": {
        const sub = event.data.object as Stripe.Subscription;
        const priceId = sub.items?.data?.[0]?.price?.id ?? null;
        const status =
          event.type === "customer.subscription.deleted"
            ? "canceled"
            : event.type === "customer.subscription.paused"
              ? "paused"
              : mapStripeStatusToLocal(sub.status);
        const period = extractPeriodTimestamps(sub);
        const isOperational = status === "active" || status === "trialing";

        // Handle optional leads_500 extension addon subscription
        if (sub.metadata?.addon === "leads_500" && sub.metadata?.tenant_id) {
          await admin.from("subscription_addons").upsert(
            {
              tenant_id: sub.metadata.tenant_id,
              addon: "leads_500",
              status:
                event.type === "customer.subscription.deleted"
                  ? "expirado"
                  : sub.cancel_at_period_end
                    ? "cancelado"
                    : isOperational
                      ? "ativo"
                      : "expirado",
              provider_subscription_id: sub.id,
              valido_ate:
                period.end || new Date(Date.now() + 30 * 86_400_000).toISOString(),
              atualizado_em: new Date().toISOString(),
            },
            { onConflict: "tenant_id,addon" }
          );
          break;
        }

        let orgId = sub.metadata?.organization_id;
        if (!orgId) {
          const { data: customerRow } = await admin
            .from("stripe_customers")
            .select("organization_id")
            .eq("stripe_customer_id", String(sub.customer))
            .maybeSingle();
          orgId = customerRow?.organization_id;
        }
        if (!orgId) {
          const { data: subRow } = await admin
            .from("subscriptions")
            .select("organization_id")
            .eq("stripe_subscription_id", sub.id)
            .maybeSingle();
          orgId = subRow?.organization_id;
        }

        if (orgId) {
          affectedOrgId = orgId;
          const resolvedPlan = await resolvePlanFromDb(admin, {
            planId: sub.metadata?.plan_id ?? null,
            planSlug: sub.metadata?.plan_slug ?? null,
            priceId,
          });
          const tenantId = sub.metadata?.tenant_id ?? (await resolveTenantIdByOrg(admin, orgId));

          const { data: existingSub } = await admin
            .from("subscriptions")
            .select("plan_id")
            .eq("organization_id", orgId)
            .maybeSingle();

          const effectivePlanId = resolvedPlan?.id ?? existingSub?.plan_id ?? null;

          if (effectivePlanId) {
            await admin.from("subscriptions").upsert(
              {
                organization_id: orgId,
                ...(tenantId ? { tenant_id: tenantId } : {}),
                plan_id: effectivePlanId,
                provider: "stripe",
                provider_customer_id: String(sub.customer),
                provider_subscription_id: sub.id,
                stripe_customer_id: String(sub.customer),
                stripe_subscription_id: sub.id,
                stripe_price_id: priceId,
                status,
                trial_ends_at: sub.trial_end ? new Date(sub.trial_end * 1000).toISOString() : null,
                read_only_mode: !isOperational,
                ai_paused: !isOperational,
                ai_paused_reason: isOperational ? null : `subscription_${status}`,
                current_period_start: period.start,
                current_period_end: period.end,
                cancel_at_period_end: Boolean(sub.cancel_at_period_end),
              },
              { onConflict: "organization_id" }
            );
          } else {
            await admin
              .from("subscriptions")
              .update({
                ...(tenantId ? { tenant_id: tenantId } : {}),
                provider: "stripe",
                provider_customer_id: String(sub.customer),
                provider_subscription_id: sub.id,
                stripe_customer_id: String(sub.customer),
                stripe_subscription_id: sub.id,
                stripe_price_id: priceId,
                status,
                trial_ends_at: sub.trial_end ? new Date(sub.trial_end * 1000).toISOString() : null,
                read_only_mode: !isOperational,
                ai_paused: !isOperational,
                ai_paused_reason: isOperational ? null : `subscription_${status}`,
                current_period_start: period.start,
                current_period_end: period.end,
                cancel_at_period_end: Boolean(sub.cancel_at_period_end),
              })
              .eq("organization_id", orgId);
          }
        }
        break;
      }
      case "invoice.paid":
      case "invoice.payment_failed": {
        const invoice = event.data.object as Stripe.Invoice;
        const subRef = invoice.parent?.subscription_details?.subscription;
        const subId = typeof subRef === "string" ? subRef : subRef?.id;
        if (subId) {
          const sub = await stripe.subscriptions.retrieve(subId);
          const priceId = sub.items?.data?.[0]?.price?.id ?? null;
          const period = extractPeriodTimestamps(sub);
          const status =
            event.type === "invoice.payment_failed"
              ? "past_due"
              : mapStripeStatusToLocal(sub.status);
          const isOperational = status === "active" || status === "trialing";
          const resolvedPlan = await resolvePlanFromDb(admin, {
            planId: sub.metadata?.plan_id ?? null,
            planSlug: sub.metadata?.plan_slug ?? null,
            priceId,
          });

          const { data: updatedRows } = await admin
            .from("subscriptions")
            .update({
              ...(resolvedPlan?.id ? { plan_id: resolvedPlan.id } : {}),
              ...(priceId ? { stripe_price_id: priceId } : {}),
              provider: "stripe",
              provider_customer_id: String(sub.customer),
              provider_subscription_id: sub.id,
              status,
              read_only_mode: !isOperational,
              ai_paused: !isOperational,
              ai_paused_reason: isOperational ? null : "invoice_payment_failed",
              current_period_start: period.start,
              current_period_end: period.end,
            })
            .eq("stripe_subscription_id", sub.id)
            .select("organization_id");

          affectedOrgId = updatedRows?.[0]?.organization_id ?? null;

          // Fallback if invoice.paid arrived before stripe_subscription_id was persisted
          if (!affectedOrgId) {
            let fallbackOrgId = sub.metadata?.organization_id ?? null;
            if (!fallbackOrgId) {
              const { data: customerRow } = await admin
                .from("stripe_customers")
                .select("organization_id")
                .eq("stripe_customer_id", String(sub.customer))
                .maybeSingle();
              fallbackOrgId = customerRow?.organization_id ?? null;
            }
            if (fallbackOrgId) {
              affectedOrgId = fallbackOrgId;
              const tenantId =
                sub.metadata?.tenant_id ?? (await resolveTenantIdByOrg(admin, fallbackOrgId));
              await admin.from("subscriptions").upsert(
                {
                  organization_id: fallbackOrgId,
                  ...(tenantId ? { tenant_id: tenantId } : {}),
                  ...(resolvedPlan?.id ? { plan_id: resolvedPlan.id } : {}),
                  provider: "stripe",
                  provider_customer_id: String(sub.customer),
                  provider_subscription_id: sub.id,
                  stripe_customer_id: String(sub.customer),
                  stripe_subscription_id: sub.id,
                  stripe_price_id: priceId,
                  status,
                  read_only_mode: !isOperational,
                  ai_paused: !isOperational,
                  ai_paused_reason: isOperational ? null : "invoice_payment_failed",
                  current_period_start: period.start,
                  current_period_end: period.end,
                },
                { onConflict: "organization_id" }
              );
            }
          }

          // Reset AI credit counters on successful renewal invoice
          if (event.type === "invoice.paid" && affectedOrgId) {
            const billingInterval = sub.metadata?.billing_interval ?? null;
            const resolvedTenantId =
              sub.metadata?.tenant_id ?? (await resolveTenantIdByOrg(admin, affectedOrgId));
            if (typeof invoice.amount_paid === "number" && invoice.amount_paid > 0) {
              await recordBillingEventAudit(admin, {
                eventId: event.id,
                eventType: event.type,
                organizationId: affectedOrgId,
                tenantId: resolvedTenantId,
                payload: {
                  invoiceId: invoice.id,
                  subscriptionId: sub.id,
                  amountPaid: invoice.amount_paid,
                  currency: invoice.currency,
                  planSlug: resolvedPlan?.slug ?? null,
                  billingInterval,
                },
              });
              await recordAffiliateCommissionForPayment({
                admin,
                stripeEventId: event.id,
                stripeObjectId: invoice.id,
                organizationId: affectedOrgId,
                planSlug: resolvedPlan?.slug ?? sub.metadata?.plan_slug ?? null,
                currency: invoice.currency ?? "brl",
                saleAmountCents: invoice.amount_paid,
                billingInterval,
              }).catch(() => undefined);
              if (isOperational) {
                await dispatchPostPaymentNotifications({
                  admin,
                  stripeEventId: event.id,
                  organizationId: affectedOrgId,
                  planSlug: resolvedPlan?.slug ?? sub.metadata?.plan_slug ?? null,
                  billingInterval,
                  amountMinor: invoice.amount_paid,
                  currency: invoice.currency ?? "brl",
                  buyerEmailHint: invoice.customer_email ?? null,
                  buyerUserIdHint: sub.metadata?.user_id ?? null,
                }).catch(() => undefined);
              }
            }
          }
          if (event.type === "invoice.paid" && affectedOrgId && period.start && period.end) {
            try {
              await admin.from("usage_counters").upsert(
                {
                  organization_id: affectedOrgId,
                  period_start: period.start.slice(0, 10),
                  period_end: period.end.slice(0, 10),
                  ai_credits_used: 0,
                  ai_credits_reserved: 0,
                  leads_used: 0,
                },
                { onConflict: "organization_id,period_start" }
              );
            } catch {
              // Non-fatal: subscription status sync must still complete
            }
          }
        }
        break;
      }
      case "payment_intent.succeeded": {
        const pi = event.data.object as Stripe.PaymentIntent;
        if (pi.metadata?.payment_mode !== "installments_upfront") {
          break;
        }
        const orgId = pi.metadata?.organization_id ?? null;
        if (!orgId) break;
        affectedOrgId = orgId;
        const billingInterval = pi.metadata?.billing_interval ?? "annual";
        const periodDays = billingInterval === "biennial" ? 730 : 365;
        const now = new Date();
        const periodEnd = new Date(now.getTime() + periodDays * 86_400_000);
        const resolvedPlan = await resolvePlanFromDb(admin, {
          planId: pi.metadata?.plan_id ?? null,
          planSlug: pi.metadata?.plan_slug ?? null,
        });
        const tenantId =
          pi.metadata?.tenant_id ?? (await resolveTenantIdByOrg(admin, orgId));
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
            current_period_start: now.toISOString(),
            current_period_end: periodEnd.toISOString(),
            cancel_at_period_end: true,
            metadata: {
              payment_mode: "installments_upfront",
              payment_intent_id: pi.id,
              billing_interval: billingInterval,
            },
          },
          { onConflict: "organization_id" }
        );

        await recordBillingEventAudit(admin, {
          eventId: event.id,
          eventType: event.type,
          organizationId: orgId,
          tenantId,
          payload: {
            paymentIntentId: pi.id,
            amountReceived: pi.amount_received || pi.amount,
            currency: pi.currency,
            planSlug: resolvedPlan?.slug ?? pi.metadata?.plan_slug ?? null,
            billingInterval,
            paymentMode: "installments_upfront",
          },
        });

        const saleCents = pi.amount_received || pi.amount;
        if (typeof saleCents === "number" && saleCents > 0) {
          await recordAffiliateCommissionForPayment({
            admin,
            stripeEventId: event.id,
            stripeObjectId: pi.id,
            organizationId: orgId,
            planSlug: resolvedPlan?.slug ?? pi.metadata?.plan_slug ?? null,
            currency: pi.currency ?? "brl",
            saleAmountCents: saleCents,
            billingInterval,
          }).catch(() => undefined);

          await dispatchPostPaymentNotifications({
            admin,
            stripeEventId: event.id,
            organizationId: orgId,
            planSlug: resolvedPlan?.slug ?? pi.metadata?.plan_slug ?? null,
            billingInterval,
            amountMinor: saleCents,
            currency: pi.currency ?? "brl",
            buyerUserIdHint: pi.metadata?.user_id ?? null,
          }).catch(() => undefined);
        }
        break;
      }
      case "charge.refunded": {
        const charge = event.data.object as Stripe.Charge;
        if (!charge.refunded) break;
        const customerId = typeof charge.customer === "string" ? charge.customer : null;
        let orgId: string | null = null;
        if (customerId) {
          const { data: custRow } = await admin
            .from("stripe_customers")
            .select("organization_id")
            .eq("stripe_customer_id", customerId)
            .maybeSingle();
          orgId = custRow?.organization_id ?? null;
        }
        if (!orgId && typeof charge.payment_intent === "string") {
          const { data: subByPi } = await admin
            .from("subscriptions")
            .select("organization_id")
            .contains("metadata", { payment_intent_id: charge.payment_intent })
            .maybeSingle();
          orgId = subByPi?.organization_id ?? null;
        }
        if (orgId) {
          affectedOrgId = orgId;
          const nowIso = new Date().toISOString();
          await admin
            .from("subscriptions")
            .update({
              status: "canceled",
              read_only_mode: true,
              ai_paused: true,
              ai_paused_reason: "charge_refunded",
              updated_at: nowIso,
            })
            .eq("organization_id", orgId);

          await cancelPendingAffiliateCommissionsForOrg(admin, orgId);
          await recordBillingEventAudit(admin, {
            eventId: event.id,
            eventType: event.type,
            organizationId: orgId,
            payload: {
              chargeId: charge.id,
              amountRefunded: charge.amount_refunded,
              currency: charge.currency,
            },
            status: "estornado",
          });
        }
        break;
      }
    }

    if (affectedOrgId) {
      const { data: latestSub } = await admin
        .from("subscriptions")
        .select("status, read_only_mode, stripe_customer_id, plan_id")
        .eq("organization_id", affectedOrgId)
        .maybeSingle();

      if (latestSub) {
        const isActive =
          (latestSub.status === "active" || latestSub.status === "trialing") &&
          !Boolean(latestSub.read_only_mode);
        const nowIso = new Date().toISOString();

        let syncedPlanSlug: string | null = null;
        if (latestSub.plan_id) {
          const { data: planRow } = await admin
            .from("plans")
            .select("slug")
            .eq("id", latestSub.plan_id)
            .maybeSingle();
          syncedPlanSlug = planRow?.slug ?? null;
        }

        const { data: orgRow } = await admin
          .from("organizations")
          .update({
            is_active: isActive,
            plan_status: latestSub.status,
            ...(latestSub.status === "active" ? { onboarding_completed: true } : {}),
            ...(latestSub.stripe_customer_id
              ? { stripe_customer_id: latestSub.stripe_customer_id }
              : {}),
            updated_at: nowIso,
          })
          .eq("id", affectedOrgId)
          .select("owner_id")
          .maybeSingle();

        if (orgRow?.owner_id) {
          const { data: ownerProfile } = await admin
            .from("profiles")
            .select("onboarding_concluido_em")
            .eq("id", orgRow.owner_id)
            .maybeSingle();

          await admin
            .from("profiles")
            .update({
              is_active: isActive,
              plan_status: latestSub.status,
              ...(latestSub.status === "active" && !ownerProfile?.onboarding_concluido_em
                ? { onboarding_concluido_em: nowIso }
                : {}),
              ...(latestSub.stripe_customer_id
                ? { stripe_customer_id: latestSub.stripe_customer_id }
                : {}),
              updated_at: nowIso,
            })
            .eq("id", orgRow.owner_id);
        }

        await admin
          .from("tenants")
          .update({
            ...(syncedPlanSlug ? { plano: syncedPlanSlug } : {}),
            ia_ativa: isActive,
            atualizado_em: nowIso,
          })
          .eq("organization_id", affectedOrgId);
      }

      await admin.rpc("refresh_workspace_entitlements", { p_organization_id: affectedOrgId });
      invalidateEntitlementsCache(affectedOrgId);

      await emitSecurityEvent({
        organizationId: affectedOrgId,
        requestId,
        actorType: "webhook",
        eventType: `stripe_billing:${event.type}`,
        resource: "api:webhooks:stripe",
        severity: event.type.includes("failed") ? "warning" : "info",
        ipAddress,
        metadata: { stripeEventId: event.id },
      });
    }

    await admin
      .from("webhook_events")
      .update({ processing_status: "processed", processed_at: new Date().toISOString() })
      .eq("stripe_event_id", event.id);

    // Non-fatal forward of the verified raw body + original stripe-signature to n8n billing workflow
    const explicitN8nStripeUrl = (readServerEnv("N8N_STRIPE_WEBHOOK_URL") || "").trim();
    const n8nBaseUrl = (readServerEnv("N8N_WEBHOOK_BASE_URL") || "").trim().replace(/\/+$/, "");
    const n8nStripeTarget =
      explicitN8nStripeUrl || (n8nBaseUrl ? `${n8nBaseUrl}/webhook/stripe-billing-events` : "");
    if (n8nStripeTarget && /^https?:\/\//i.test(n8nStripeTarget)) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      try {
        await fetch(n8nStripeTarget, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "stripe-signature": signature,
            "x-flowik-forwarded-by": "next-stripe-webhook",
          },
          body: rawBody,
          signal: controller.signal,
        });
      } catch (fwdErr) {
        console.warn("Non-fatal n8n Stripe webhook forward failed:", fwdErr);
      } finally {
        clearTimeout(timeout);
      }
    }

    return NextResponse.json({ received: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Webhook processing failed";
    await admin
      .from("webhook_events")
      .update({ processing_status: "failed", error_message: message })
      .eq("stripe_event_id", event.id);
    await emitSecurityEvent({
      organizationId: affectedOrgId,
      requestId,
      actorType: "webhook",
      eventType: "stripe_webhook_processing_error",
      resource: "api:webhooks:stripe",
      severity: "critical",
      ipAddress,
      metadata: { stripeEventId: event.id, error: message },
    });
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
