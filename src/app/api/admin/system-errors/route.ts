import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { verifyCsrfOrigin } from "@/lib/security/session";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";

const NO_STORE = { "Cache-Control": "no-store, private" };

async function requireSuperAdmin() {
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    return { error: NextResponse.json({ error: "Serviço indisponível." }, { status: 503, headers: NO_STORE }) };
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: NextResponse.json({ error: "Não autenticado." }, { status: 401, headers: NO_STORE }) };
  }
  const { data: profile } = await admin
    .from("profiles")
    .select("is_super_admin")
    .eq("id", user.id)
    .maybeSingle();
  if (profile?.is_super_admin !== true) {
    return {
      error: NextResponse.json({ error: "Acesso exclusivo para Super ADM." }, { status: 403, headers: NO_STORE }),
    };
  }
  return { admin, user };
}

export async function GET(req: NextRequest) {
  const ctx = await requireSuperAdmin();
  if ("error" in ctx) return ctx.error;

  const rl = await checkRateLimit("api", `admin-sys-err:${ctx.user.id}`, {
    limit: 60,
    windowSeconds: 60,
  });
  if (!rl.allowed) return buildRateLimitResponse(rl);

  const onlyUnresolved = req.nextUrl.searchParams.get("status") === "open";
  const sourceFilter = (req.nextUrl.searchParams.get("source") || "").trim();

  let sysQuery = ctx.admin
    .from("system_error_logs")
    .select("id, source, severity, route, tenant_id, user_id, error_code, message, stack_excerpt, metadata, resolved_at, created_at")
    .order("created_at", { ascending: false })
    .limit(100);

  if (onlyUnresolved) {
    sysQuery = sysQuery.is("resolved_at", null);
  }
  if (
    sourceFilter &&
    ["api", "frontend", "edge_function", "billing", "auth", "n8n", "integration", "system"].includes(
      sourceFilter
    )
  ) {
    sysQuery = sysQuery.eq("source", sourceFilter);
  }

  const [{ data: systemLogs, error: sysErr }, { data: n8nLogs }, { count: unresolvedCount }] =
    await Promise.all([
      sysQuery,
      ctx.admin
        .from("n8n_workflow_errors")
        .select("id, tenant_id, workflow_id, workflow_name, execution_id, last_node, error_message, created_at")
        .order("created_at", { ascending: false })
        .limit(50),
      ctx.admin
        .from("system_error_logs")
        .select("id", { count: "exact", head: true })
        .is("resolved_at", null),
    ]);

  if (sysErr) {
    return NextResponse.json({ error: "Erro ao consultar logs do sistema." }, { status: 500, headers: NO_STORE });
  }

  return NextResponse.json(
    {
      unresolvedCount: unresolvedCount ?? 0,
      systemLogs: systemLogs ?? [],
      n8nLogs: n8nLogs ?? [],
    },
    { status: 200, headers: NO_STORE }
  );
}

const resolveSchema = z.object({
  id: z.string().uuid().optional(),
  resolveAll: z.boolean().optional(),
});

export async function PATCH(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "CSRF validation failed." }, { status: 403, headers: NO_STORE });
  }
  const ctx = await requireSuperAdmin();
  if ("error" in ctx) return ctx.error;

  const body = await req.json().catch(() => ({}));
  const parsed = resolveSchema.safeParse(body);
  if (!parsed.success || (!parsed.data.id && !parsed.data.resolveAll)) {
    return NextResponse.json({ error: "Informe id ou resolveAll." }, { status: 400, headers: NO_STORE });
  }

  const nowIso = new Date().toISOString();
  if (parsed.data.resolveAll) {
    await ctx.admin
      .from("system_error_logs")
      .update({ resolved_at: nowIso, resolved_by: ctx.user.id })
      .is("resolved_at", null);
  } else if (parsed.data.id) {
    await ctx.admin
      .from("system_error_logs")
      .update({ resolved_at: nowIso, resolved_by: ctx.user.id })
      .eq("id", parsed.data.id);
  }

  return NextResponse.json({ ok: true }, { status: 200, headers: NO_STORE });
}
