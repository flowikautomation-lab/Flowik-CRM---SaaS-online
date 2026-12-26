import { NextRequest, NextResponse } from "next/server";
import { authorizeWorkspaceRequest } from "@/lib/security/authorize";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { decryptChannelSecrets } from "@/lib/integrations/channels";

interface ActiveLiveItem {
  id: string;
  title: string | null;
  permalink: string | null;
  startedAt: string | null;
}

interface PlatformLiveStatus {
  connected: boolean;
  isLive: boolean;
  activeLives: ActiveLiveItem[];
  error?: string;
}

/**
 * GET /api/social/live-status
 * Queries Meta Graph API in real time to detect whether the tenant's connected
 * Instagram or Facebook account is currently broadcasting a livestream.
 */
export async function GET(req: NextRequest) {
  const auth = await authorizeWorkspaceRequest(req, "api:integrations:read", {
    skipCsrf: true,
  });
  if (!auth.ok) return auth.response;

  const rl = await checkRateLimit("api", `social-live:${auth.ctx.userId}`);
  if (!rl.allowed) return buildRateLimitResponse(rl);

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  const { data: rows } = await admin
    .from("channel_integrations")
    .select("channel, status, public_config, secrets_encrypted")
    .eq("organization_id", auth.ctx.organizationId)
    .in("channel", ["instagram_direct", "facebook_messenger"]);

  const igRow = rows?.find((r) => r.channel === "instagram_direct" && r.status === "connected");
  const fbRow = rows?.find((r) => r.channel === "facebook_messenger" && r.status === "connected");

  const instagram: PlatformLiveStatus = {
    connected: Boolean(igRow),
    isLive: false,
    activeLives: [],
  };
  const facebook: PlatformLiveStatus = {
    connected: Boolean(fbRow),
    isLive: false,
    activeLives: [],
  };

  if (igRow?.secrets_encrypted) {
    try {
      const secrets = decryptChannelSecrets(
        auth.ctx.organizationId,
        "instagram_direct",
        igRow.secrets_encrypted
      );
      const token = (secrets.accessToken || "").trim();
      const pub = (igRow.public_config as Record<string, unknown>) || {};
      const igId = String(pub.igAccountId || "").trim();
      const host =
        pub.apiHost === "graph.instagram.com"
          ? "https://graph.instagram.com"
          : "https://graph.facebook.com";

      if (token && igId) {
        const res = await fetch(
          `${host}/v21.0/${encodeURIComponent(igId)}/live_media?fields=id,caption,permalink,timestamp&limit=5`,
          {
            method: "GET",
            headers: {
              Authorization: `Bearer ${token}`,
              Accept: "application/json",
            },
            cache: "no-store",
            signal: AbortSignal.timeout(8000),
          }
        );
        if (res.ok) {
          const json = (await res.json().catch(() => ({}))) as {
            data?: Array<{
              id?: string;
              caption?: string;
              permalink?: string;
              timestamp?: string;
            }>;
          };
          const lives = (json.data || [])
            .filter((item) => Boolean(item.id))
            .map((item) => ({
              id: String(item.id),
              title: item.caption ? String(item.caption).slice(0, 120) : "Live no Instagram",
              permalink: item.permalink ? String(item.permalink) : null,
              startedAt: item.timestamp ? String(item.timestamp) : null,
            }));
          instagram.activeLives = lives;
          instagram.isLive = lives.length > 0;
        } else if (res.status === 401 || res.status === 403) {
          instagram.error = "Permissão insuficiente ou token expirado para consultar Lives do Instagram.";
        }
      }
    } catch {
      instagram.error = "Não foi possível consultar status da Live do Instagram.";
    }
  }

  if (fbRow?.secrets_encrypted) {
    try {
      const secrets = decryptChannelSecrets(
        auth.ctx.organizationId,
        "facebook_messenger",
        fbRow.secrets_encrypted
      );
      const token = (secrets.pageAccessToken || secrets.accessToken || "").trim();
      const pub = (fbRow.public_config as Record<string, unknown>) || {};
      const pageId = String(pub.pageId || "").trim();

      if (token && pageId) {
        const params = new URLSearchParams({
          broadcast_status: JSON.stringify(["LIVE"]),
          fields: "id,title,permalink_url,creation_time,status",
          limit: "5",
        });
        const res = await fetch(
          `https://graph.facebook.com/v21.0/${encodeURIComponent(pageId)}/live_videos?${params.toString()}`,
          {
            method: "GET",
            headers: {
              Authorization: `Bearer ${token}`,
              Accept: "application/json",
            },
            cache: "no-store",
            signal: AbortSignal.timeout(8000),
          }
        );
        if (res.ok) {
          const json = (await res.json().catch(() => ({}))) as {
            data?: Array<{
              id?: string;
              title?: string;
              permalink_url?: string;
              creation_time?: string;
            }>;
          };
          const lives = (json.data || [])
            .filter((item) => Boolean(item.id))
            .map((item) => ({
              id: String(item.id),
              title: item.title ? String(item.title).slice(0, 120) : "Live no Facebook",
              permalink: item.permalink_url ? String(item.permalink_url) : null,
              startedAt: item.creation_time ? String(item.creation_time) : null,
            }));
          facebook.activeLives = lives;
          facebook.isLive = lives.length > 0;
        } else if (res.status === 401 || res.status === 403) {
          facebook.error = "Permissão insuficiente ou token expirado para consultar Lives do Facebook.";
        }
      }
    } catch {
      facebook.error = "Não foi possível consultar status da Live do Facebook.";
    }
  }

  return NextResponse.json({
    instagram,
    facebook,
    checkedAt: new Date().toISOString(),
  });
}
