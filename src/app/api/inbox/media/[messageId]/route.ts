import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { assertPinnedWahaUrl, buildCfAccessHeaders, getWahaRuntimeConfig } from "@/lib/whatsapp/waha-config";

const MEDIA_FETCH_TIMEOUT_MS = 15_000;
const MAX_MEDIA_BYTES = 25 * 1024 * 1024; // 25 MB

const SAFE_INLINE_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
  "audio/ogg",
  "audio/mpeg",
  "audio/mp4",
  "audio/aac",
  "audio/wav",
  "audio/webm",
  "video/mp4",
  "video/webm",
  "application/pdf",
]);

function buildMediaResponseHeaders(
  mime: string,
  byteLength: number,
  messageId: string
): HeadersInit {
  const normalizedMime = mime.split(";")[0].trim().toLowerCase();
  const isSafeInline = SAFE_INLINE_MIMES.has(normalizedMime);
  const headers: Record<string, string> = {
    "Content-Type": isSafeInline ? normalizedMime : "application/octet-stream",
    "Content-Length": String(byteLength),
    "Cache-Control": "private, max-age=3600",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Accept-Ranges": "bytes",
  };
  if (!isSafeInline) {
    headers["Content-Disposition"] = `attachment; filename="media-${messageId}"`;
  }
  return headers;
}

const EXT_TO_MIME: Record<string, string> = {
  oga: "audio/ogg",
  ogg: "audio/ogg",
  opus: "audio/ogg",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  aac: "audio/aac",
  wav: "audio/wav",
  webm: "audio/webm",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  pdf: "application/pdf",
};

function resolveMimeType(
  explicitMime: string | null | undefined,
  mediaUrl: string,
  tipo: string,
  upstreamContentType?: string | null
): string {
  const cleanExplicit = (explicitMime || "").split(";")[0].trim().toLowerCase();
  if (cleanExplicit && cleanExplicit !== "application/octet-stream") {
    return cleanExplicit;
  }
  const cleanUpstream = (upstreamContentType || "").split(";")[0].trim().toLowerCase();
  if (cleanUpstream && cleanUpstream !== "application/octet-stream") {
    return cleanUpstream;
  }
  const pathPart = mediaUrl.split("?")[0].split("#")[0];
  const extMatch = pathPart.match(/\.([a-z0-9]+)$/i);
  if (extMatch) {
    const mapped = EXT_TO_MIME[extMatch[1].toLowerCase()];
    if (mapped) return mapped;
  }
  if (tipo === "imagem") return "image/jpeg";
  if (tipo === "audio") return "audio/ogg";
  if (tipo === "pdf") return "application/pdf";
  return "application/octet-stream";
}

