import { corsHeaders, jsonResponse, errorResponse } from "../_shared/cors.ts";
import { createAdminClient, requireAuthenticatedUser } from "../_shared/supabase.ts";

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
    const requestedName = typeof body?.name === "string" ? body.name.trim() : "";

    const admin = createAdminClient();

    // Prevent duplicate organizations for the same user
    const { data: existingMembership } = await admin
      .from("organization_members")
      .select("organization_id, role, organizations(*)")
      .eq("user_id", user.id)
      .limit(1)
      .maybeSingle();

    if (existingMembership?.organizations) {
      return jsonResponse({
        organization: existingMembership.organizations,
        role: existingMembership.role,
        created: false,
      });
    }

    const fallbackName =
      requestedName ||
      (user.user_metadata?.full_name
        ? `${user.user_metadata.full_name}'s Workspace`
        : "My FLOWIK Workspace");

    const slugBase = fallbackName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 36) || "workspace";
    const uniqueSlug = `${slugBase}-${user.id.slice(0, 8)}`;

    const { data: org, error: orgError } = await admin
      .from("organizations")
      .insert({
        name: fallbackName,
        slug: uniqueSlug,
        owner_id: user.id,
        onboarding_completed: false,
        onboarding_step: 1,
      })
      .select("*")
      .single();

    if (orgError || !org) {
      return errorResponse(orgError?.message ?? "Failed to create organization", 500, "org_create_failed");
    }

    const { error: memberError } = await admin.from("organization_members").insert({
      organization_id: org.id,
      user_id: user.id,
      role: "owner",
    });

    if (memberError) {
      return errorResponse(memberError.message, 500, "member_create_failed");
    }

    return jsonResponse({ organization: org, role: "owner", created: true }, 201);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Internal server error";
    return errorResponse(message, 500, "internal_error");
  }
});
