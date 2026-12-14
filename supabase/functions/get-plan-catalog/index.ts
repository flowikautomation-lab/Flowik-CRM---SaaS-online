import { corsHeaders, jsonResponse, errorResponse } from "../_shared/cors.ts";
import { createAdminClient } from "../_shared/supabase.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "GET") {
    return errorResponse("Method not allowed", 405, "method_not_allowed");
  }

  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("plans")
      .select("id, name, slug, description, stripe_product_id, stripe_price_id, currency, monthly_price, limits, features, is_active, is_recommended")
      .eq("is_active", true)
      .order("monthly_price", { ascending: true, nullsFirst: false });

    if (error) {
      return errorResponse(error.message, 500, "db_error");
    }

    return jsonResponse({ plans: data ?? [] });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Internal server error";
    return errorResponse(message, 500, "internal_error");
  }
});
