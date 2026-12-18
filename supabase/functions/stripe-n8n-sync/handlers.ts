import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";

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

function mapStripeStatus(raw: string | undefined): string {
  switch (raw) {
    case "active":
    case "trialing":
    case "paused":
    case "incomplete":
    case "incomplete_expired":
    case "past_due":
    case "unpaid":
    case "canceled":
      return raw;
    default:
      return "pending";
  }
}

function asIso(unix: unknown): string | null {
  return typeof unix === "number" && Number.isFinite(unix)
    ? new Date(unix * 1000).toISOString()
    : null;
}

function isUuid(v: unknown): v is string {
  return typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
}

interface LookupHints {
  orgId: string | null;
  userId: string | null;
  customerId: string | null;
  email: string | null;
  subscriptionId: string | null;
  priceId: string | null;
  planId: string | null;
  planSlug: string | null;
}

function extractHints(eventObj: Record<string, unknown>): LookupHints {
  const metadata = (eventObj.metadata ?? {}) as Record<string, unknown>;
  const customerDetails = (eventObj.customer_details ?? {}) as Record<string, unknown>;
  const items = ((eventObj.items as Record<string, unknown> | undefined)?.data ?? []) as Array<Record<string, unknown>>;
  const firstPrice = (items[0]?.price ?? {}) as Record<string, unknown>;
  const parentSub = ((eventObj.parent as Record<string, unknown> | undefined)?.subscription_details ?? {}) as Record<string, unknown>;

  const rawOrg = metadata.organization_id ?? eventObj.client_reference_id;
  const rawUser = metadata.user_id;
  const rawCustomer = eventObj.customer;
  const rawEmail = customerDetails.email ?? eventObj.customer_email ?? eventObj.email;
  const rawSub =
    typeof eventObj.subscription === "string"
      ? eventObj.subscription
      : typeof parentSub.subscription === "string"
        ? parentSub.subscription
        : typeof eventObj.id === "string" && String(eventObj.object) === "subscription"
          ? eventObj.id
          : null;

  return {
    orgId: isUuid(rawOrg) ? rawOrg : null,
    userId: isUuid(rawUser) ? rawUser : null,
    customerId: typeof rawCustomer === "string" ? rawCustomer : null,
    email: typeof rawEmail === "string" ? rawEmail.trim().toLowerCase() : null,
    subscriptionId: rawSub,
    priceId: typeof firstPrice.id === "string" ? firstPrice.id : null,
    planId: isUuid(metadata.plan_id) ? metadata.plan_id : null,
    planSlug: typeof metadata.plan_slug === "string" ? metadata.plan_slug : null,
  };
}

async function resolveOrganizationAndOwner(
  admin: SupabaseClient,
  hints: LookupHints
): Promise<{ organizationId: string | null; ownerUserId: string | null }> {
  // 1. Explicit organization_id / client_reference_id
  if (hints.orgId) {
    const { data: org } = await admin
      .from("organizations")
      .select("id, owner_id")
      .eq("id", hints.orgId)
      .maybeSingle();
    if (org) return { organizationId: org.id, ownerUserId: org.owner_id };
  }

  // 2. Existing stripe_customer_id
  if (hints.customerId) {
    const { data: sc } = await admin
      .from("stripe_customers")
      .select("organization_id, user_id")
      .eq("stripe_customer_id", hints.customerId)
      .maybeSingle();
    if (sc?.organization_id) return { organizationId: sc.organization_id, ownerUserId: sc.user_id };

    const { data: sub } = await admin
      .from("subscriptions")
      .select("organization_id")
      .eq("stripe_customer_id", hints.customerId)
      .maybeSingle();
    if (sub?.organization_id) {
      const { data: org } = await admin
        .from("organizations")
        .select("owner_id")
        .eq("id", sub.organization_id)
        .maybeSingle();
      return { organizationId: sub.organization_id, ownerUserId: org?.owner_id ?? null };
    }
  }

  // 3. Subscription ID lookup
  if (hints.subscriptionId) {
    const { data: sub } = await admin
      .from("subscriptions")
      .select("organization_id")
      .eq("stripe_subscription_id", hints.subscriptionId)
      .maybeSingle();
    if (sub?.organization_id) {
      const { data: org } = await admin
        .from("organizations")
        .select("owner_id")
        .eq("id", sub.organization_id)
        .maybeSingle();
      return { organizationId: sub.organization_id, ownerUserId: org?.owner_id ?? null };
    }
  }

  // 4. metadata.user_id
  let candidateUserId = hints.userId;

  // 5. Customer email -> profiles.email
  if (!candidateUserId && hints.email) {
    const { data: profile } = await admin
      .from("profiles")
      .select("id")
      .ilike("email", hints.email)
      .limit(1)
      .maybeSingle();
    if (profile?.id) candidateUserId = profile.id;
  }

  if (candidateUserId) {
    const { data: ownedOrg } = await admin
      .from("organizations")
      .select("id, owner_id")
      .eq("owner_id", candidateUserId)
      .limit(1)
      .maybeSingle();
    if (ownedOrg) return { organizationId: ownedOrg.id, ownerUserId: ownedOrg.owner_id };

    const { data: mem } = await admin
      .from("organization_members")
      .select("organization_id")
      .eq("user_id", candidateUserId)
      .limit(1)
      .maybeSingle();
    if (mem?.organization_id) return { organizationId: mem.organization_id, ownerUserId: candidateUserId };
  }

  return { organizationId: null, ownerUserId: candidateUserId };
}

