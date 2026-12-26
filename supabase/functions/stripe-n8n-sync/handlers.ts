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

function collectStrings(node: unknown, out: Set<string>, depth = 0): void {
  if (depth > 4 || node === null || node === undefined) return;
  if (typeof node === "string") {
    const trimmed = node.trim();
    if (trimmed) out.add(trimmed);
    return;
  }
  if (Array.isArray(node)) {
    for (const item of node) collectStrings(item, out, depth + 1);
    return;
  }
  if (typeof node === "object") {
    for (const val of Object.values(node as Record<string, unknown>)) {
      collectStrings(val, out, depth + 1);
    }
  }
}

interface LookupHints {
  orgId: string | null;
  tenantId: string | null;
  userId: string | null;
  customerId: string | null;
  email: string | null;
  subscriptionId: string | null;
  priceId: string | null;
  planId: string | null;
  planSlug: string | null;
  addon: string | null;
  periodStart: string | null;
  periodEnd: string | null;
}

function extractHints(eventObj: Record<string, unknown>): LookupHints {
  const metadata = (eventObj.metadata ?? {}) as Record<string, unknown>;
  const customerDetails = (eventObj.customer_details ?? {}) as Record<string, unknown>;
  const items = ((eventObj.items as Record<string, unknown> | undefined)?.data ?? []) as Array<Record<string, unknown>>;
  const firstItem = (items[0] ?? {}) as Record<string, unknown>;
  const firstPrice = (firstItem.price ?? {}) as Record<string, unknown>;
  const lines = ((eventObj.lines as Record<string, unknown> | undefined)?.data ?? []) as Array<Record<string, unknown>>;
  const firstLine = (lines[0] ?? {}) as Record<string, unknown>;
  const firstLinePrice = (firstLine.price ?? {}) as Record<string, unknown>;
  const firstLinePeriod = (firstLine.period ?? {}) as Record<string, unknown>;
  const parentSub = ((eventObj.parent as Record<string, unknown> | undefined)?.subscription_details ?? {}) as Record<string, unknown>;
  const parentMeta = (parentSub.metadata ?? {}) as Record<string, unknown>;

  const rawOrg = metadata.organization_id ?? parentMeta.organization_id ?? eventObj.client_reference_id;
  const rawTenant = metadata.tenant_id ?? parentMeta.tenant_id;
  const rawUser = metadata.user_id ?? parentMeta.user_id;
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

  const priceId =
    typeof firstPrice.id === "string"
      ? firstPrice.id
      : typeof firstLinePrice.id === "string"
        ? firstLinePrice.id
        : null;

  const periodStart =
    asIso(firstItem.current_period_start) ??
    asIso(eventObj.current_period_start) ??
    asIso(firstLinePeriod.start);
  const periodEnd =
    asIso(firstItem.current_period_end) ??
    asIso(eventObj.current_period_end) ??
    asIso(firstLinePeriod.end);

  return {
    orgId: isUuid(rawOrg) ? rawOrg : null,
    tenantId: isUuid(rawTenant) ? rawTenant : null,
    userId: isUuid(rawUser) ? rawUser : null,
    customerId: typeof rawCustomer === "string" ? rawCustomer : null,
    email: typeof rawEmail === "string" ? rawEmail.trim().toLowerCase() : null,
    subscriptionId: rawSub,
    priceId,
    planId: isUuid(metadata.plan_id) ? metadata.plan_id : isUuid(parentMeta.plan_id) ? parentMeta.plan_id : null,
    planSlug:
      typeof metadata.plan_slug === "string"
        ? metadata.plan_slug
        : typeof parentMeta.plan_slug === "string"
          ? parentMeta.plan_slug
          : null,
    addon:
      typeof metadata.addon === "string"
        ? metadata.addon
        : typeof parentMeta.addon === "string"
          ? parentMeta.addon
          : null,
    periodStart,
    periodEnd,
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

  // Optional leads_500 addon handling via n8n path
  if (hints.addon === "leads_500" && hints.tenantId) {
    const rawSubStatus = mapStripeStatus(typeof dataObject.status === "string" ? dataObject.status : undefined);
    const addonStatus =
      eventType === "customer.subscription.deleted"
        ? "expirado"
        : Boolean(dataObject.cancel_at_period_end)
          ? "cancelado"
          : rawSubStatus === "active" || rawSubStatus === "trialing" || eventType === "invoice.paid"
            ? "ativo"
            : "expirado";
    const nowIso = new Date().toISOString();
    await admin.from("subscription_addons").upsert(
      {
        tenant_id: hints.tenantId,
        addon: "leads_500",
        status: addonStatus,
        provider_subscription_id: hints.subscriptionId,
        valido_ate: hints.periodEnd ?? new Date(Date.now() + 30 * 86_400_000).toISOString(),
        atualizado_em: nowIso,
      },
      { onConflict: "tenant_id,addon" }
    );
    await admin
      .from("webhook_events")
      .update({ processing_status: "processed", processed_at: nowIso })
      .eq("stripe_event_id", eventId);
    return { ok: true, matched: true, addon: "leads_500", addonStatus, eventId, eventType };
  }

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

  // Resolve plan_id & plan_slug across stripe_price_id, limits.stripe_prices (multi-currency), and provider_ids.stripe
  const { data: allPlans } = await admin
    .from("plans")
    .select("id, slug, stripe_price_id, limits, provider_ids");
  const planRows = (allPlans ?? []) as Array<{
    id: string;
    slug: string;
    stripe_price_id?: string | null;
    limits?: unknown;
    provider_ids?: unknown;
  }>;

  let planId = hints.planId;
  let planSlug = hints.planSlug
    ? hints.planSlug.toLowerCase() === "start"
      ? "starter"
      : hints.planSlug.toLowerCase()
    : null;

  if (planId && !planSlug) {
    const found = planRows.find((p) => p.id === planId);
    if (found) planSlug = found.slug;
  }

  if ((!planId || !planSlug) && hints.priceId) {
    for (const p of planRows) {
      if (p.stripe_price_id === hints.priceId) {
        planId = planId ?? p.id;
        planSlug = planSlug ?? p.slug;
        break;
      }
      const candidates = new Set<string>();
      collectStrings((p.limits as Record<string, unknown> | null)?.stripe_prices, candidates);
      collectStrings((p.provider_ids as Record<string, unknown> | null)?.stripe, candidates);
      if (candidates.has(hints.priceId)) {
        planId = planId ?? p.id;
        planSlug = planSlug ?? p.slug;
        break;
      }
    }
  }

  if (!planId && planSlug) {
    const found = planRows.find((p) => p.slug.toLowerCase() === planSlug);
    if (found) {
      planId = found.id;
      planSlug = found.slug;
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

  // Resolve linked tenant_id for subscriptions.tenant_id
  let resolvedTenantId = hints.tenantId;
  if (!resolvedTenantId) {
    const { data: tenantRow } = await admin
      .from("tenants")
      .select("id")
      .eq("organization_id", organizationId)
      .limit(1)
      .maybeSingle();
    resolvedTenantId = tenantRow?.id ?? null;
  }

  // Update subscriptions row (preserve existing plan_id if event doesn't include one)
  const { data: existingSub } = await admin
    .from("subscriptions")
    .select("plan_id")
    .eq("organization_id", organizationId)
    .maybeSingle();

  const effectivePlanId = planId ?? existingSub?.plan_id ?? null;
  if (effectivePlanId && !planSlug) {
    const matched = planRows.find((p) => p.id === effectivePlanId);
    if (matched) planSlug = matched.slug;
  }

  if (effectivePlanId) {
    await admin.from("subscriptions").upsert(
      {
        organization_id: organizationId,
        ...(resolvedTenantId ? { tenant_id: resolvedTenantId } : {}),
        plan_id: effectivePlanId,
        provider: "stripe",
        ...(hints.customerId
          ? { stripe_customer_id: hints.customerId, provider_customer_id: hints.customerId }
          : {}),
        ...(hints.subscriptionId
          ? { stripe_subscription_id: hints.subscriptionId, provider_subscription_id: hints.subscriptionId }
          : {}),
        ...(hints.priceId ? { stripe_price_id: hints.priceId } : {}),
        status: planStatus,
        read_only_mode: !isActive,
        ai_paused: !isActive,
        ai_paused_reason: aiPausedReason,
        ...(hints.periodStart ? { current_period_start: hints.periodStart } : {}),
        ...(hints.periodEnd ? { current_period_end: hints.periodEnd } : {}),
        ...(planStatus === "active" && !dataObject.trial_end
          ? { trial_ends_at: null }
          : dataObject.trial_end
            ? { trial_ends_at: asIso(dataObject.trial_end) }
            : {}),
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
      ...(planStatus === "active" ? { onboarding_completed: true } : {}),
      ...(hints.customerId ? { stripe_customer_id: hints.customerId } : {}),
      updated_at: nowIso,
    })
    .eq("id", organizationId);

  if (ownerUserId) {
    const profilePatch: Record<string, unknown> = {
      is_active: isActive,
      plan_status: planStatus,
      ...(hints.customerId ? { stripe_customer_id: hints.customerId } : {}),
      updated_at: nowIso,
    };
    if (planStatus === "active") {
      const { data: prof } = await admin
        .from("profiles")
        .select("onboarding_concluido_em")
        .eq("id", ownerUserId)
        .maybeSingle();
      if (!prof?.onboarding_concluido_em) {
        profilePatch.onboarding_concluido_em = nowIso;
      }
    }
    await admin
      .from("profiles")
      .update(profilePatch)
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
