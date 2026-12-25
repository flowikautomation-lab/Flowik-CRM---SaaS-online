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

function isValidUuid(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

function getInitials(name: string | null, phone: string | null): string {
  const src = (name || phone || "C").trim();
  const parts = src.split(/\s+/).filter(Boolean);
  const raw = parts.length >= 2 ? `${parts[0][0]}${parts[1][0]}` : src.slice(0, 2);
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "") || "C";
}

function buildInitialsSvgResponse(initials: string): NextResponse {
  const safe = initials.slice(0, 2);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96" role="img" aria-label="${safe}"><rect width="96" height="96" rx="48" fill="#1F2230"/><text x="50%" y="53%" dominant-baseline="middle" text-anchor="middle" fill="#E6E9F2" font-family="Inter,system-ui,-apple-system,sans-serif" font-size="34" font-weight="600">${safe}</text></svg>`;
  return new NextResponse(svg, {
    status: 200,
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "private, max-age=300",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

/**
 * GET /api/inbox/avatar/[contactId]
 * Authenticated multi-tenant proxy that resolves and streams a WhatsApp contact's
 * profile picture from WAHA (trying phone@c.us first, then chat_id for @lid contacts).
 * Returns a clean initials SVG (200 OK) when no photo is available so browsers never
 * log noisy 404 errors in DevTools.
 */
export async function GET(
  _req: NextRequest,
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

  if (!pictureUrl) {
    const cfg = getWahaRuntimeConfig();
    if (cfg) {
      const { data: sess } = await admin
        .from("whatsapp_sessions")
        .select("waha_session_name, session_name, status, connection_status")
        .eq("tenant_id", contact.tenant_id)
        .or("connection_status.eq.connected,status.eq.WORKING,status.eq.connected")
        .order("connected_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      const sessionName = sess?.waha_session_name || sess?.session_name;
      const digits = (contact.telefone || "").replace(/\D/g, "");
      const candidates = Array.from(
        new Set(
          [digits ? `${digits}@c.us` : "", contact.chat_id || ""].filter(
            (v) => v && !v.endsWith("@g.us")
          )
        )
      );

      if (sessionName && candidates.length > 0) {
        for (const waId of candidates) {
          try {
            const endpoint = new URL("/api/contacts/profile-picture", cfg.baseUrl);
            endpoint.searchParams.set("contactId", waId);
            endpoint.searchParams.set("session", sessionName);
            assertPinnedWahaUrl(endpoint.toString(), cfg.baseUrl);

            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), AVATAR_FETCH_TIMEOUT_MS);
            const res = await fetch(endpoint.toString(), {
              method: "GET",
              redirect: "manual",
              headers: {
                Accept: "application/json",
                ...(cfg.apiKey ? { "X-Api-Key": cfg.apiKey } : {}),
                ...buildCfAccessHeaders(cfg),
              },
              cache: "no-store",
              signal: controller.signal,
            }).finally(() => clearTimeout(timer));

            if (res.ok) {
              const payload = (await res.json().catch(() => ({}))) as {
                profilePictureURL?: string | null;
              };
              if (payload.profilePictureURL && isSafeExternalMediaUrl(payload.profilePictureURL)) {
                pictureUrl = payload.profilePictureURL;
                await admin
                  .from("contacts")
                  .update({ avatar_url: pictureUrl })
                  .eq("id", contact.id)
                  .eq("tenant_id", contact.tenant_id);
                break;
              }
            }
          } catch {
            // Try next candidate or fall back cleanly to initials SVG
          }
        }
      }
    }
  }

  if (!pictureUrl || !isSafeExternalMediaUrl(pictureUrl)) {
    return buildInitialsSvgResponse(initials);
  }

  const imgController = new AbortController();
  const imgTimer = setTimeout(() => imgController.abort(), AVATAR_FETCH_TIMEOUT_MS);
  try {
    const imgRes = await fetch(pictureUrl, {
      method: "GET",
      redirect: "manual",
      cache: "no-store",
      signal: imgController.signal,
    });
    if (imgRes.status >= 300 && imgRes.status < 400) {
      return buildInitialsSvgResponse(initials);
    }
    if (!imgRes.ok) {
      return buildInitialsSvgResponse(initials);
    }
    const contentLength = Number(imgRes.headers.get("content-length") || "0");
    if (Number.isFinite(contentLength) && contentLength > MAX_AVATAR_BYTES) {
      return buildInitialsSvgResponse(initials);
    }
    const contentType = imgRes.headers.get("content-type") || "image/jpeg";
    if (!contentType.startsWith("image/")) {
      return buildInitialsSvgResponse(initials);
    }
    const buf = await imgRes.arrayBuffer();
    if (buf.byteLength > MAX_AVATAR_BYTES) {
      return buildInitialsSvgResponse(initials);
    }
    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return buildInitialsSvgResponse(initials);
  } finally {
    clearTimeout(imgTimer);
  }
}
