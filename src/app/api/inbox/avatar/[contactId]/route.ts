import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  assertPinnedWahaUrl,
  buildCfAccessHeaders,
  getWahaRuntimeConfig,
} from "@/lib/whatsapp/waha-config";

function isValidUuid(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

/**
 * GET /api/inbox/avatar/[contactId]
 * Authenticated multi-tenant proxy that resolves and streams a WhatsApp contact's
 * profile picture from WAHA (or cached contacts.avatar_url). Returns 404 when absent
 * so the UI falls back cleanly to initials.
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
    .select("id, tenant_id, chat_id, telefone, avatar_url, session_id")
    .eq("id", contactId)
    .maybeSingle();

  if (!contact) {
    return new NextResponse(null, { status: 404 });
  }

  const [{ data: member }, { data: profile }] = await Promise.all([
    admin
      .from("tenant_members")
      .select("role")
      .eq("tenant_id", contact.tenant_id)
      .eq("user_id", user.id)
      .maybeSingle(),
    admin.from("profiles").select("is_super_admin").eq("id", user.id).maybeSingle(),
  ]);

  if (!member && !profile?.is_super_admin) {
    return new NextResponse(null, { status: 403 });
  }

  let pictureUrl = contact.avatar_url || "";

  if (!pictureUrl) {
    const cfg = getWahaRuntimeConfig();
    if (cfg) {
      const { data: sess } = await admin
        .from("whatsapp_sessions")
        .select("waha_session_name, session_name, status")
        .eq("tenant_id", contact.tenant_id)
        .eq("status", "connected")
        .limit(1)
        .maybeSingle();

      const sessionName = sess?.waha_session_name || sess?.session_name;
      const waId =
        contact.chat_id ||
        (contact.telefone ? `${contact.telefone.replace(/\D/g, "")}@c.us` : "");

      if (sessionName && waId) {
        try {
          const endpoint = new URL("/api/contacts/profile-picture", cfg.baseUrl);
          endpoint.searchParams.set("contactId", waId);
          endpoint.searchParams.set("session", sessionName);
          assertPinnedWahaUrl(endpoint.toString(), cfg.baseUrl);

          const res = await fetch(endpoint.toString(), {
            method: "GET",
            redirect: "manual",
            headers: {
              Accept: "application/json",
              ...(cfg.apiKey ? { "X-Api-Key": cfg.apiKey } : {}),
              ...buildCfAccessHeaders(cfg),
            },
            cache: "no-store",
          });

          if (res.ok) {
            const payload = (await res.json().catch(() => ({}))) as {
              profilePictureURL?: string | null;
            };
            if (payload.profilePictureURL && /^https?:\/\//i.test(payload.profilePictureURL)) {
              pictureUrl = payload.profilePictureURL;
              await admin
                .from("contacts")
                .update({ avatar_url: pictureUrl })
                .eq("id", contact.id)
                .eq("tenant_id", contact.tenant_id);
            }
          }
        } catch {
          // Graceful fallback to 404 (initials)
        }
      }
    }
  }

  if (!pictureUrl || !/^https?:\/\//i.test(pictureUrl)) {
    return new NextResponse(null, { status: 404 });
  }

  try {
    const imgRes = await fetch(pictureUrl, {
      method: "GET",
      redirect: "manual",
      cache: "no-store",
    });
    if (imgRes.status >= 300 && imgRes.status < 400) {
      return new NextResponse(null, { status: 404 });
    }
    if (!imgRes.ok) {
      return new NextResponse(null, { status: 404 });
    }
    const contentType = imgRes.headers.get("content-type") || "image/jpeg";
    if (!contentType.startsWith("image/")) {
      return new NextResponse(null, { status: 404 });
    }
    const buf = await imgRes.arrayBuffer();
    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new NextResponse(null, { status: 404 });
  }
}
