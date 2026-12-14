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
    const body = await req.json();
    const orgName = typeof body?.organizationName === "string" ? body.organizationName.trim() : "";
    const businessSegment =
      typeof body?.businessSegment === "string" ? body.businessSegment.trim() : "";
    const teamSize = typeof body?.teamSize === "string" ? body.teamSize.trim() : "";
    const pipelineName =
      typeof body?.pipelineName === "string" && body.pipelineName.trim()
        ? body.pipelineName.trim()
        : "Main Sales Pipeline";
    const step = typeof body?.step === "number" ? body.step : 4;
    const finalize = Boolean(body?.finalize);

    const admin = createAdminClient();

    const { data: membership } = await admin
      .from("organization_members")
      .select("organization_id, role")
      .eq("user_id", user.id)
      .in("role", ["owner", "admin"])
      .limit(1)
      .maybeSingle();

    if (!membership) {
      return errorResponse("Organization not found for user", 404, "org_not_found");
    }

    // Verify active subscription before finalizing CRM workspace
    if (finalize) {
      const { data: sub } = await admin
        .from("subscriptions")
        .select("status")
        .eq("organization_id", membership.organization_id)
        .maybeSingle();

      if (!sub || sub.status !== "active") {
        return errorResponse(
          "An active subscription is required to complete onboarding.",
          402,
          "subscription_required"
        );
      }
    }

    const updates: Record<string, unknown> = {
      onboarding_step: Math.min(Math.max(step, 1), 4),
    };
    if (orgName) updates.name = orgName;
    if (businessSegment) updates.business_segment = businessSegment;
    if (teamSize) updates.team_size = teamSize;
    if (finalize) updates.onboarding_completed = true;

    const { data: updatedOrg, error: updateErr } = await admin
      .from("organizations")
      .update(updates)
      .eq("id", membership.organization_id)
      .select("*")
      .single();

    if (updateErr) {
      return errorResponse(updateErr.message, 500, "update_failed");
    }

    // Idempotently create initial CRM pipeline on finalize
    if (finalize) {
      const { data: existingPipeline } = await admin
        .from("pipelines")
        .select("id")
        .eq("organization_id", membership.organization_id)
        .limit(1)
        .maybeSingle();

      if (!existingPipeline) {
        await admin.from("pipelines").insert({
          organization_id: membership.organization_id,
          name: pipelineName,
        });
      }
    }

    return jsonResponse({ organization: updatedOrg });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Internal server error";
    return errorResponse(message, 500, "internal_error");
  }
});
