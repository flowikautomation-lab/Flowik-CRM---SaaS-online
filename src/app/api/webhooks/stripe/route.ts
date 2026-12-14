import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getStripeServerClient } from "@/lib/stripe/server";
import { mapStripeStatusToLocal } from "@/lib/billing/subscription-state";

const HANDLED_EVENTS = new Set([
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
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

export async function POST(req: NextRequest) {
  const signature = req.headers.get("stripe-signature");
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const stripe = getStripeServerClient();
  const admin = createSupabaseAdminClient();

  if (!signature || !webhookSecret || !stripe || !admin) {
    return NextResponse.json(
      { error: "Webhook configuration or signature missing" },
      { status: 400 }
    );
  }

  const rawBody = await req.text();

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid signature";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  // Idempotent check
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

  try {
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": {
        const session = event.data.object as Stripe.Checkout.Session;
        const orgId = session.metadata?.organization_id ?? session.client_reference_id;
        if (orgId && session.subscription) {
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

          await admin.from("subscriptions").upsert(
            {
              organization_id: orgId,
              plan_id: resolvedPlanId,
              stripe_customer_id: String(sub.customer),
              stripe_subscription_id: sub.id,
              stripe_price_id: priceId,
              status: mapStripeStatusToLocal(sub.status),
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
          await admin
            .from("subscriptions")
            .update({ status: "past_due" })
            .eq("organization_id", orgId);
        }
        break;
      }
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const sub = event.data.object as Stripe.Subscription;
        const priceId = sub.items?.data?.[0]?.price?.id ?? null;
        const status =
          event.type === "customer.subscription.deleted"
            ? "canceled"
            : mapStripeStatusToLocal(sub.status);
        const period = extractPeriodTimestamps(sub);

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
          await admin
            .from("subscriptions")
            .update({
              stripe_customer_id: String(sub.customer),
              stripe_subscription_id: sub.id,
              stripe_price_id: priceId,
              status,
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

          await admin
            .from("subscriptions")
            .update({
              status,
              current_period_start: period.start,
              current_period_end: period.end,
            })
            .eq("stripe_subscription_id", sub.id);
        }
        break;
      }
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
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