function isValidUuid(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

/**
 * GET /api/inbox/media/[messageId]
 * Authenticated multi-tenant proxy for viewing inbound/outbound images, audio, and PDFs
 * stored either in Supabase Storage (`storage://inbox-media/...`) or on the pinned WAHA server.
 */
export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ messageId: string }> }
) {
  const { messageId } = await context.params;
  if (!messageId || !isValidUuid(messageId)) {
    return NextResponse.json({ error: "Identificador de mídia inválido." }, { status: 400 });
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

  const { data: msg, error: msgErr } = await admin
    .from("messages")
    .select("id, tenant_id, tipo, media_url, media_mimetype")
    .eq("id", messageId)
    .maybeSingle();

  if (msgErr || !msg || !msg.media_url) {
    return NextResponse.json({ error: "Mídia não encontrada." }, { status: 404 });
  }

  const [{ data: member }, { data: profile }] = await Promise.all([
    admin
      .from("tenant_members")
      .select("role, ativo")
      .eq("tenant_id", msg.tenant_id)
      .eq("user_id", user.id)
      .maybeSingle(),
    admin.from("profiles").select("is_super_admin").eq("id", user.id).maybeSingle(),
  ]);

  if (!profile?.is_super_admin && (!member || member.ativo === false)) {
    return NextResponse.json({ error: "Sem permissão para acessar esta mídia." }, { status: 403 });
  }

  // Case 1: Stored in private Supabase Storage bucket `inbox-media`
  if (msg.media_url.startsWith("storage://inbox-media/")) {
    const objectPath = msg.media_url.slice("storage://inbox-media/".length);
    if (!objectPath.startsWith(`${msg.tenant_id}/`) || objectPath.includes("..")) {
      return NextResponse.json({ error: "Caminho de mídia inválido." }, { status: 403 });
    }

    const { data: blob, error: dlErr } = await admin.storage
      .from("inbox-media")
      .download(objectPath);

    if (dlErr || !blob) {
      return NextResponse.json({ error: "Arquivo não encontrado no storage." }, { status: 404 });
    }

    const buffer = await blob.arrayBuffer();
    const mime = resolveMimeType(msg.media_mimetype, objectPath, msg.tipo, blob.type);
    return new Response(buffer, {
      status: 200,
      headers: buildMediaResponseHeaders(mime, buffer.byteLength, msg.id),
    });
  }

  // Case 2: Pinned WAHA file URL fetched strictly server-side
  let config;
  try {
    config = getWahaRuntimeConfig();
  } catch {
    return NextResponse.json({ error: "Servidor WAHA mal configurado." }, { status: 503 });
  }

  let pinnedUrl: URL;
  try {
    pinnedUrl = assertPinnedWahaUrl(msg.media_url, config.baseUrl);
  } catch {
    return NextResponse.json({ error: "Origem de mídia não autorizada." }, { status: 403 });
  }

  const headers = new Headers();
  if (config.apiKey) headers.set("X-Api-Key", config.apiKey);
  for (const [k, v] of Object.entries(buildCfAccessHeaders(config))) {
    headers.set(k, v);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), MEDIA_FETCH_TIMEOUT_MS);

  try {
    const upstream = await fetch(pinnedUrl.toString(), {
      method: "GET",
      headers,
      cache: "no-store",
      redirect: "manual",
      signal: controller.signal,
    });

    if (upstream.status >= 300 && upstream.status < 400) {
      return NextResponse.json({ error: "Redirecionamento inesperado da mídia." }, { status: 502 });
    }

    if (!upstream.ok) {
      if (upstream.status === 404) {
        // Persist expired marker so Inbox stops repeating 404 requests on old WAHA files
        await admin
          .from("messages")
          .update({ media_mimetype: "application/x-flowik-expired" })
          .eq("id", msg.id)
          .eq("tenant_id", msg.tenant_id);
      }
      return NextResponse.json(
        { error: "Não foi possível obter a mídia no WhatsApp." },
        { status: upstream.status === 404 ? 404 : 502 }
      );
    }

    const contentLength = Number(upstream.headers.get("content-length") || "0");
    if (Number.isFinite(contentLength) && contentLength > MAX_MEDIA_BYTES) {
      return NextResponse.json(
        { error: "Arquivo de mídia excede o limite permitido." },
        { status: 413 }
      );
    }

    const buffer = await upstream.arrayBuffer();
    if (buffer.byteLength > MAX_MEDIA_BYTES) {
      return NextResponse.json(
        { error: "Arquivo de mídia excede o limite permitido." },
        { status: 413 }
      );
    }

    const mime = resolveMimeType(
      msg.media_mimetype,
      pinnedUrl.pathname,
      msg.tipo,
      upstream.headers.get("content-type")
    );

    // Best-effort archive into private Supabase Storage so WAHA restarts don't lose media later
    try {
      const extFromPath = pinnedUrl.pathname.match(/\.([a-z0-9]{2,5})$/i)?.[1]?.toLowerCase();
      const ext = extFromPath || (msg.tipo === "audio" ? "oga" : msg.tipo === "imagem" ? "jpg" : "bin");
      const storagePath = `${msg.tenant_id}/${msg.id}.${ext}`;
      const { error: upErr } = await admin.storage
        .from("inbox-media")
        .upload(storagePath, buffer, { contentType: mime, upsert: true });
      if (!upErr) {
        await admin
          .from("messages")
          .update({ media_url: `storage://inbox-media/${storagePath}`, media_mimetype: mime })
          .eq("id", msg.id)
          .eq("tenant_id", msg.tenant_id);
      }
    } catch {
      // Non-fatal: still return the fetched media buffer
    }

    return new Response(buffer, {
      status: 200,
      headers: buildMediaResponseHeaders(mime, buffer.byteLength, msg.id),
    });
  } catch {
    return NextResponse.json({ error: "Falha ao carregar mídia." }, { status: 502 });
  } finally {
    clearTimeout(timer);
  }
}
