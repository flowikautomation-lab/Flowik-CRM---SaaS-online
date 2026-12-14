import { corsHeaders, jsonResponse, errorResponse } from "../_shared/cors.ts";
import { createAdminClient, requireAuthenticatedUser } from "../_shared/supabase.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const { user } = await requireAuthenticatedUser(req);
  if (!user) {
    return jsonResponse(
      {
        hasAccess: false,
        reason: "unauthenticated",
        requiresCheckout: false,
        requiresBillingRecovery: false,
        requiresOnboarding: false,
      },
      401
    );
  }

  try {
    const admin = createAdminClient();
    const { data: membership } = await admin
      .from("organization_members")
      .select("organization_id, role, organizations(id, onboarding_completed)")
      .eq("user_id", user.id)
      .limit(1)
      .maybeSingle();

    if (!membership) {
      return jsonResponse({
        hasAccess: false,
        reason: "no_organization",
        subscriptionStatus: null,
        requiresCheckout: true,
        requiresBillingRecovery: false,
        requiresOnboarding: true,
      });
    }

    const org = Array.isArray(membership.organizations)
      ? membership.organizations[0]
      : membership.organizations;

    const { data: subscription } = await admin
      .from("subscriptions")
      .select("status")
      .eq("organization_id", membership.organization_id)
      .maybeSingle();

    if (!subscription) {
      return jsonResponse({
        hasAccess: false,
        reason: "no_subscription",
        subscriptionStatus: null,
        requiresCheckout: true,
        requiresBillingRecovery: false,
        requiresOnboarding: !org?.onboarding_completed,
      });
    }

    const status = subscription.status;
    const isActive = status === "active";
    const requiresCheckout = ["pending", "incomplete", "incomplete_expired"].includes(status);

    return jsonResponse({
      hasAccess: isActive,
      reason: isActive
        ? "active_subscription"
        : requiresCheckout
        ? "payment_required"
        : status === "canceled"
        ? "subscription_canceled"
        : "subscription_past_due",
      subscriptionStatus: status,
      requiresCheckout,
      requiresBillingRecovery: !isActive && !requiresCheckout,
      requiresOnboarding: isActive && !org?.onboarding_completed,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Internal server error";
    return errorResponse(message, 500, "internal_error");
  }
});
