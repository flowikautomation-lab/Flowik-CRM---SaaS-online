import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { ProposalVisualEditor } from "@/components/proposals/ProposalVisualEditor";

export const dynamic = "force-dynamic";

export default async function ProposalEditorPage({
  searchParams,
}: {
  searchParams: Promise<{ tenantId?: string }>;
}) {
  const { tenantId: requestedTenantId } = await searchParams;

  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    redirect("/login");
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect("/login");
  }

  let resolvedTenantId = "";

  if (requestedTenantId && /^[0-9a-f-]{36}$/i.test(requestedTenantId)) {
    const [{ data: member }, { data: profile }] = await Promise.all([
      admin
        .from("tenant_members")
        .select("ativo")
        .eq("tenant_id", requestedTenantId)
        .eq("user_id", user.id)
        .maybeSingle(),
      admin.from("profiles").select("is_super_admin").eq("id", user.id).maybeSingle(),
    ]);
    if (profile?.is_super_admin || (member && member.ativo !== false)) {
      resolvedTenantId = requestedTenantId;
    }
  }

  if (!resolvedTenantId) {
    const { data: firstMember } = await admin
      .from("tenant_members")
      .select("tenant_id")
      .eq("user_id", user.id)
      .eq("ativo", true)
      .limit(1)
      .maybeSingle();
    resolvedTenantId = firstMember?.tenant_id || "";
  }

  if (!resolvedTenantId) {
    redirect("/crm");
  }

  return <ProposalVisualEditor tenantId={resolvedTenantId} />;
}
