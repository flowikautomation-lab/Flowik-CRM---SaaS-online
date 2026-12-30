import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { verifyCsrfOrigin } from "@/lib/security/session";

const postSchema = z.object({
  agencyTenantId: z.string().uuid(),
  clientTenantId: z.string().uuid(),
  label: z.string().max(120).optional(),
  monthlyFee: z.number().nonnegative().default(0),
});

export async function GET(req: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) return NextResponse.json({ error: "Serviço indisponível." }, { status: 503 });
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const agencyTenantId = req.nextUrl.searchParams.get("tenantId") || "";
  if (!/^[0-9a-f-]{36}$/i.test(agencyTenantId)) {
    return NextResponse.json({ error: "tenantId inválido." }, { status: 400 });
  }

  const [{ data: member }, { data: profile }] = await Promise.all([
    admin.from("tenant_members").select("ativo").eq("tenant_id", agencyTenantId).eq("user_id", user.id).maybeSingle(),
    admin.from("profiles").select("is_super_admin").eq("id", user.id).maybeSingle(),
  ]);
  if (!profile?.is_super_admin && (!member || member.ativo === false)) {
    return NextResponse.json({ error: "Sem permissão." }, { status: 403 });
  }

  const { data: links } = await admin
    .from("agency_clients")
    .select("id, client_tenant_id, label, monthly_fee, status, created_at")
    .eq("agency_tenant_id", agencyTenantId)
    .order("created_at", { ascending: false });

  const clientIds = (links || []).map((l) => String(l.client_tenant_id));
  const sinceIso = new Date(Date.now() - 30 * 86_400_000).toISOString();

  const clients = await Promise.all(
    (links || []).map(async (link) => {
      const cid = String(link.client_tenant_id);
      const [{ data: tenant }, { count: leads30d }, { count: sales30d }, { count: aiReplies }, { data: sess }] =
        await Promise.all([
          admin.from("tenants").select("id, nome, plano, business_segment").eq("id", cid).maybeSingle(),
          admin.from("contacts").select("id", { count: "exact", head: true }).eq("tenant_id", cid).gte("criado_em", sinceIso),
          admin.from("contacts").select("id", { count: "exact", head: true }).eq("tenant_id", cid).eq("comprou", true).gte("atualizado_em", sinceIso),
          admin.from("messages").select("id", { count: "exact", head: true }).eq("tenant_id", cid).eq("remetente", "ia").gte("criado_em", sinceIso),
          admin.from("whatsapp_sessions").select("connection_status, status").eq("tenant_id", cid).limit(1).maybeSingle(),
        ]);

      const waConnected =
        sess?.connection_status === "connected" || String(sess?.status || "").toUpperCase() === "WORKING";
      const convRate = leads30d && leads30d > 0 ? Math.round(((sales30d || 0) / leads30d) * 100) : 0;

      return {
        id: link.id,
        clientTenantId: cid,
        name: link.label || tenant?.nome || "Cliente",
        plan: tenant?.plano || "trial",
        segment: tenant?.business_segment || null,
        monthlyFee: Number(link.monthly_fee || 0),
        status: link.status,
        waConnected,
        leads30d: leads30d || 0,
        sales30d: sales30d || 0,
        aiReplies30d: aiReplies || 0,
        conversionRate: convRate,
      };
    })
  );

  // Also list other workspaces this user belongs to (so they can link easily)
  const { data: myMemberships } = await admin
    .from("tenant_members")
    .select("tenant_id, tenants(id, nome)")
    .eq("user_id", user.id)
    .neq("tenant_id", agencyTenantId);

  const available = (myMemberships || [])
    .map((m) => {
      const t = (m as unknown as { tenants?: { id?: string; nome?: string } | null }).tenants;
      return t?.id && !clientIds.includes(t.id) ? { id: t.id, nome: t.nome || t.id } : null;
    })
    .filter(Boolean);

  return NextResponse.json({ ok: true, clients, available });
}

export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Origem não autorizada." }, { status: 403 });
  }
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) return NextResponse.json({ error: "Serviço indisponível." }, { status: 503 });
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const parsed = postSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });

  const { agencyTenantId, clientTenantId, label, monthlyFee } = parsed.data;

  // Verify user belongs to BOTH agency and client workspace (strict multi-tenant isolation!)
  const [{ data: profile }, { data: mAgency }, { data: mClient }] = await Promise.all([
    admin.from("profiles").select("is_super_admin").eq("id", user.id).maybeSingle(),
    admin.from("tenant_members").select("ativo").eq("tenant_id", agencyTenantId).eq("user_id", user.id).maybeSingle(),
    admin.from("tenant_members").select("ativo").eq("tenant_id", clientTenantId).eq("user_id", user.id).maybeSingle(),
  ]);
  if (!profile?.is_super_admin && (!mAgency || mAgency.ativo === false || !mClient || mClient.ativo === false)) {
    return NextResponse.json({ error: "Você precisa pertencer a ambos os workspaces." }, { status: 403 });
  }

  const { error } = await admin.from("agency_clients").upsert(
    {
      agency_tenant_id: agencyTenantId,
      client_tenant_id: clientTenantId,
      label: label || null,
      monthly_fee: monthlyFee,
      status: "active",
    },
    { onConflict: "agency_tenant_id,client_tenant_id" }
  );
  if (error) return NextResponse.json({ error: "Erro ao vincular cliente." }, { status: 500 });

  return NextResponse.json({ ok: true });
}
