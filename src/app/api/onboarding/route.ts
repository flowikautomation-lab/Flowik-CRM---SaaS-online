import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function POST(req: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();

  if (!supabase || !admin) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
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

  const { data: membership } = await admin
    .from("organization_members")
    .select("organization_id, role")
    .eq("user_id", user.id)
    .in("role", ["owner", "admin"])
    .limit(1)
    .maybeSingle();

  if (!membership) {
    return NextResponse.json({ error: "Organization not found" }, { status: 404 });
  }

  if (finalize) {
    const { data: sub } = await admin
      .from("subscriptions")
      .select("status")
      .eq("organization_id", membership.organization_id)
      .maybeSingle();

    if (!sub || sub.status !== "active") {
      return NextResponse.json(
        { error: "An active subscription is required to complete onboarding." },
        { status: 402 }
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

  const { data: updatedOrg, error } = await admin
    .from("organizations")
    .update(updates)
    .eq("id", membership.organization_id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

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

  return NextResponse.json({ organization: updatedOrg });
}
