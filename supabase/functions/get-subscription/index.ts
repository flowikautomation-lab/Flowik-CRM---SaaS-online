import { corsHeaders, jsonResponse, errorResponse } from "../_shared/cors.ts";
import { createAdminClient, requireAuthenticatedUser } from "../_shared/supabase.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "GET" && req.method !== "POST") {
    return errorResponse("Method not allowed", 405, "method_not_allowed");
  }

  const { user, error: authError } = await requireAuthenticatedUser(req);
  if (!user) {
    return errorResponse(authError ?? "Unauthorized", 401, "unauthorized");
  }

  try {
    const admin = createAdminClient();
    const { data: membership } = await admin
      .from("organization_members")
      .select("organization_id, role, organizations(*)")
      .eq("user_id", user.id)
      .limit(1)
      .maybeSingle();

    if (!membership) {
      return jsonResponse({ organization: null, subscription: null, role: null });
    }

    const { data: subscription } = await admin
      .from("subscriptions")
      .select("*, plan:plans(*)")
      .eq("organization_id", membership.organization_id)
      .maybeSingle();

    return jsonResponse({
      organization: membership.organizations,
      role: membership.role,
      subscription: subscription ?? null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Internal server error";
    return errorResponse(message, 500, "internal_error");
  }
});
