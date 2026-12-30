import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { verifyCsrfOrigin } from "@/lib/security/session";

const patchSchema = z.object({
  tenantId: z.string().uuid(),
  hot_lead_alert_enabled: z.boolean().optional(),
  hot_lead_score_threshold: z.number().int().min(10).max(100).optional(),
  hot_lead_sla_minutes: z.number().int().min(1).max(180).optional(),
  hot_lead_notify_phone: z.string().max(32).nullable().optional(),
  agenda_reminders_enabled: z.boolean().optional(),
  agenda_remind_24h: z.boolean().optional(),
  agenda_remind_2h: z.boolean().optional(),
  agenda_remind_15m: z.boolean().optional(),
  weekly_report_enabled: z.boolean().optional(),
  weekly_report_phone: z.string().max(32).nullable().optional(),
  nps_enabled: z.boolean().optional(),
  nps_delay_days: z.number().int().min(1).max(30).optional(),
  nps_google_review_url: z.string().max(500).nullable().optional(),
  winback_enabled: z.boolean().optional(),
  winback_days: z.number().int().min(7).max(180).optional(),
  cnpj_auto_enrich: z.boolean().optional(),
  meta_capi_enabled: z.boolean().optional(),
  meta_capi_pixel_id: z.string().max(64).nullable().optional(),
  meta_capi_access_token: z.string().max(512).nullable().optional(),
  agency_mode_enabled: z.boolean().optional(),
});

export async function GET(req: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) return NextResponse.json({ error: "Serviço indisponível." }, { status: 503 });
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const tenantId = req.nextUrl.searchParams.get("tenantId") || "";
  if (!/^[0-9a-f-]{36}$/i.test(tenantId)) return NextResponse.json({ error: "tenantId inválido." }, { status: 400 });

  const [{ data: member }, { data: profile }] = await Promise.all([
    admin.from("tenant_members").select("ativo").eq("tenant_id", tenantId).eq("user_id", user.id).maybeSingle(),
    admin.from("profiles").select("is_super_admin").eq("id", user.id).maybeSingle(),
  ]);
  if (!profile?.is_super_admin && (!member || member.ativo === false)) {
    return NextResponse.json({ error: "Sem permissão." }, { status: 403 });
  }

  const { data } = await admin.from("automation_settings").select("*").eq("tenant_id", tenantId).maybeSingle();
  const safe = data
    ? {
        ...data,
        has_meta_capi_token: Boolean(data.meta_capi_access_token),
        meta_capi_access_token: data.meta_capi_access_token ? "••••••••" : "",
      }
    : {
        tenant_id: tenantId,
        hot_lead_alert_enabled: false,
        hot_lead_score_threshold: 75,
        hot_lead_sla_minutes: 5,
        hot_lead_notify_phone: "",
        agenda_reminders_enabled: false,
        agenda_remind_24h: true,
        agenda_remind_2h: true,
        agenda_remind_15m: true,
        weekly_report_enabled: false,
        weekly_report_phone: "",
        nps_enabled: false,
        nps_delay_days: 3,
        nps_google_review_url: "",
        winback_enabled: false,
        winback_days: 30,
        cnpj_auto_enrich: true,
        meta_capi_enabled: false,
        meta_capi_pixel_id: "",
        meta_capi_access_token: "",
        has_meta_capi_token: false,
        agency_mode_enabled: false,
      };

  return NextResponse.json({ ok: true, settings: safe });
}

export async function PATCH(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) return NextResponse.json({ error: "Origem não autorizada." }, { status: 403 });
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) return NextResponse.json({ error: "Serviço indisponível." }, { status: 503 });
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Configurações inválidas." }, { status: 400 });

  const { tenantId, meta_capi_access_token, ...rest } = parsed.data;
  const [{ data: member }, { data: profile }] = await Promise.all([
    admin.from("tenant_members").select("ativo").eq("tenant_id", tenantId).eq("user_id", user.id).maybeSingle(),
    admin.from("profiles").select("is_super_admin").eq("id", user.id).maybeSingle(),
  ]);
  if (!profile?.is_super_admin && (!member || member.ativo === false)) {
    return NextResponse.json({ error: "Sem permissão." }, { status: 403 });
  }

  const updatePayload: Record<string, unknown> = {
    tenant_id: tenantId,
    ...rest,
    updated_at: new Date().toISOString(),
  };
  // Only overwrite token if user actually typed a new non-masked token
  if (typeof meta_capi_access_token === "string" && !meta_capi_access_token.includes("••")) {
    updatePayload.meta_capi_access_token = meta_capi_access_token.trim() || null;
  }

  const { error } = await admin.from("automation_settings").upsert(updatePayload, { onConflict: "tenant_id" });
  if (error) return NextResponse.json({ error: "Erro ao salvar configurações." }, { status: 500 });

  return NextResponse.json({ ok: true });
}
