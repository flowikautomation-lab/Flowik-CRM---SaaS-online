import { corsHeaders, jsonResponse, errorResponse } from "../_shared/cors.ts";
import { createAdminClient, requireAuthenticatedUser } from "../_shared/supabase.ts";
import { getStripeClient } from "../_shared/stripe.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return errorResponse("Method not allowed", 405, "method_not_allowed");
  }

  const { user, error: authError } = await requireAuthenticatedUser(req);
  if (!user) {
    return errorResponse(authError ?? "Unauthorized", 401, "unauthorized");
  }

  try {
    const body = await req.json().catch(() => ({}));
    const appBaseUrl = (
      Deno.env.get("APP_URL") ||
      (typeof body?.origin === "string" ? body.origin : "") ||
      "http://localhost:3000"
    ).replace(/\/$/, "");

    const admin = createAdminClient();

    // Verify user is owner or admin of an organization
    const { data: membership } = await admin
      .from("organization_members")
      .select("organization_id, role")
      .eq("user_id", user.id)
      .in("role", ["owner", "admin"])
      .limit(1)
      .maybeSingle();

    if (!membership) {
      return errorResponse(
        "Only organization owners or billing admins can access the Customer Portal.",
        403,
        "forbidden_billing_role"
      );
    }

    const { data: stripeCustomer } = await admin
      .from("stripe_customers")
      .select("stripe_customer_id")
      .eq("organization_id", membership.organization_id)
      .maybeSingle();

    if (!stripeCustomer?.stripe_customer_id) {
      return errorResponse(
        "No Stripe customer record associated with this organization.",
        404,
        "stripe_customer_not_found"
      );
    }

    const stripe = getStripeClient();
    const portalSession = await stripe.billingPortal.sessions.create({
      customer: stripeCustomer.stripe_customer_id,
      return_url: `${appBaseUrl}/billing`,
    });

    return jsonResponse({ portalUrl: portalSession.url });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Internal server error";
    return errorResponse(message, 500, "portal_error");
  }
});
