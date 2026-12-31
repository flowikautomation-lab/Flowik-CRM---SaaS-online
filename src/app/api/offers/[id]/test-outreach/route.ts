import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authorizeWorkspaceRequest } from "@/lib/security/authorize";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { buildCfAccessHeaders, getWahaRuntimeConfig } from "@/lib/whatsapp/waha-config";
import { resolveWahaOutboundChatId } from "@/lib/whatsapp/types";

const paramsSchema = z.object({ id: z.string().uuid() });
const bodySchema = z.object({
  phone: z.string().trim().min(8).max(32),
  lead_nome: z.string().trim().max(120).optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await authorizeWorkspaceRequest(req, "api:offers:outreach:update");
  if (!auth.ok) return auth.response;

  const parsedParams = paramsSchema.safeParse(await context.params);
  if (!parsedParams.success) {
    return NextResponse.json({ error: "Oferta inválida." }, { status: 400 });
  }

  const parsedBody = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsedBody.success) {
    return NextResponse.json({ error: "Informe um número de WhatsApp válido." }, { status: 400 });
  }

  const digits = parsedBody.data.phone.replace(/\D/g, "");
  if (digits.length < 10) {
    return NextResponse.json(
      { error: "Informe DDD + número (mínimo 10 dígitos)." },
      { status: 400 }
    );
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Banco indisponível." }, { status: 503 });
  }

  const { data: tenants } = await admin
    .from("tenants")
    .select("id, nome")
    .eq("organization_id", auth.ctx.organizationId);
  const tenantMap = new Map((tenants || []).map((t) => [String(t.id), String(t.nome || "sua empresa")]));

  const { data: offer } = await admin
    .from("offers")
    .select("id, tenant_id, nome")
    .eq("id", parsedParams.data.id)
    .maybeSingle();

  if (!offer || !tenantMap.has(String(offer.tenant_id))) {
    return NextResponse.json({ error: "Oferta não encontrada." }, { status: 404 });
  }

  const tenantId = String(offer.tenant_id);
  const { data: waSession } = await admin
    .from("whatsapp_sessions")
    .select("session_name, waha_session_name, status, connection_status")
    .eq("tenant_id", tenantId)
    .or(
      "connection_status.eq.connected,status.eq.WORKING,status.eq.connected,status.eq.CONNECTED,status.eq.ONLINE,status.eq.open"
    )
    .order("atualizado_em", { ascending: false, nullsFirst: false })
    .limit(1)
    .maybeSingle();

  const resolvedSessionName = String(
    (waSession as { waha_session_name?: string | null; session_name?: string | null } | null)
      ?.waha_session_name ||
      waSession?.session_name ||
      ""
  ).trim();

  if (!resolvedSessionName) {
    return NextResponse.json(
      {
        error:
          "Nenhum WhatsApp conectado neste workspace. Conecte em Integrações antes de testar o disparo real.",
        code: "no_whatsapp_session",
      },
      { status: 409 }
    );
  }

  const { data: agentRows } = await admin
    .from("ai_agents")
    .select("id, nome, tipo, empresa_info")
    .eq("tenant_id", tenantId)
    .eq("ativo", true)
    .order("criado_em", { ascending: true });

  const activeAgents = (agentRows || []) as Array<{
    id: string;
    nome?: string | null;
    tipo?: string | null;
    empresa_info?: Record<string, unknown> | null;
  }>;
  const agentRow =
    activeAgents.find((a) => String(a.nome || "").toLowerCase().includes("atendimento comercial")) ||
    activeAgents.find((a) => a.tipo === "atendimento") ||
    activeAgents[0] ||
    null;

  const siteFormCfg =
    agentRow?.empresa_info &&
    typeof agentRow.empresa_info === "object" &&
    (agentRow.empresa_info as Record<string, unknown>).site_form_config &&
    typeof (agentRow.empresa_info as Record<string, unknown>).site_form_config === "object"
      ? ((agentRow.empresa_info as Record<string, unknown>).site_form_config as {
          splitMessages?: boolean;
          messages?: string[];
        })
      : null;

  const firstName = (parsedBody.data.lead_nome || "Teste").trim().split(/\s+/)[0];
  const interpolate = (tpl: string) =>
    tpl
      .replace(/\{nome\}/gi, firstName)
      .replace(/\{oferta\}/gi, String(offer.nome || "sua oferta"))
      .trim();

  const configuredBubbles = Array.isArray(siteFormCfg?.messages)
    ? siteFormCfg.messages.map((m) => interpolate(String(m || ""))).filter(Boolean)
    : [];

  const bubbles =
    configuredBubbles.length > 0
      ? siteFormCfg?.splitMessages === false
        ? [configuredBubbles.join("\n\n")]
        : configuredBubbles
      : [
          `Olá, ${firstName}! Este é um teste real do formulário da oferta "${offer.nome}" no Flowik CRM.`,
          `Seu disparo automático está funcionando com ${agentRow?.nome || "seu Agente de IA"}!`,
        ];

  const normalizedDigits = digits.length === 10 || digits.length === 11 ? `55${digits}` : digits;
  const candidateChatIds: string[] = [resolveWahaOutboundChatId(null, normalizedDigits)];
  if (normalizedDigits.startsWith("55") && normalizedDigits.length === 13 && normalizedDigits[4] === "9") {
    candidateChatIds.push(`${normalizedDigits.slice(0, 4)}${normalizedDigits.slice(5)}@c.us`);
  } else if (normalizedDigits.startsWith("55") && normalizedDigits.length === 12) {
    candidateChatIds.push(`${normalizedDigits.slice(0, 4)}9${normalizedDigits.slice(4)}@c.us`);
  }
  const config = getWahaRuntimeConfig();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...buildCfAccessHeaders(config),
  };
  if (config.apiKey) headers["X-Api-Key"] = config.apiKey;

  let sentCount = 0;
  let lastError: string | null = null;
  for (let i = 0; i < bubbles.length; i++) {
    if (i > 0) await new Promise((r) => setTimeout(r, 700));
    let bubbleOk = false;
    for (const chatId of candidateChatIds) {
      try {
        const res = await fetch(`${config.baseUrl}/api/sendText`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            session: resolvedSessionName,
            chatId,
            text: bubbles[i],
          }),
          signal: AbortSignal.timeout(10_000),
        });
        if (res.ok) {
          bubbleOk = true;
          sentCount += 1;
          break;
        }
        lastError = `HTTP ${res.status}`;
      } catch (err) {
        lastError = err instanceof Error ? err.message : "Erro de rede";
      }
    }
    if (!bubbleOk && sentCount === 0 && i === 0) break;
  }

  if (sentCount === 0) {
    return NextResponse.json(
      { error: `Falha ao enviar via WAHA (${lastError || "verifique a sessão"}).` },
      { status: 502 }
    );
  }

  return NextResponse.json({
    ok: true,
    sentCount,
    totalBubbles: bubbles.length,
    usedConfiguredSequence: configuredBubbles.length > 0,
    sessionName: resolvedSessionName,
    preview: bubbles,
  });
}
