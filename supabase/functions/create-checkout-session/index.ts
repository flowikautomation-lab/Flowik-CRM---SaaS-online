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
    const body = await req.json();
    const planSlug = typeof body?.planSlug === "string" ? body.planSlug.trim().toLowerCase() : "";
    const appBaseUrl = (
      Deno.env.get("APP_URL") ||
      (typeof body?.origin === "string" ? body.origin : "") ||
      "http://localhost:3000"
    ).replace(/\/$/, "");

    if (!planSlug) {
      return errorResponse("Missing planSlug", 400, "missing_plan");
    }

    const admin = createAdminClient();

    // 1. Validate plan against trusted database catalog (never trust client price)
    const { data: plan, error: planError } = await admin
      .from("plans")
      .select("*")
      .eq("slug", planSlug)
      .eq("is_active", true)
      .maybeSingle();

    if (planError || !plan) {
      return errorResponse("Selected plan is invalid or inactive", 400, "invalid_plan");
    }

    if (!plan.stripe_price_id) {
      return errorResponse(
        "Stripe Price ID is not yet configured for this plan in the backend catalog.",
        422,
        "stripe_price_not_configured"
      );
    }

    // 2. Ensure user has an organization (create pending org if needed, idempotently)
    let organizationId: string | null = null;
    const { data: membership } = await admin
      .from("organization_members")
      .select("organization_id, role")
      .eq("user_id", user.id)
      .in("role", ["owner", "admin"])
      .limit(1)
      .maybeSingle();

    if (membership?.organization_id) {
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
        return errorResponse("Could not initialize organization", 500, "org_init_failed");
      }
      organizationId = newOrg.id;
      await admin.from("organization_members").insert({
        organization_id: organizationId,
        user_id: user.id,
        role: "owner",
      });
    }

    // 3. Create or reuse Stripe Customer
    const stripe = getStripeClient();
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

    // 4. Record pending subscription intent (never active until webhook confirms payment)
    await admin.from("subscriptions").upsert(
      {
        organization_id: organizationId,
        plan_id: plan.id,
        stripe_customer_id: stripeCustomerId,
        stripe_price_id: plan.stripe_price_id,
        status: "pending",
      },
      { onConflict: "organization_id" }
    );

    // 5. Create Stripe Checkout Session in subscription mode (no free trial)
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: stripeCustomerId,
      line_items: [
        {
          price: plan.stripe_price_id,
          quantity: 1,
        },
      ],
      allow_promotion_codes: false,
      billing_address_collection: "required",
      client_reference_id: organizationId,
      metadata: {
        user_id: user.id,
        organization_id: organizationId,
        plan_id: plan.id,
        plan_slug: plan.slug,
      },
      subscription_data: {
        metadata: {
          user_id: user.id,
          organization_id: organizationId,
          plan_id: plan.id,
          plan_slug: plan.slug,
        },
      },
      success_url: `${appBaseUrl}/onboarding?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${appBaseUrl}/billing?checkout=canceled`,
    });

    return jsonResponse({
      checkoutUrl: session.url,
      sessionId: session.id,
      organizationId,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Internal server error";
    return errorResponse(message, 500, "checkout_error");
  }
});