export async function processStripeEvent(
  admin: SupabaseClient,
  event: Record<string, unknown>,
  source: string
): Promise<Record<string, unknown>> {
  const eventId = String(event.id ?? "");
  const eventType = String(event.type ?? "");
  const dataObject = ((event.data as Record<string, unknown> | undefined)?.object ?? {}) as Record<string, unknown>;

  if (!eventId || !eventType) {
    throw new Error("Stripe event missing id or type.");
  }

  // Idempotency check
  const { data: existing } = await admin
    .from("webhook_events")
    .select("processing_status")
    .eq("stripe_event_id", eventId)
    .maybeSingle();

  if (existing?.processing_status === "processed") {
    return { ok: true, duplicate: true, eventId, eventType };
  }

  await admin.from("webhook_events").upsert(
    {
      stripe_event_id: eventId,
      event_type: eventType,
      processing_status: "processing",
    },
    { onConflict: "stripe_event_id" }
  );

  if (!HANDLED_EVENTS.has(eventType)) {
    await admin
      .from("webhook_events")
      .update({ processing_status: "ignored", processed_at: new Date().toISOString() })
      .eq("stripe_event_id", eventId);
    return { ok: true, ignored: true, eventId, eventType };
  }

  const hints = extractHints(dataObject);
  const { organizationId, ownerUserId } = await resolveOrganizationAndOwner(admin, hints);

  if (!organizationId) {
    await admin
      .from("webhook_events")
      .update({
        processing_status: "ignored",
        error_message: "No matching organization/user found for Stripe event.",
        processed_at: new Date().toISOString(),
      })
      .eq("stripe_event_id", eventId);
    return { ok: true, matched: false, eventId, eventType };
  }

  // Resolve plan_id if provided
  let planId = hints.planId;
  let planSlug = hints.planSlug;
  if (!planId && hints.priceId) {
    const { data: p } = await admin
      .from("plans")
      .select("id, slug")
      .eq("stripe_price_id", hints.priceId)
      .maybeSingle();
    if (p) {
      planId = p.id;
      planSlug = planSlug ?? p.slug;
    }
  }
  if (!planId && planSlug) {
    const { data: p } = await admin.from("plans").select("id, slug").eq("slug", planSlug).maybeSingle();
    if (p) {
      planId = p.id;
      planSlug = p.slug;
    }
  }

  // Compute authoritative status & access
  let planStatus = "active";
  let isActive = true;
  let aiPausedReason: string | null = null;

  switch (eventType) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      const paymentStatus = String(dataObject.payment_status ?? "");
      if (paymentStatus === "unpaid") {
        planStatus = "past_due";
        isActive = false;
        aiPausedReason = "payment_pending";
      } else {
        planStatus = dataObject.status === "trialing" ? "trialing" : "active";
        isActive = true;
      }
      break;
    }
    case "invoice.paid": {
      planStatus = "active";
      isActive = true;
      break;
    }
    case "invoice.payment_failed":
    case "checkout.session.async_payment_failed": {
      planStatus = "past_due";
      isActive = false;
      aiPausedReason = "payment_failed";
      break;
    }
    case "customer.subscription.deleted": {
      planStatus = "canceled";
      isActive = false;
      aiPausedReason = "subscription_canceled";
      break;
    }
    case "customer.subscription.paused": {
      planStatus = "paused";
      isActive = false;
      aiPausedReason = "subscription_paused";
      break;
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.resumed": {
      planStatus = mapStripeStatus(typeof dataObject.status === "string" ? dataObject.status : undefined);
      isActive = planStatus === "active" || planStatus === "trialing";
      aiPausedReason = isActive ? null : `subscription_${planStatus}`;
      break;
    }
  }

  const nowIso = new Date().toISOString();

  // Persist stripe_customers link when we have customer + owner
  if (hints.customerId && ownerUserId) {
    await admin.from("stripe_customers").upsert(
      {
        user_id: ownerUserId,
        organization_id: organizationId,
        stripe_customer_id: hints.customerId,
      },
      { onConflict: "organization_id" }
    );
  }

  // Update subscriptions row (preserve existing plan_id if event doesn't include one)
  const { data: existingSub } = await admin
    .from("subscriptions")
    .select("plan_id")
    .eq("organization_id", organizationId)
    .maybeSingle();

  const effectivePlanId = planId ?? existingSub?.plan_id ?? null;
  if (effectivePlanId) {
    await admin.from("subscriptions").upsert(
      {
        organization_id: organizationId,
        plan_id: effectivePlanId,
        ...(hints.customerId ? { stripe_customer_id: hints.customerId } : {}),
        ...(hints.subscriptionId ? { stripe_subscription_id: hints.subscriptionId } : {}),
        ...(hints.priceId ? { stripe_price_id: hints.priceId } : {}),
        status: planStatus,
        read_only_mode: !isActive,
        ai_paused: !isActive,
        ai_paused_reason: aiPausedReason,
        ...(dataObject.trial_end ? { trial_ends_at: asIso(dataObject.trial_end) } : {}),
        ...(dataObject.cancel_at_period_end !== undefined
          ? { cancel_at_period_end: Boolean(dataObject.cancel_at_period_end) }
          : {}),
        updated_at: nowIso,
      },
      { onConflict: "organization_id" }
    );
  }

  // Update organizations & owner profile billing status columns
  await admin
    .from("organizations")
    .update({
      is_active: isActive,
      plan_status: planStatus,
      ...(hints.customerId ? { stripe_customer_id: hints.customerId } : {}),
      updated_at: nowIso,
    })
    .eq("id", organizationId);

  if (ownerUserId) {
    await admin
      .from("profiles")
      .update({
        is_active: isActive,
        plan_status: planStatus,
        ...(hints.customerId ? { stripe_customer_id: hints.customerId } : {}),
        updated_at: nowIso,
      })
      .eq("id", ownerUserId);
  }

  // Sync linked CRM tenant(s)
  await admin
    .from("tenants")
    .update({
      ...(planSlug ? { plano: planSlug } : {}),
      ia_ativa: isActive,
      atualizado_em: nowIso,
    })
    .eq("organization_id", organizationId);

  // Refresh server-side entitlements cache
  await admin.rpc("refresh_workspace_entitlements", { p_organization_id: organizationId });

  // Audit log
  await admin.from("security_events").insert({
    organization_id: organizationId,
    actor_type: "webhook",
    event_type: `stripe_n8n:${eventType}`,
    resource: "edge:stripe-n8n-sync",
    severity: isActive ? "info" : "warning",
    metadata: { stripeEventId: eventId, planStatus, isActive, source },
  });

  await admin
    .from("webhook_events")
    .update({ processing_status: "processed", processed_at: nowIso })
    .eq("stripe_event_id", eventId);

  return {
    ok: true,
    matched: true,
    eventId,
    eventType,
    organizationId,
    planStatus,
    isActive,
  };
}
