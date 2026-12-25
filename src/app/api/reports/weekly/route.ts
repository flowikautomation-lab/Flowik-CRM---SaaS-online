import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { verifyCsrfOrigin } from "@/lib/security/session";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { readServerEnv } from "@/lib/env";
import { buildWhiteEmailHtml, escapeEmailHtml } from "@/lib/email/light-template";

const NO_STORE = { "Cache-Control": "no-store, private" };

async function computeWeeklyMetrics(admin: SupabaseClient, tenantId: string) {
  const now = Date.now();
  const weekMs = 7 * 24 * 60 * 60_000;
  const currentStartIso = new Date(now - weekMs).toISOString();
  const prevStartIso = new Date(now - 2 * weekMs).toISOString();

  const [contactsRes, msgsRes, stagesRes] = await Promise.all([
    admin
      .from("contacts")
      .select("id, criado_em, stage_id, comprou, valor_estimado")
      .eq("tenant_id", tenantId)
      .gte("criado_em", prevStartIso),
    admin
      .from("messages")
      .select("contact_id, direcao, remetente, enviada_em, criado_em")
      .eq("tenant_id", tenantId)
      .gte("criado_em", prevStartIso)
      .order("criado_em", { ascending: true })
      .limit(2000),
    admin.from("pipeline_stages").select("id, tipo").eq("tenant_id", tenantId),
  ]);

  const wonStages = new Set(
    (stagesRes.data || []).filter((s) => s.tipo === "ganho").map((s) => s.id)
  );
  const currentStartMs = now - weekMs;

  const contacts = contactsRes.data || [];
  const currContacts = contacts.filter((c) => new Date(c.criado_em).getTime() >= currentStartMs);
  const prevContacts = contacts.filter((c) => new Date(c.criado_em).getTime() < currentStartMs);

  const isWon = (c: { comprou?: boolean | null; stage_id?: string | null }) =>
    Boolean(c.comprou) || (c.stage_id ? wonStages.has(c.stage_id) : false);

  const currWon = currContacts.filter(isWon);
  const prevWon = prevContacts.filter(isWon);

  const currConversionPct =
    currContacts.length > 0 ? Math.round((currWon.length / currContacts.length) * 1000) / 10 : 0;
  const prevConversionPct =
    prevContacts.length > 0 ? Math.round((prevWon.length / prevContacts.length) * 1000) / 10 : 0;

  const revenueCurr = currWon.reduce((acc, c) => acc + (Number(c.valor_estimado) || 0), 0);

  // Average first response time (IA vs Human)
  const lastInboundByContact = new Map<string, number>();
  let aiSumSec = 0;
  let aiCount = 0;
  let humanSumSec = 0;
  let humanCount = 0;

  for (const m of msgsRes.data || []) {
    if (!m.contact_id) continue;
    const ts = new Date(m.enviada_em || m.criado_em).getTime();
    if (ts < currentStartMs) continue;
    if (m.direcao === "in") {
      if (!lastInboundByContact.has(m.contact_id)) lastInboundByContact.set(m.contact_id, ts);
    } else if (m.direcao === "out") {
      const inTs = lastInboundByContact.get(m.contact_id);
      if (inTs !== undefined && ts >= inTs && ts - inTs <= 24 * 3600_000) {
        const diffSec = Math.round((ts - inTs) / 1000);
        if (m.remetente === "ia") {
          aiSumSec += diffSec;
          aiCount += 1;
        } else {
          humanSumSec += diffSec;
          humanCount += 1;
        }
        lastInboundByContact.delete(m.contact_id);
      }
    }
  }

  const totalRespCount = aiCount + humanCount;
  const avgResponseSeconds =
    totalRespCount > 0 ? Math.round((aiSumSec + humanSumSec) / totalRespCount) : 0;
  const avgAiSeconds = aiCount > 0 ? Math.round(aiSumSec / aiCount) : 0;
  const avgHumanSeconds = humanCount > 0 ? Math.round(humanSumSec / humanCount) : 0;

  // Daily series for the last 7 days
  const dailyMap = new Map<string, { label: string; leads: number; convertidos: number }>();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now - i * 86_400_000);
    const key = d.toISOString().slice(0, 10);
    const label = `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
    dailyMap.set(key, { label, leads: 0, convertidos: 0 });
  }
  for (const c of currContacts) {
    const key = String(c.criado_em).slice(0, 10);
    const bucket = dailyMap.get(key);
    if (bucket) {
      bucket.leads += 1;
      if (isWon(c)) bucket.convertidos += 1;
    }
  }

  return {
    periodStart: currentStartIso,
    periodEnd: new Date(now).toISOString(),
    leads: {
      current: currContacts.length,
      previous: prevContacts.length,
      deltaPct:
        prevContacts.length > 0
          ? Math.round(((currContacts.length - prevContacts.length) / prevContacts.length) * 100)
          : currContacts.length > 0
            ? 100
            : 0,
    },
    responseTime: {
      avgSeconds: avgResponseSeconds,
      avgAiSeconds,
      avgHumanSeconds,
      samples: totalRespCount,
    },
    conversion: {
      wonCurrent: currWon.length,
      wonPrevious: prevWon.length,
      rateCurrentPct: currConversionPct,
      ratePreviousPct: prevConversionPct,
      revenueCurrent: revenueCurr,
    },
    daily: Array.from(dailyMap.values()),
  };
}

function formatSecondsPt(sec: number): string {
  if (sec <= 0) return "Sem dados";
  if (sec < 60) return `${sec}s`;
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
}

export async function GET(req: NextRequest) {
  const tenantId = req.nextUrl.searchParams.get("tenant_id") || "";
  if (!z.string().uuid().safeParse(tenantId).success) {
    return NextResponse.json({ error: "tenant_id inválido." }, { status: 400, headers: NO_STORE });
  }
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    return NextResponse.json({ error: "Serviço indisponível." }, { status: 503, headers: NO_STORE });
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401, headers: NO_STORE });
  }
  const [{ data: member }, { data: profile }] = await Promise.all([
    admin
      .from("tenant_members")
      .select("role, ativo")
      .eq("tenant_id", tenantId)
      .eq("user_id", user.id)
      .maybeSingle(),
    admin.from("profiles").select("is_super_admin").eq("id", user.id).maybeSingle(),
  ]);
  if (!profile?.is_super_admin && (!member || member.ativo === false)) {
    return NextResponse.json({ error: "Sem permissão." }, { status: 403, headers: NO_STORE });
  }

  const rl = await checkRateLimit("api", `weekly-report:${user.id}`, { limit: 30, windowSeconds: 60 });
  if (!rl.allowed) return buildRateLimitResponse(rl);

  const report = await computeWeeklyMetrics(admin, tenantId);
  return NextResponse.json({ ok: true, report }, { headers: NO_STORE });
}

const sendSchema = z.object({
  tenant_id: z.string().uuid(),
  email: z.string().trim().email().max(254).optional(),
});

export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "CSRF validation failed." }, { status: 403, headers: NO_STORE });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400, headers: NO_STORE });
  }
  const parsed = sendSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400, headers: NO_STORE });
  }
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    return NextResponse.json({ error: "Serviço indisponível." }, { status: 503, headers: NO_STORE });
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401, headers: NO_STORE });
  }

  const [{ data: member }, { data: profile }, { data: tenant }] = await Promise.all([
    admin
      .from("tenant_members")
      .select("role, ativo")
      .eq("tenant_id", parsed.data.tenant_id)
      .eq("user_id", user.id)
      .maybeSingle(),
    admin.from("profiles").select("is_super_admin").eq("id", user.id).maybeSingle(),
    admin.from("tenants").select("nome").eq("id", parsed.data.tenant_id).maybeSingle(),
  ]);
  const allowed =
    Boolean(profile?.is_super_admin) ||
    (member?.ativo !== false && (member?.role === "owner" || member?.role === "admin"));
  if (!allowed) {
    return NextResponse.json({ error: "Apenas Owner ou Admin podem enviar o relatório por e-mail." }, { status: 403, headers: NO_STORE });
  }

  const rl = await checkRateLimit("api", `weekly-report-send:${user.id}`, { limit: 5, windowSeconds: 300 });
  if (!rl.allowed) return buildRateLimitResponse(rl);

  const recipient = (parsed.data.email || user.email || "").trim().toLowerCase();
  if (!recipient) {
    return NextResponse.json({ error: "E-mail destinatário ausente." }, { status: 400, headers: NO_STORE });
  }
  const resendKey = readServerEnv("RESEND_API_KEY") || readServerEnv("EMAIL_PROVIDER_API_KEY");
  const from = readServerEnv("EMAIL_FROM_ADDRESS") || "Flowik CRM <noreply@flowik.online>";
  if (!resendKey) {
    return NextResponse.json({ error: "Serviço de e-mail não configurado." }, { status: 503, headers: NO_STORE });
  }

  const report = await computeWeeklyMetrics(admin, parsed.data.tenant_id);
  const company = escapeEmailHtml(tenant?.nome || "seu workspace");
  const html = buildWhiteEmailHtml({
    eyebrow: "Relatório Semanal",
    title: `Desempenho dos últimos 7 dias: ${company}`,
    bodyHtml: `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:18px 0;border-collapse:separate;border-spacing:8px 0;">
        <tr>
          <td style="width:33%;padding:14px;background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;text-align:center;">
            <p style="margin:0 0 4px;font-size:11px;font-weight:600;color:#64748B;text-transform:uppercase;">Leads</p>
            <p style="margin:0;font-size:24px;font-weight:700;color:#0F172A;">${report.leads.current}</p>
            <p style="margin:4px 0 0;font-size:11px;color:#475569;">Anterior: ${report.leads.previous}</p>
          </td>
          <td style="width:33%;padding:14px;background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;text-align:center;">
            <p style="margin:0 0 4px;font-size:11px;font-weight:600;color:#64748B;text-transform:uppercase;">Tempo médio</p>
            <p style="margin:0;font-size:24px;font-weight:700;color:#0F172A;">${escapeEmailHtml(formatSecondsPt(report.responseTime.avgSeconds))}</p>
            <p style="margin:4px 0 0;font-size:11px;color:#475569;">IA: ${escapeEmailHtml(formatSecondsPt(report.responseTime.avgAiSeconds))}</p>
          </td>
          <td style="width:33%;padding:14px;background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;text-align:center;">
            <p style="margin:0 0 4px;font-size:11px;font-weight:600;color:#64748B;text-transform:uppercase;">Conversão</p>
            <p style="margin:0;font-size:24px;font-weight:700;color:#0F172A;">${report.conversion.rateCurrentPct}%</p>
            <p style="margin:4px 0 0;font-size:11px;color:#475569;">Ganhos: ${report.conversion.wonCurrent}</p>
          </td>
        </tr>
      </table>`,
    footerNote: "Relatório gerado automaticamente com dados reais do seu workspace no Flowik CRM.",
  });

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: [recipient],
      subject: `Relatório semanal | ${tenant?.nome || "Flowik CRM"}`,
      html,
      text: `Relatório semanal: ${report.leads.current} leads, tempo médio ${formatSecondsPt(report.responseTime.avgSeconds)}, conversão ${report.conversion.rateCurrentPct}%.`,
    }),
  });

  if (!res.ok) {
    return NextResponse.json({ error: "Falha ao enviar o e-mail do relatório." }, { status: 502, headers: NO_STORE });
  }

  return NextResponse.json({ ok: true, sentTo: recipient }, { headers: NO_STORE });
}
