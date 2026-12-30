import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  assertPinnedWahaUrl,
  buildCfAccessHeaders,
  getWahaRuntimeConfig,
} from "@/lib/whatsapp/waha-config";
import { isSafeExternalMediaUrl } from "@/lib/security/safe-media-url";

const AVATAR_FETCH_TIMEOUT_MS = 6_000;
const MAX_AVATAR_BYTES = 5 * 1024 * 1024; // 5 MB
const SAFE_AVATAR_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
]);

function isValidUuid(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

function getInitials(name: string | null, phone: string | null): string {
  const src = (name || phone || "C").trim();
  const parts = src.split(/\s+/).filter(Boolean);
  const raw = parts.length >= 2 ? `${parts[0][0]}${parts[1][0]}` : src.slice(0, 2);
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "") || "C";
}

function buildInitialsSvgResponse(_initials: string): NextResponse {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96" role="img" aria-label="Avatar vazio"><defs><clipPath id="c"><circle cx="48" cy="48" r="48"/></clipPath></defs><circle cx="48" cy="48" r="48" fill="#BDBDBD"/><g clip-path="url(#c)" fill="#8E8E8E"><circle cx="48" cy="36" r="16"/><path d="M16 86c0-17.673 14.327-32 32-32s32 14.327 32 32v14H16V86z"/></g></svg>`;
  return new NextResponse(svg, {
    status: 200,
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "private, max-age=30",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  });
}

function buildWhatsappCandidates(telefone: string | null, chatId: string | null): string[] {
  const list: string[] = [];
  if (chatId && !chatId.endsWith("@g.us")) list.push(chatId.trim());
  const digits = (telefone || "").replace(/\D/g, "");
  if (digits) {
    list.push(`${digits}@c.us`);
    // Brazil 12-digit vs 13-digit (9th digit) fallback
    if (digits.startsWith("55") && digits.length === 12) {
      list.push(`${digits.slice(0, 4)}9${digits.slice(4)}@c.us`);
    } else if (digits.startsWith("55") && digits.length === 13 && digits[4] === "9") {
      list.push(`${digits.slice(0, 4)}${digits.slice(5)}@c.us`);
    }
  }
  return Array.from(new Set(list));
}

async function fetchWahaProfilePictureUrl(
  cfg: NonNullable<ReturnType<typeof getWahaRuntimeConfig>>,
  sessionName: string,
  candidates: string[]
): Promise<string> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(cfg.apiKey ? { "X-Api-Key": cfg.apiKey } : {}),
    ...buildCfAccessHeaders(cfg),
  };

  for (const waId of candidates) {
    const endpoints = [
      () => {
        const u = new URL("/api/contacts/profile-picture", cfg.baseUrl);
        u.searchParams.set("contactId", waId);
        u.searchParams.set("session", sessionName);
        u.searchParams.set("refresh", "true");
        return u;
      },
      () => {
        const u = new URL("/api/contacts/profile-picture", cfg.baseUrl);
        u.searchParams.set("contactId", waId);
        u.searchParams.set("session", sessionName);
        return u;
      },
      () => {
        const u = new URL("/api/contacts", cfg.baseUrl);
        u.searchParams.set("contactId", waId);
        u.searchParams.set("session", sessionName);
        return u;
      },
    ];

    for (const makeUrl of endpoints) {
      try {
        const endpoint = makeUrl();
        assertPinnedWahaUrl(endpoint.toString(), cfg.baseUrl);
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), AVATAR_FETCH_TIMEOUT_MS);
        const res = await fetch(endpoint.toString(), {
          method: "GET",
          redirect: "manual",
          headers,
          cache: "no-store",
          signal: controller.signal,
        }).finally(() => clearTimeout(timer));

        if (!res.ok) continue;
        const payload = (await res.json().catch(() => ({}))) as {
          profilePictureURL?: string | null;
          picture?: string | null;
          imgUrl?: string | null;
          url?: string | null;
        };
        const found =
          payload.profilePictureURL || payload.picture || payload.imgUrl || payload.url || "";
        if (found && isSafeExternalMediaUrl(found)) {
          return found;
        }
      } catch {
        // continue trying next endpoint/candidate
      }
    }
  }
  return "";
}

