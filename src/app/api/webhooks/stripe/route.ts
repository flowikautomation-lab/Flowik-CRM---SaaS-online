import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getStripeServerClient } from "@/lib/stripe/server";
import { readServerEnv } from "@/lib/env";
import { mapStripeStatusToLocal } from "@/lib/billing/subscription-state";
import { emitSecurityEvent } from "@/lib/security/audit";
import { invalidateEntitlementsCache } from "@/lib/security/authorize";
import { extractClientIp } from "@/lib/security/session";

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
          let resolvedPlanId = session.metadata?.plan_id ?? null;
          if (!resolvedPlanId && priceId) {
            const { data: planByPrice } = await admin
              .from("plans")
              .select("id")
              .eq("stripe_price_id", priceId)
              .maybeSingle();
            resolvedPlanId = planByPrice?.id ?? null;
          }
          if (!resolvedPlanId && session.metadata?.plan_slug) {
            const { data: planBySlug } = await admin
              .from("plans")
              .select("id")
              .eq("slug", session.metadata.plan_slug)
              .maybeSingle();
            resolvedPlanId = planBySlug?.id ?? null;
          }

          const mappedStatus = mapStripeStatusToLocal(sub.status);
          const isOperational = mappedStatus === "active" || mappedStatus === "trialing";

          await admin.from("subscriptions").upsert(
            {
              organization_id: orgId,
              plan_id: resolvedPlanId,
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

        if (orgId) {
          affectedOrgId = orgId;
          let updatedPlanId: string | undefined;
          if (priceId) {
            const { data: matchedPlan } = await admin
              .from("plans")
              .select("id")
              .eq("stripe_price_id", priceId)
              .maybeSingle();
            if (matchedPlan?.id) updatedPlanId = matchedPlan.id;
          }

          await admin
            .from("subscriptions")
            .update({
              ...(updatedPlanId ? { plan_id: updatedPlanId } : {}),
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
        break;
      }
      case "invoice.paid":
      case "invoice.payment_failed": {
        const invoice = event.data.object as Stripe.Invoice;
        const subRef = invoice.parent?.subscription_details?.subscription;
        const subId = typeof subRef === "string" ? subRef : subRef?.id;
        if (subId) {
          const sub = await stripe.subscriptions.retrieve(subId);
          const period = extractPeriodTimestamps(sub);
          const status =
            event.type === "invoice.payment_failed"
              ? "past_due"
              : mapStripeStatusToLocal(sub.status);
          const isOperational = status === "active" || status === "trialing";

          const { data: updatedRows } = await admin
            .from("subscriptions")
            .update({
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

          // Reset AI credit counters on successful renewal invoice
          if (event.type === "invoice.paid" && affectedOrgId && period.start && period.end) {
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
          }
        }
        break;
      }
    }

    if (affectedOrgId) {
      const { data: latestSub } = await admin
        .from("subscriptions")
        .select("status, read_only_mode, stripe_customer_id")
        .eq("organization_id", affectedOrgId)
        .maybeSingle();

      if (latestSub) {
        const isActive =
          (latestSub.status === "active" || latestSub.status === "trialing") &&
          !Boolean(latestSub.read_only_mode);
        const nowIso = new Date().toISOString();

        const { data: orgRow } = await admin
          .from("organizations")
          .update({
            is_active: isActive,
            plan_status: latestSub.status,
            ...(latestSub.stripe_customer_id
              ? { stripe_customer_id: latestSub.stripe_customer_id }
              : {}),
            updated_at: nowIso,
          })
          .eq("id", affectedOrgId)
          .select("owner_id")
          .maybeSingle();

        if (orgRow?.owner_id) {
          await admin
            .from("profiles")
            .update({
              is_active: isActive,
              plan_status: latestSub.status,
              ...(latestSub.stripe_customer_id
                ? { stripe_customer_id: latestSub.stripe_customer_id }
                : {}),
              updated_at: nowIso,
            })
            .eq("id", orgRow.owner_id);
        }

        await admin
          .from("tenants")
          .update({ ia_ativa: isActive, atualizado_em: nowIso })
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
