import type { SupabaseClient } from "@supabase/supabase-js";
import { extractEmailFromText } from "@/lib/email/provider";
import { triggerWelcomeEmailForLead } from "@/lib/email/ai-email-agent";
import { assertPinnedWahaUrl, buildCfAccessHeaders, getWahaRuntimeConfig } from "@/lib/whatsapp/waha-config";

const EXT_FROM_MIME: Record<string, string> = {
  "audio/ogg": "oga",
  "audio/opus": "opus",
  "audio/mpeg": "mp3",
  "audio/mp4": "m4a",
  "audio/aac": "aac",
  "audio/wav": "wav",
  "audio/webm": "webm",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "application/pdf": "pdf",
};

/**
 * Downloads inbound WAHA media immediately and persists it inside the private
 * `inbox-media` Supabase Storage bucket so files remain viewable in the Inbox
 * even after WhatsApp / WAHA deletes temporary media from the VPS.
 */
async function archiveInboundWahaMedia(params: {
  admin: SupabaseClient;
  tenantId: string;
  externalId: string;
  mediaUrl: string;
  tipo: NormalizedInboundType;
}): Promise<void> {
  if (!params.mediaUrl || params.mediaUrl.startsWith("storage://")) return;
  let config;
  let pinnedUrl: URL;
  try {
    config = getWahaRuntimeConfig();
    pinnedUrl = assertPinnedWahaUrl(params.mediaUrl, config.baseUrl);
  } catch {
    return;
  }

  const { data: msgRow } = await params.admin
    .from("messages")
    .select("id, media_url, media_mimetype")
    .eq("tenant_id", params.tenantId)
    .eq("external_id", params.externalId)
    .limit(1)
    .maybeSingle();

  if (!msgRow?.id || (msgRow.media_url && msgRow.media_url.startsWith("storage://"))) {
    return;
  }

  const headers = new Headers();
  if (config.apiKey) headers.set("X-Api-Key", config.apiKey);
  for (const [k, v] of Object.entries(buildCfAccessHeaders(config))) {
    headers.set(k, v);
  }

  try {
    const res = await fetch(pinnedUrl.toString(), {
      method: "GET",
      headers,
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) return;
    const buffer = await res.arrayBuffer();
    if (!buffer.byteLength || buffer.byteLength > 20 * 1024 * 1024) return;

    const rawMime = (res.headers.get("content-type") || msgRow.media_mimetype || "")
      .split(";")[0]
      .trim()
      .toLowerCase();
    const mime =
      rawMime && rawMime !== "application/octet-stream"
        ? rawMime
        : params.tipo === "audio"
          ? "audio/ogg"
          : params.tipo === "imagem"
            ? "image/jpeg"
            : params.tipo === "pdf"
              ? "application/pdf"
              : "application/octet-stream";

    const pathExt = pinnedUrl.pathname.match(/\.([a-z0-9]{2,5})$/i)?.[1]?.toLowerCase();
    const ext = pathExt || EXT_FROM_MIME[mime] || "bin";
    const storagePath = `${params.tenantId}/${msgRow.id}.${ext}`;

    const { error: upErr } = await params.admin.storage
      .from("inbox-media")
      .upload(storagePath, buffer, { contentType: mime, upsert: true });

    if (!upErr) {
      await params.admin
        .from("messages")
        .update({
          media_url: `storage://inbox-media/${storagePath}`,
          media_mimetype: mime,
        })
        .eq("id", msgRow.id)
        .eq("tenant_id", params.tenantId);
    }
  } catch {
    // Non-fatal: /api/inbox/media/[messageId] also retries archiving on first open
  }
}

export type NormalizedInboundType = "texto" | "audio" | "imagem" | "pdf" | "outro";

export interface ExtractedWahaInboundMessage {
  chatId: string;
  telefone: string;
  nome: string | null;
  tipo: NormalizedInboundType;
  conteudo: string;
  mediaUrl: string | null;
  externalId: string;
  enviadaEm: string;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function str(value: unknown, max = 4000): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function inferMessageType(msg: Record<string, unknown>, data: Record<string, unknown> | null): NormalizedInboundType {
  const media = asRecord(msg.media);
  const mimetype = str(media?.mimetype || msg.mimetype || data?.mimetype, 120).toLowerCase();
  const rawType = str(msg.type || data?.type, 40).toLowerCase();

  if (mimetype.startsWith("image/") || rawType === "image" || rawType === "imagem") {
    return "imagem";
  }
  if (
    mimetype.startsWith("audio/") ||
    mimetype.includes("ogg") ||
    rawType === "audio" ||
    rawType === "ptt" ||
    rawType === "voice"
  ) {
    return "audio";
  }
  if (mimetype === "application/pdf" || rawType === "pdf" || rawType === "document" || rawType === "documento") {
    return "pdf";
  }
  if (msg.hasMedia === true && !str(msg.body, 4000)) {
    return "outro";
  }
  return "texto";
}

function extractPhoneDigits(senderAlt: string, chatId: string): string {
  const pick =
    senderAlt && !senderAlt.endsWith("@lid") && !senderAlt.endsWith("@g.us")
      ? senderAlt
      : !chatId.endsWith("@lid") && !chatId.endsWith("@g.us")
        ? chatId
        : "";
  return pick ? pick.split("@")[0].split(":")[0].replace(/\D/g, "") : "";
}

export function extractWahaInboundMessage(
  eventData: Record<string, unknown>
): ExtractedWahaInboundMessage | null {
  const msg = asRecord(eventData.payload);
  if (!msg) return null;
  if (msg.fromMe === true) return null;

  const chatId = str(msg.from, 160);
  if (!chatId || chatId.endsWith("@g.us") || chatId === "status@broadcast" || chatId.includes("@newsletter")) {
    return null;
  }

  const data = asRecord(msg._data);
  const info = asRecord(data?.Info);
  const key = asRecord(data?.key);
  const media = asRecord(msg.media);

  const senderAlt = str(
    info?.SenderAlt || key?.remoteJidAlt || data?.participant || msg.participant,
    160
  );
  const telefone = extractPhoneDigits(senderAlt, chatId);
  const nome =
    str(data?.notifyName || info?.PushName || msg.pushName || msg.notifyName, 160) || null;
  const tipo = inferMessageType(msg, data);
  const mediaUrl = str(media?.url, 1000) || null;
  const bodyText = str(msg.body || data?.caption, 8000);
  const conteudo = bodyText || `[${tipo}]`;
  const externalId = str(msg.id || eventData.id, 200);
  if (!externalId) return null;

  const rawTs = Number(msg.timestamp ?? eventData.timestamp ?? 0);
  const enviadaEm =
    Number.isFinite(rawTs) && rawTs > 0
      ? new Date(rawTs > 1e12 ? rawTs : rawTs * 1000).toISOString()
      : new Date().toISOString();

  return {
    chatId,
    telefone,
    nome,
    tipo,
    conteudo,
    mediaUrl,
    externalId,
    enviadaEm,
  };
}

export async function ingestWahaInboundMessage(opts: {
  admin: SupabaseClient;
  sessionName: string;
  tenantId: string | null;
  eventData: Record<string, unknown>;
}): Promise<{ ingested: boolean; contactId: string | null; duplicate: boolean }> {
  const extracted = extractWahaInboundMessage(opts.eventData);
  if (!extracted) {
    return { ingested: false, contactId: null, duplicate: false };
  }

  const { data: ingRaw, error } = await opts.admin.rpc("ingest_message", {
    p_session_name: opts.sessionName,
    p_chat_id: extracted.chatId,
    p_telefone: extracted.telefone,
    p_nome: extracted.nome,
    p_direcao: "in",
    p_remetente: "lead",
    p_tipo: extracted.tipo,
    p_conteudo: extracted.conteudo,
    p_external_id: extracted.externalId,
    p_enviada_em: extracted.enviadaEm,
    p_media_url: extracted.mediaUrl,
  });

  if (error) {
    return { ingested: false, contactId: null, duplicate: false };
  }

  const ing = (ingRaw || {}) as { contact_id?: string; duplicada?: boolean };
  const contactId = ing.contact_id ? String(ing.contact_id) : null;

  if (contactId && opts.tenantId && !ing.duplicada) {
    if (extracted.mediaUrl && extracted.tipo !== "texto") {
      await archiveInboundWahaMedia({
        admin: opts.admin,
        tenantId: opts.tenantId,
        externalId: extracted.externalId,
        mediaUrl: extracted.mediaUrl,
        tipo: extracted.tipo,
      });
    }
    try {
      // Auto-heal session status if it was stuck in STARTING/connecting while actively receiving messages
      await opts.admin
        .from("whatsapp_sessions")
        .update({
          status: "WORKING",
          connection_status: "connected",
          connected_at: new Date().toISOString(),
        })
        .eq("tenant_id", opts.tenantId)
        .or(`session_name.eq.${opts.sessionName},waha_session_name.eq.${opts.sessionName}`)
        .or("connection_status.eq.connecting,status.eq.STARTING");
    } catch {
      // Non-blocking
    }
    try {
      const { data: c } = await opts.admin
        .from("contacts")
        .select("assigned_user_id")
        .eq("id", contactId)
        .eq("tenant_id", opts.tenantId)
        .maybeSingle();
      if (c && !c.assigned_user_id) {
        // Route new leads first by the WhatsApp session's assigned member or team
        const { data: wsSess } = await opts.admin
          .from("whatsapp_sessions")
          .select("assigned_user_id, assigned_team_id")
          .eq("tenant_id", opts.tenantId)
          .or(`session_name.eq.${opts.sessionName},waha_session_name.eq.${opts.sessionName}`)
          .limit(1)
          .maybeSingle();

        let assignedDirectly = false;
        if (wsSess?.assigned_user_id) {
          const { data: targetMember } = await opts.admin
            .from("tenant_members")
            .select("user_id, ativo")
            .eq("tenant_id", opts.tenantId)
            .eq("user_id", wsSess.assigned_user_id)
            .maybeSingle();
          if (targetMember && targetMember.ativo !== false) {
            await opts.admin
              .from("contacts")
              .update({
                assigned_user_id: wsSess.assigned_user_id,
                assigned_team_id: wsSess.assigned_team_id ?? null,
              })
              .eq("id", contactId)
              .eq("tenant_id", opts.tenantId)
              .is("assigned_user_id", null);
            assignedDirectly = true;
          }
        }

        if (!assignedDirectly) {
          await opts.admin.rpc("assign_lead_round_robin", {
            p_tenant: opts.tenantId,
            p_contact_id: contactId,
            ...(wsSess?.assigned_team_id ? { p_team_id: wsSess.assigned_team_id } : {}),
          });
        }
      }
      // Auto-extract e-mail shared in WhatsApp message and save to contact + optional welcome flow
      const foundEmail = extractEmailFromText(extracted.conteudo);
      if (foundEmail) {
        await opts.admin
          .from("contacts")
          .update({ email: foundEmail })
          .eq("id", contactId)
          .eq("tenant_id", opts.tenantId)
          .is("email", null);
        void triggerWelcomeEmailForLead(opts.admin, opts.tenantId, {
          source: "whatsapp",
          email: foundEmail,
          nome: extracted.nome,
          contactId,
        }).catch(() => undefined);
      }
    } catch {
      // Non-blocking best-effort lead distribution
    }
  }

  return {
    ingested: true,
    contactId,
    duplicate: Boolean(ing.duplicada),
  };
}
