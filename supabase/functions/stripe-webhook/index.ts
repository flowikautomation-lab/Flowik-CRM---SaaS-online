import { jsonResponse, errorResponse } from "../_shared/cors.ts";
import { createAdminClient } from "../_shared/supabase.ts";
import { getStripeClient, mapStripeStatus } from "../_shared/stripe.ts";
import { sendTransactionalEmail } from "../_shared/email.ts";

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

Deno.serve(async (req) => {
  if (req.method !== "POST") {
    return errorResponse("Method not allowed", 405, "method_not_allowed");
  }

  const signature = req.headers.get("stripe-signature");
  const webhookSecret = Deno.env.get("STRIPE_WEBHOOK_SECRET");

  if (!signature || !webhookSecret) {
    return errorResponse("Missing Stripe signature or webhook secret", 400, "missing_signature");
  }

  // Must read exact raw body for Stripe signature verification
  const rawBody = await req.text();
  const stripe = getStripeClient();

  let event;
  try {
    event = await stripe.webhooks.constructEventAsync(rawBody, signature, webhookSecret);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid signature";
    return errorResponse(`Webhook signature verification failed: ${message}`, 400, "invalid_signature");
  }

  const admin = createAdminClient();

  // Idempotency guard: skip if this Stripe event ID was already processed
  const { data: existingEvent } = await admin
    .from("webhook_events")
    .select("id, processing_status")
    .eq("stripe_event_id", event.id)
    .maybeSingle();

  if (existingEvent && existingEvent.processing_status === "processed") {
    return jsonResponse({ received: true, duplicate: true });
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
    return jsonResponse({ received: true, ignored: true });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": {
        const session = event.data.object as {
          id: string;
          customer?: string;
          subscription?: string;
          metadata?: Record<string, string>;
          client_reference_id?: string | null;
        };
        const orgId = session.metadata?.organization_id ?? session.client_reference_id;
        if (orgId && session.subscription) {
          const sub = await stripe.subscriptions.retrieve(String(session.subscription));
          const priceId = sub.items.data[0]?.price?.id ?? null;
          const status = mapStripeStatus(sub.status);

          const { data: plan } = priceId
            ? await admin.from("plans").select("id, name").eq("stripe_price_id", priceId).maybeSingle()
            : { data: null };

          await admin.from("subscriptions").upsert(
            {
              organization_id: orgId,
              plan_id: plan?.id ?? session.metadata?.plan_id,
              stripe_customer_id: String(sub.customer),
              stripe_subscription_id: sub.id,
              stripe_price_id: priceId,
              status,
              current_period_start: new Date(sub.current_period_start * 1000).toISOString(),
              current_period_end: new Date(sub.current_period_end * 1000).toISOString(),
              cancel_at_period_end: Boolean(sub.cancel_at_period_end),
            },
            { onConflict: "organization_id" }
          );

          if (status === "active") {
            const { data: org } = await admin
              .from("organizations")
              .select("name, owner_id, profiles:owner_id(email, preferred_language)")
              .eq("id", orgId)
              .maybeSingle();
            const ownerProfile = Array.isArray(org?.profiles) ? org?.profiles[0] : org?.profiles;
            if (ownerProfile?.email) {
              await sendTransactionalEmail({
                to: ownerProfile.email,
                locale: ownerProfile.preferred_language,
                template: "subscription_activated",
                vars: { orgName: org?.name, planName: plan?.name },
              });
            }
          }
        }
        break;
      }

      case "checkout.session.async_payment_failed": {
        const session = event.data.object as {
          metadata?: Record<string, string>;
          client_reference_id?: string | null;
        };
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
        const sub = event.data.object as {
          id: string;
          customer: string;
          status: string;
          current_period_start: number;
          current_period_end: number;
          cancel_at_period_end: boolean;
          metadata?: Record<string, string>;
          items: { data: Array<{ price?: { id?: string } }> };
        };

        const priceId = sub.items?.data?.[0]?.price?.id ?? null;
        const status =
          event.type === "customer.subscription.deleted"
            ? "canceled"
            : mapStripeStatus(sub.status);

        const { data: plan } = priceId
          ? await admin.from("plans").select("id, name").eq("stripe_price_id", priceId).maybeSingle()
          : { data: null };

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
          const updatePayload: Record<string, unknown> = {
            stripe_customer_id: String(sub.customer),
            stripe_subscription_id: sub.id,
            stripe_price_id: priceId,
            status,
            current_period_start: sub.current_period_start
              ? new Date(sub.current_period_start * 1000).toISOString()
              : null,
            current_period_end: sub.current_period_end
              ? new Date(sub.current_period_end * 1000).toISOString()
              : null,
            cancel_at_period_end: Boolean(sub.cancel_at_period_end),
          };
          if (plan?.id) {
            updatePayload.plan_id = plan.id;
          }

          await admin
            .from("subscriptions")
            .update(updatePayload)
            .eq("organization_id", orgId);

          if (event.type === "customer.subscription.deleted") {
            const { data: org } = await admin
              .from("organizations")
              .select("name, profiles:owner_id(email, preferred_language)")
              .eq("id", orgId)
              .maybeSingle();
            const ownerProfile = Array.isArray(org?.profiles) ? org?.profiles[0] : org?.profiles;
            if (ownerProfile?.email) {
              await sendTransactionalEmail({
                to: ownerProfile.email,
                locale: ownerProfile.preferred_language,
                template: "subscription_canceled",
                vars: { orgName: org?.name },
              });
            }
          }
        }
        break;
      }

      case "invoice.paid":
      case "invoice.payment_failed": {
        const invoice = event.data.object as {
          customer?: string;
          subscription?: string;
        };
        if (invoice.subscription) {
          const sub = await stripe.subscriptions.retrieve(String(invoice.subscription));
          const status =
            event.type === "invoice.payment_failed" ? "past_due" : mapStripeStatus(sub.status);

          await admin
            .from("subscriptions")
            .update({
              status,
              current_period_start: new Date(sub.current_period_start * 1000).toISOString(),
              current_period_end: new Date(sub.current_period_end * 1000).toISOString(),
            })
            .eq("stripe_subscription_id", sub.id);
        }
        break;
      }
    }

    await admin
      .from("webhook_events")
      .update({
        processing_status: "processed",
        processed_at: new Date().toISOString(),
      })
      .eq("stripe_event_id", event.id);

    return jsonResponse({ received: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Webhook processing error";
    await admin
      .from("webhook_events")
      .update({
        processing_status: "failed",
        error_message: message,
      })
      .eq("stripe_event_id", event.id);
    return errorResponse(message, 500, "webhook_processing_failed");
  }
});
