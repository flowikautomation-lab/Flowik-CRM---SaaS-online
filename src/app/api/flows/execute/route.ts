import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { assertPinnedWahaUrl, buildCfAccessHeaders, getWahaRuntimeConfig } from "@/lib/whatsapp/waha-config";
import { verifyCsrfOrigin } from "@/lib/security/session";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";

const ExecuteFlowSchema = z.object({
  tenant_id: z.string().uuid(),
  flow_id: z.string().uuid(),
  mode: z.enum(["test", "run_inactivity"]).default("test"),
});

interface FlowDefinition {
  version?: number;
  condicao?: {
    palavra_chave?: string;
    delay_horas?: number;
  };
  acoes?: {
    mensagem?: string;
    adicionar_tag?: string;
    mover_stage_id?: string | null;
    pausar_ia?: boolean;
  };
}

/**
 * POST /api/flows/execute
 * Validates and tests an automation flow, or executes an inactivity follow-up run
 * strictly scoped to the authenticated workspace (owner/admin only).
 */
export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "CSRF validation failed" }, { status: 403 });
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase não configurado." }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = ExecuteFlowSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Parâmetros inválidos." }, { status: 400 });
  }

  const { tenant_id: tenantId, flow_id: flowId, mode } = parsed.data;
  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Serviço de banco indisponível." }, { status: 503 });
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

  const isAllowed =
    Boolean(profile?.is_super_admin) ||
    (member?.ativo !== false && (member?.role === "owner" || member?.role === "admin"));
  if (!isAllowed) {
    return NextResponse.json(
      { error: "Somente Owner e Admin podem testar ou executar fluxos." },
      { status: 403 }
    );
  }

  const rl = await checkRateLimit("api", `flows-exec:${tenantId}:${user.id}`, {
    limit: 15,
    windowSeconds: 60,
  });
  if (!rl.allowed) return buildRateLimitResponse(rl);

  if (!profile?.is_super_admin) {
    const { data: accessLevel } = await admin.rpc("tenant_access", { t: tenantId });
    if (accessLevel === "bloqueado") {
      return NextResponse.json(
        {
          error: "Período de teste expirado ou assinatura inativa. Regularize seu plano em Billing.",
          code: "subscription_blocked",
        },
        { status: 403 }
      );
    }
  }

  const { data: flow, error: flowErr } = await admin
    .from("automation_flows")
    .select("id, tenant_id, nome, gatilho, ativo, definicao, execucoes_total")
    .eq("id", flowId)
    .eq("tenant_id", tenantId)
    .maybeSingle();

  if (flowErr || !flow) {
    return NextResponse.json({ error: "Fluxo não encontrado neste workspace." }, { status: 404 });
  }

  const def = (flow.definicao && typeof flow.definicao === "object"
    ? flow.definicao
    : {}) as FlowDefinition;
  const acoes = def.acoes || {};
  const hasAction = Boolean(
    acoes.mensagem?.trim() || acoes.adicionar_tag?.trim() || acoes.mover_stage_id || acoes.pausar_ia
  );

  if (!hasAction) {
    return NextResponse.json(
      {
        error: "Este fluxo ainda não tem nenhuma ação configurada. Clique em editar para definir mensagem, tag ou etapa.",
      },
      { status: 400 }
    );
  }

  const nowIso = new Date().toISOString();

  if (mode === "run_inactivity" && flow.gatilho === "inatividade_24h") {
    const delayHours = Math.max(1, Math.min(720, Number(def.condicao?.delay_horas || 24)));
    const cutoffIso = new Date(Date.now() - delayHours * 3600_000).toISOString();

    const { data: contacts } = await admin
      .from("contacts")
      .select("id, chat_id, nome, ultima_msg_em, tags")
      .eq("tenant_id", tenantId)
      .not("ultima_msg_em", "is", null)
      .lte("ultima_msg_em", cutoffIso)
      .limit(20);

    const eligible = contacts || [];
    let sentCount = 0;

    if (eligible.length > 0 && acoes.mensagem?.trim()) {
      const { data: session } = await admin
        .from("whatsapp_sessions")
        .select("waha_session_name, session_name")
        .eq("tenant_id", tenantId)
        .eq("connection_status", "connected")
        .order("connected_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (session) {
        const wahaConfig = getWahaRuntimeConfig();
        const wahaSessionName = session.waha_session_name || session.session_name;
        const cfHeaders = buildCfAccessHeaders(wahaConfig);
        const pinnedUrl = assertPinnedWahaUrl(`${wahaConfig.baseUrl}/api/sendText`, wahaConfig.baseUrl);

        for (const c of eligible) {
          const personalized = acoes.mensagem.replace(/\{\{nome\}\}/gi, c.nome || "tudo bem");
          const headers = new Headers({ "Content-Type": "application/json" });
          if (wahaConfig.apiKey) headers.set("X-Api-Key", wahaConfig.apiKey);
          for (const [k, v] of Object.entries(cfHeaders)) headers.set(k, v);

          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 8_000);
          try {
            const res = await fetch(pinnedUrl.toString(), {
              method: "POST",
              headers,
              body: JSON.stringify({
                session: wahaSessionName,
                chatId: c.chat_id,
                text: personalized,
              }),
              cache: "no-store",
              redirect: "manual",
              signal: controller.signal,
            });
            if (res.ok) {
              sentCount += 1;
              await admin.from("messages").insert({
                tenant_id: tenantId,
                contact_id: c.id,
                direcao: "out",
                remetente: "ia",
                tipo: "texto",
                conteudo: personalized,
                enviada_em: nowIso,
              });
            }
          } catch {
            // Continue with remaining contacts
          } finally {
            clearTimeout(timer);
          }
        }
      }
    }

    await admin
      .from("automation_flows")
      .update({
        execucoes_total: Number(flow.execucoes_total || 0) + Math.max(1, sentCount),
        ultima_execucao_em: nowIso,
      })
      .eq("id", flowId)
      .eq("tenant_id", tenantId);

    return NextResponse.json({
      ok: true,
      matchedContacts: eligible.length,
      sentCount,
      message:
        eligible.length === 0
          ? `Nenhum contato inativo há mais de ${delayHours}h neste momento.`
          : sentCount > 0
            ? `Follow-up enviado para ${sentCount} de ${eligible.length} contato(s) inativo(s).`
            : `${eligible.length} contato(s) encontrado(s), mas nenhuma mensagem foi disparada (verifique conexão WhatsApp e mensagem configurada).`,
    });
  }

  // Test mode: validate & bump execution counter
  const nextCount = Number(flow.execucoes_total || 0) + 1;
  await admin
    .from("automation_flows")
    .update({
      execucoes_total: nextCount,
      ultima_execucao_em: nowIso,
    })
    .eq("id", flowId)
    .eq("tenant_id", tenantId);

  return NextResponse.json({
    ok: true,
    execucoes_total: nextCount,
    summary: `Fluxo "${flow.nome}" validado e testado com sucesso.`,
  });
}