/**
 * GET /api/inbox/avatar/[contactId]
 * Authenticated multi-tenant proxy that resolves and streams a WhatsApp contact's
 * profile picture from WAHA (trying chat_id, phone@c.us and BR 9th-digit variants).
 * Returns a clean initials SVG (200 OK) when no photo is available so browsers never
 * log noisy 404 errors in DevTools.
 */
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ contactId: string }> }
) {
  const { contactId } = await context.params;
  if (!isValidUuid(contactId)) {
    return new NextResponse(null, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    return new NextResponse(null, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return new NextResponse(null, { status: 401 });
  }

  const { data: contact } = await admin
    .from("contacts")
    .select("id, tenant_id, nome, chat_id, telefone, avatar_url, session_id")
    .eq("id", contactId)
    .maybeSingle();

  if (!contact) {
    return buildInitialsSvgResponse("C");
  }

  const [{ data: member }, { data: profile }] = await Promise.all([
    admin
      .from("tenant_members")
      .select("role, ativo")
      .eq("tenant_id", contact.tenant_id)
      .eq("user_id", user.id)
      .maybeSingle(),
    admin.from("profiles").select("is_super_admin").eq("id", user.id).maybeSingle(),
  ]);

  if (!profile?.is_super_admin && (!member || member.ativo === false)) {
    return new NextResponse(null, { status: 403 });
  }

  const initials = getInitials(contact.nome, contact.telefone);
  let pictureUrl = contact.avatar_url || "";
  const cfg = getWahaRuntimeConfig(req.nextUrl.origin);

  const resolveFreshPicture = async (): Promise<string> => {
    if (!cfg) return "";
    let sessionName = "";
    if (contact.session_id) {
      const { data: ownSess } = await admin
        .from("whatsapp_sessions")
        .select("waha_session_name, session_name, status, connection_status")
        .eq("id", contact.session_id)
        .eq("tenant_id", contact.tenant_id)
        .maybeSingle();
      if (
        ownSess &&
        (ownSess.connection_status === "connected" ||
          String(ownSess.status || "").toUpperCase() === "WORKING")
      ) {
        sessionName = ownSess.waha_session_name || ownSess.session_name || "";
      }
    }
    if (!sessionName) {
      const { data: sess } = await admin
        .from("whatsapp_sessions")
        .select("waha_session_name, session_name, status, connection_status")
        .eq("tenant_id", contact.tenant_id)
        .or("connection_status.eq.connected,status.eq.WORKING,status.eq.connected")
        .order("atualizado_em", { ascending: false })
        .limit(1)
        .maybeSingle();
      sessionName = sess?.waha_session_name || sess?.session_name || "";
    }
    const candidates = buildWhatsappCandidates(contact.telefone, contact.chat_id);
    if (!sessionName || candidates.length === 0) return "";
    const found = await fetchWahaProfilePictureUrl(cfg, sessionName, candidates);
    if (found) {
      await admin
        .from("contacts")
        .update({ avatar_url: found })
        .eq("id", contact.id)
        .eq("tenant_id", contact.tenant_id);
    }
    return found;
  };

  if (!pictureUrl || !isSafeExternalMediaUrl(pictureUrl)) {
    pictureUrl = await resolveFreshPicture();
  }

  if (!pictureUrl || !isSafeExternalMediaUrl(pictureUrl)) {
    return buildInitialsSvgResponse(initials);
  }

  const streamImage = async (targetUrl: string): Promise<NextResponse | null> => {
    const imgController = new AbortController();
    const imgTimer = setTimeout(() => imgController.abort(), AVATAR_FETCH_TIMEOUT_MS);
    try {
      const imgRes = await fetch(targetUrl, {
        method: "GET",
        redirect: "manual",
        cache: "no-store",
        signal: imgController.signal,
      });
      if (!imgRes.ok) return null;
      const contentLength = Number(imgRes.headers.get("content-length") || "0");
      if (Number.isFinite(contentLength) && contentLength > MAX_AVATAR_BYTES) return null;
      const contentType = imgRes.headers.get("content-type") || "image/jpeg";
      const baseMime = contentType.split(";")[0].trim().toLowerCase();
      if (!SAFE_AVATAR_MIMES.has(baseMime)) return null;
      const buf = await imgRes.arrayBuffer();
      if (buf.byteLength > MAX_AVATAR_BYTES) return null;
      return new NextResponse(buf, {
        status: 200,
        headers: {
          "Content-Type": baseMime,
          "Cache-Control": "private, max-age=3600",
          "X-Content-Type-Options": "nosniff",
          "Content-Security-Policy": "default-src 'none'; sandbox",
          "Cross-Origin-Resource-Policy": "same-origin",
        },
      });
    } catch {
      return null;
    } finally {
      clearTimeout(imgTimer);
    }
  };

  const firstAttempt = await streamImage(pictureUrl);
  if (firstAttempt) return firstAttempt;

  // Cached WhatsApp URLs expire periodically; refresh once from WAHA
  const refreshed = await resolveFreshPicture();
  if (refreshed && refreshed !== pictureUrl && isSafeExternalMediaUrl(refreshed)) {
    const secondAttempt = await streamImage(refreshed);
    if (secondAttempt) return secondAttempt;
  }

  return buildInitialsSvgResponse(initials);
}
