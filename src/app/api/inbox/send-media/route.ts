import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { assertPinnedWahaUrl, buildCfAccessHeaders, getWahaRuntimeConfig } from "@/lib/whatsapp/waha-config";
import { resolveWahaOutboundChatId } from "@/lib/whatsapp/types";
import { verifyCsrfOrigin } from "@/lib/security/session";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";

const MAX_MEDIA_BYTES = 16 * 1024 * 1024; // 16 MB
const WAHA_SEND_TIMEOUT_MS = 15_000;

function isValidUuid(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

function classifyMedia(mime: string, fileName: string): {
  tipo: "imagem" | "audio" | "pdf";
  ext: string;
  normalizedMime: string;
} | null {
  const cleanMime = (mime || "").split(";")[0].trim().toLowerCase();
  const extMatch = (fileName || "").match(/\.([a-z0-9]+)$/i);
  const rawExt = extMatch ? extMatch[1].toLowerCase() : "";

  if (cleanMime.startsWith("image/")) {
    const ext =
      rawExt ||
      (cleanMime === "image/png"
        ? "png"
        : cleanMime === "image/webp"
          ? "webp"
          : cleanMime === "image/gif"
            ? "gif"
            : "jpg");
    return { tipo: "imagem", ext, normalizedMime: cleanMime };
  }

  if (cleanMime.startsWith("audio/")) {
    const ext =
      rawExt ||
      (cleanMime.includes("ogg")
        ? "ogg"
        : cleanMime.includes("mpeg")
          ? "mp3"
          : cleanMime.includes("mp4")
            ? "m4a"
            : cleanMime.includes("wav")
              ? "wav"
              : cleanMime.includes("webm")
                ? "webm"
                : "ogg");
    return { tipo: "audio", ext, normalizedMime: cleanMime };
  }

  const DOC_MIMES: Record<string, string> = {
    pdf: "application/pdf",
    doc: "application/msword",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    xls: "application/vnd.ms-excel",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    csv: "text/csv",
    txt: "text/plain",
    zip: "application/zip",
  };

  if (cleanMime === "application/pdf" || rawExt in DOC_MIMES || Object.values(DOC_MIMES).includes(cleanMime)) {
    const ext = rawExt && DOC_MIMES[rawExt] ? rawExt : "pdf";
    return {
      tipo: "pdf",
      ext,
      normalizedMime: DOC_MIMES[ext] || cleanMime || "application/pdf",
    };
  }

  return null;
}

async function postToWaha(
  endpointPath: string,
  body: Record<string, unknown>,
  baseUrl: string,
  apiKey: string | null,
  cfHeaders: Record<string, string>
): Promise<Response> {
  const pinnedUrl = assertPinnedWahaUrl(`${baseUrl}${endpointPath}`, baseUrl);
  const headers = new Headers({ "Content-Type": "application/json" });
  if (apiKey) headers.set("X-Api-Key", apiKey);
  for (const [k, v] of Object.entries(cfHeaders)) headers.set(k, v);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), WAHA_SEND_TIMEOUT_MS);
  try {
    const res = await fetch(pinnedUrl.toString(), {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      cache: "no-store",
      redirect: "manual",
      signal: controller.signal,
    });
    if (res.status >= 300 && res.status < 400) {
      throw new Error("WAHA unexpected redirect");
    }
    return res;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * POST /api/inbox/send-media
 * Uploads an image, audio recording, or PDF to private Supabase Storage (`inbox-media`),
 * sends it through the tenant's connected WAHA session, and inserts the message in `public.messages`.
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

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Serviço de banco indisponível." }, { status: 503 });
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "Envio multipart inválido." }, { status: 400 });
  }

  const tenantId = String(formData.get("tenant_id") || "").trim();
  const contactId = String(formData.get("contact_id") || "").trim();
  const caption = String(formData.get("caption") || "").trim().slice(0, 2000);
  const file = formData.get("file");

  if (!isValidUuid(tenantId) || !isValidUuid(contactId) || !(file instanceof File)) {
    return NextResponse.json(
      { error: "Parâmetros obrigatórios ausentes (tenant_id, contact_id, file)." },
      { status: 400 }
    );
  }

  if (file.size <= 0 || file.size > MAX_MEDIA_BYTES) {
    return NextResponse.json(
      { error: "O arquivo deve ter entre 1 byte e 16 MB." },
      { status: 400 }
    );
  }

  const classified = classifyMedia(file.type, file.name);
  if (!classified) {
    return NextResponse.json(
      { error: "Formato não suportado. Envie imagem (JPG/PNG/WEBP/GIF), áudio ou documento (PDF/DOC/XLS/CSV/TXT/ZIP)." },
      { status: 400 }
    );
  }

  const [{ data: member }, { data: profile }] = await Promise.all([
    admin
      .from("tenant_members")
      .select("role")
      .eq("tenant_id", tenantId)
      .eq("user_id", user.id)
      .maybeSingle(),
    admin.from("profiles").select("is_super_admin").eq("id", user.id).maybeSingle(),
  ]);

  if (!member && !profile?.is_super_admin) {
    return NextResponse.json({ error: "Sem permissão neste workspace." }, { status: 403 });
  }

  const rl = await checkRateLimit("api", `inbox-media:${tenantId}:${user.id}`, {
    limit: 30,
    windowSeconds: 60,
  });
  if (!rl.allowed) return buildRateLimitResponse(rl);

  const { data: accessLevel } = await admin.rpc("tenant_access", { t: tenantId });
  if (accessLevel === "bloqueado" && !profile?.is_super_admin) {
    return NextResponse.json(
      {
        error: "Período de teste expirado ou assinatura inativa. Regularize seu plano em Billing.",
        code: "subscription_blocked",
      },
      { status: 403 }
    );
  }

  if (accessLevel === "trial" && !profile?.is_super_admin) {
    const { count: outboundCount } = await admin
      .from("messages")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", tenantId)
      .eq("direcao", "out");
    if ((outboundCount ?? 0) >= 50) {
      return NextResponse.json(
        {
          error: "Limite de 50 mensagens do período de teste atingido. Assine um plano em Configurações > Billing.",
          code: "trial_quota_exceeded",
        },
        { status: 402 }
      );
    }
  }

  const [{ data: contact }, { data: primarySession }] = await Promise.all([
    admin
      .from("contacts")
      .select("id, chat_id, telefone")
      .eq("id", contactId)
      .eq("tenant_id", tenantId)
      .maybeSingle(),
    admin
      .from("whatsapp_sessions")
      .select("id, waha_session_name, session_name, status, connection_status")
      .eq("tenant_id", tenantId)
      .or("connection_status.eq.connected,status.eq.WORKING,status.eq.connected")
      .order("connected_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  // Fallback: probe the tenant's most recent WAHA session live in case DB status is stale
  let session = primarySession;
  let lastLiveWahaStatus: string | null = null;
  if (!session) {
    const { data: recentSessions } = await admin
      .from("whatsapp_sessions")
      .select("id, waha_session_name, session_name, status, connection_status")
      .eq("tenant_id", tenantId)
      .order("atualizado_em", { ascending: false })
      .limit(3);

    const candidateList = recentSessions || [];
    try {
      const probeCfg = getWahaRuntimeConfig();
      const probeHeaders: Record<string, string> = { ...buildCfAccessHeaders(probeCfg) };
      if (probeCfg.apiKey) probeHeaders["X-Api-Key"] = probeCfg.apiKey;
      for (const cand of candidateList) {
        const sName = cand.waha_session_name || cand.session_name;
        if (!sName) continue;
        try {
          const checkUrl = assertPinnedWahaUrl(
            `${probeCfg.baseUrl}/api/sessions/${encodeURIComponent(sName)}`,
            probeCfg.baseUrl
          );
          const checkRes = await fetch(checkUrl.toString(), {
            headers: probeHeaders,
            cache: "no-store",
            signal: AbortSignal.timeout(5000),
          });
          if (checkRes.ok) {
            const sj = (await checkRes.json().catch(() => null)) as { status?: string } | null;
            const liveSt = String(sj?.status || "").toUpperCase();
            lastLiveWahaStatus = liveSt || null;
            if (liveSt === "WORKING" || liveSt === "CONNECTED") {
              session = cand;
              // Auto-heal stale DB status
              void admin
                .from("whatsapp_sessions")
                .update({
                  status: "WORKING",
                  connection_status: "connected",
                  connected_at: new Date().toISOString(),
                })
                .eq("id", cand.id);
              break;
            }
          }
        } catch {
          // continue checking next candidate
        }
      }
    } catch {
      // fallback to DB connecting check below
    }

    if (!session) {
      const connecting = candidateList.find(
        (c) => c.connection_status === "connecting" || c.status === "STARTING"
      );
      if (connecting) session = connecting;
    }
  }

  if (!contact) {
    return NextResponse.json({ error: "Contato não encontrado." }, { status: 404 });
  }
  if (!session) {
    return NextResponse.json(
      {
        error: lastLiveWahaStatus
          ? `Sua sessão do WhatsApp está em estado "${lastLiveWahaStatus}". Reconecte em Integrações → WhatsApp para enviar arquivos.`
          : "Nenhuma sessão de WhatsApp conectada neste workspace. Conecte em Integrações → WhatsApp.",
      },
      { status: 409 }
    );
  }

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const objectPath = `${tenantId}/${crypto.randomUUID()}.${classified.ext}`;
  const storageUri = `storage://inbox-media/${objectPath}`;
  const safeFileName = (file.name || `media.${classified.ext}`).replace(/[^a-zA-Z0-9._-]/g, "_");

  const { error: uploadErr } = await admin.storage
    .from("inbox-media")
    .upload(objectPath, buffer, {
      contentType: classified.normalizedMime,
      upsert: false,
    });

  if (uploadErr) {
    return NextResponse.json({ error: "Falha ao salvar mídia no storage." }, { status: 500 });
  }

  let wahaConfig;
  try {
    wahaConfig = getWahaRuntimeConfig();
  } catch {
    return NextResponse.json({ error: "Servidor WAHA não configurado." }, { status: 503 });
  }

  const wahaSessionName = session.waha_session_name || session.session_name;
  const targetChatId = resolveWahaOutboundChatId(contact.chat_id, contact.telefone);
  const cfHeaders = buildCfAccessHeaders(wahaConfig);
  const base64Data = buffer.toString("base64");
  const fileObj = {
    mimetype: classified.normalizedMime,
    filename: safeFileName,
    data: base64Data,
  };

  let sendRes: Response;
  try {
    if (classified.tipo === "imagem") {
      sendRes = await postToWaha(
        "/api/sendImage",
        {
          session: wahaSessionName,
          chatId: targetChatId,
          file: fileObj,
          ...(caption ? { caption } : {}),
        },
        wahaConfig.baseUrl,
        wahaConfig.apiKey,
        cfHeaders
      );
    } else if (classified.tipo === "audio") {
      sendRes = await postToWaha(
        "/api/sendVoice",
        {
          session: wahaSessionName,
          chatId: targetChatId,
          file: fileObj,
          convert: true,
        },
        wahaConfig.baseUrl,
        wahaConfig.apiKey,
        cfHeaders
      );
      if (
        sendRes.status === 400 ||
        sendRes.status === 404 ||
        sendRes.status === 422 ||
        sendRes.status === 500
      ) {
        sendRes = await postToWaha(
          "/api/sendFile",
          {
            session: wahaSessionName,
            chatId: targetChatId,
            file: fileObj,
            ...(caption ? { caption } : {}),
          },
          wahaConfig.baseUrl,
          wahaConfig.apiKey,
          cfHeaders
        );
      }
    } else {
      sendRes = await postToWaha(
        "/api/sendFile",
        {
          session: wahaSessionName,
          chatId: targetChatId,
          file: fileObj,
          ...(caption ? { caption } : {}),
        },
        wahaConfig.baseUrl,
        wahaConfig.apiKey,
        cfHeaders
      );
    }
  } catch {
    return NextResponse.json(
      { error: "Falha ao conectar ao servidor WAHA para enviar a mídia." },
      { status: 502 }
    );
  }

  if (!sendRes.ok) {
    return NextResponse.json(
      { error: "Não foi possível enviar a mídia pelo WhatsApp. Verifique se a sessão está conectada." },
      { status: 502 }
    );
  }

  const nowIso = new Date().toISOString();
  const contentText =
    caption || (classified.tipo === "imagem" ? "[imagem]" : classified.tipo === "audio" ? "[audio]" : "[pdf]");

  const { data: msg, error: insertErr } = await admin
    .from("messages")
    .insert({
      tenant_id: tenantId,
      contact_id: contactId,
      direcao: "out",
      remetente: "humano",
      tipo: classified.tipo,
      conteudo: contentText,
      media_url: storageUri,
      media_mimetype: classified.normalizedMime,
      enviada_em: nowIso,
    })
    .select()
    .single();

  if (insertErr) {
    return NextResponse.json({ error: "Mídia enviada, mas falhou ao registrar no chat." }, { status: 500 });
  }

  await admin
    .from("contacts")
    .update({ ia_pausada: true })
    .eq("id", contactId)
    .eq("tenant_id", tenantId);

  return NextResponse.json({ message: msg }, { status: 201 });
}
