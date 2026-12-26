import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authorizeWorkspaceRequest } from "@/lib/security/authorize";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { decryptChannelSecrets } from "@/lib/integrations/channels";

const sendSocialSchema = z.object({
  tenant_id: z.string().uuid(),
  contact_id: z.string().uuid(),
  text: z.string().trim().min(1).max(2000),
});

/**
 * POST /api/inbox/send-social
 * Sends a human agent reply from the unified Inbox to Instagram Direct or Facebook Messenger
 * and records the message in public.messages tagged with the exact channel name.
 */
export async function POST(req: NextRequest) {
  const auth = await authorizeWorkspaceRequest(req, "api:integrations:read");
  if (!auth.ok) return auth.response;

  const rl = await checkRateLimit("api", `inbox-social:${auth.ctx.userId}`);
  if (!rl.allowed) return buildRateLimitResponse(rl);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = sendSocialSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Parâmetros inválidos." }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  // Strictly verify tenant belongs to authenticated organization
  const { data: tenantRow } = await admin
    .from("tenants")
    .select("id, organization_id")
    .eq("id", parsed.data.tenant_id)
    .eq("organization_id", auth.ctx.organizationId)
    .maybeSingle();

  if (!tenantRow?.id) {
    return NextResponse.json({ error: "Tenant não autorizado." }, { status: 403 });
  }

  const { data: contact } = await admin
    .from("contacts")
    .select("id, tenant_id, chat_id, canal, nome")
    .eq("id", parsed.data.contact_id)
    .eq("tenant_id", tenantRow.id)
    .maybeSingle();

  if (!contact?.id) {
    return NextResponse.json({ error: "Contato não encontrado." }, { status: 404 });
  }

  const canal = String(contact.canal || "").toLowerCase();
  if (canal !== "instagram" && canal !== "facebook") {
    return NextResponse.json(
      { error: "Este contato não pertence ao canal Instagram ou Facebook." },
      { status: 400 }
    );
  }

  const rawChatId = String(contact.chat_id || "");
  const recipientId = rawChatId.replace(/^(ig|fb):/i, "").trim();
  if (!recipientId) {
    return NextResponse.json(
      { error: "ID do destinatário ausente neste contato." },
      { status: 400 }
    );
  }

  const channelKey = canal === "instagram" ? "instagram_direct" : "facebook_messenger";
  const { data: integration } = await admin
    .from("channel_integrations")
    .select("organization_id, public_config, secrets_encrypted, status")
    .eq("organization_id", auth.ctx.organizationId)
    .eq("channel", channelKey)
    .eq("status", "connected")
    .maybeSingle();

  if (!integration?.secrets_encrypted) {
    return NextResponse.json(
      {
        error:
          canal === "instagram"
            ? "Instagram não está conectado neste workspace."
            : "Facebook Messenger não está conectado neste workspace.",
      },
      { status: 400 }
    );
  }

  let secrets: Record<string, string> = {};
  try {
    secrets = decryptChannelSecrets(
      auth.ctx.organizationId,
      channelKey,
      integration.secrets_encrypted
    );
  } catch {
    return NextResponse.json(
      { error: "Não foi possível ler o token da integração Meta." },
      { status: 500 }
    );
  }

  const token =
    canal === "instagram"
      ? (secrets.accessToken || "").trim()
      : (secrets.pageAccessToken || secrets.accessToken || "").trim();
  if (!token) {
    return NextResponse.json({ error: "Token Meta ausente." }, { status: 400 });
  }

  const pub = (integration.public_config as Record<string, unknown>) || {};
  const accountId = String(
    canal === "instagram" ? pub.igAccountId || "me" : pub.pageId || "me"
  ).trim();
  const graphHost =
    canal === "instagram" && pub.apiHost === "graph.instagram.com"
      ? "https://graph.instagram.com"
      : "https://graph.facebook.com";

  if (process.env.NODE_ENV !== "test") {
    const res = await fetch(
      `${graphHost}/v21.0/${encodeURIComponent(accountId)}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          recipient: { id: recipientId },
          message: { text: parsed.data.text },
        }),
        signal: AbortSignal.timeout(10000),
      }
    );

    if (!res.ok) {
      const errJson = (await res.json().catch(() => ({}))) as {
        error?: { message?: string };
      };
      return NextResponse.json(
        {
          error:
            errJson.error?.message ||
            `Falha ao enviar mensagem pelo ${canal === "instagram" ? "Instagram" : "Facebook"} (HTTP ${res.status}).`,
        },
        { status: 502 }
      );
    }
  }

  const nowIso = new Date().toISOString();
  const { data: savedMsg, error: msgErr } = await admin
    .from("messages")
    .insert({
      tenant_id: tenantRow.id,
      contact_id: contact.id,
      direcao: "out",
      remetente: "humano",
      tipo: "texto",
      conteudo: parsed.data.text,
      canal,
      origem_evento: "humano_inbox",
      enviada_em: nowIso,
    })
    .select("*")
    .single();

  if (msgErr || !savedMsg) {
    return NextResponse.json({ error: "Mensagem enviada, mas falhou ao salvar no Inbox." }, { status: 500 });
  }

  await admin
    .from("contacts")
    .update({
      ultima_msg_em: nowIso,
      ultima_msg_preview: parsed.data.text.slice(0, 120),
      ia_pausada: true,
    })
    .eq("id", contact.id)
    .eq("tenant_id", tenantRow.id);

  return NextResponse.json({ ok: true, message: savedMsg });
}
