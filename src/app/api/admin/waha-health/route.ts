import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  assertPinnedWahaUrl,
  buildCfAccessHeaders,
  getWahaRuntimeConfig,
} from "@/lib/whatsapp/waha-config";
import { verifyCsrfOrigin } from "@/lib/security/session";

async function requireSuperAdmin() {
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) return { ok: false as const, res: NextResponse.json({ error: "Serviço indisponível." }, { status: 503 }) };
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false as const, res: NextResponse.json({ error: "Não autenticado." }, { status: 401 }) };
  const { data: profile } = await admin.from("profiles").select("is_super_admin").eq("id", user.id).maybeSingle();
  if (!profile?.is_super_admin) {
    return { ok: false as const, res: NextResponse.json({ error: "Acesso restrito a Super Admin." }, { status: 403 }) };
  }
  return { ok: true as const, admin };
}

export async function GET() {
  const auth = await requireSuperAdmin();
  if (!auth.ok) return auth.res;
  const { admin } = auth;

  const cfg = getWahaRuntimeConfig();
  const headers: Record<string, string> = { ...buildCfAccessHeaders(cfg) };
  if (cfg.apiKey) headers["X-Api-Key"] = cfg.apiKey;

  const pingRes = await fetch(assertPinnedWahaUrl(`${cfg.baseUrl}/ping`, cfg.baseUrl).toString(), {
    method: "GET",
    headers,
    cache: "no-store",
    signal: AbortSignal.timeout(5_000),
  }).catch(() => null);

  const serverOnline = Boolean(pingRes?.ok);

  const { data: sessions } = await admin
    .from("whatsapp_sessions")
    .select("id, tenant_id, waha_session_name, session_name, status, connection_status, phone_last4, atualizado_em, tenants(nome)")
    .order("atualizado_em", { ascending: false })
    .limit(50);

  const enriched = await Promise.all(
    (sessions || []).map(async (s) => {
      const sName = s.waha_session_name || s.session_name;
      let liveStatus = "UNKNOWN";
      if (serverOnline && sName) {
        const probe = await fetch(
          assertPinnedWahaUrl(`${cfg.baseUrl}/api/sessions/${encodeURIComponent(sName)}`, cfg.baseUrl).toString(),
          { headers, cache: "no-store", signal: AbortSignal.timeout(4_000) }
        ).catch(() => null);
        if (probe?.ok) {
          const pj = (await probe.json().catch(() => null)) as { status?: string } | null;
          liveStatus = String(pj?.status || "UNKNOWN").toUpperCase();
        } else if (probe?.status === 404) {
          liveStatus = "MISSING";
        }
      }
      const tenant = (s as unknown as { tenants?: { nome?: string } | null }).tenants;
      return {
        id: s.id,
        tenantId: s.tenant_id,
        tenantName: tenant?.nome || s.tenant_id,
        dbStatus: s.status,
        liveStatus,
        phoneLast4: s.phone_last4,
        updatedAt: s.atualizado_em,
      };
    })
  );

  return NextResponse.json({ ok: true, serverOnline, sessions: enriched });
}

const restartSchema = z.object({ sessionId: z.string().uuid() });

export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) return NextResponse.json({ error: "Origem não autorizada." }, { status: 403 });
  const auth = await requireSuperAdmin();
  if (!auth.ok) return auth.res;
  const { admin } = auth;

  const parsed = restartSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "sessionId inválido." }, { status: 400 });

  const { data: s } = await admin
    .from("whatsapp_sessions")
    .select("id, waha_session_name, session_name")
    .eq("id", parsed.data.sessionId)
    .maybeSingle();

  const sName = s?.waha_session_name || s?.session_name;
  if (!sName) return NextResponse.json({ error: "Sessão não encontrada." }, { status: 404 });

  const cfg = getWahaRuntimeConfig(req.nextUrl.origin);
  const headers: Record<string, string> = { "Content-Type": "application/json", ...buildCfAccessHeaders(cfg) };
  if (cfg.apiKey) headers["X-Api-Key"] = cfg.apiKey;

  const r = await fetch(
    assertPinnedWahaUrl(`${cfg.baseUrl}/api/sessions/${encodeURIComponent(sName)}/restart`, cfg.baseUrl).toString(),
    { method: "POST", headers, signal: AbortSignal.timeout(10_000) }
  ).catch(() => null);

  return NextResponse.json({ ok: Boolean(r?.ok), status: r?.status ?? 0 });
}
