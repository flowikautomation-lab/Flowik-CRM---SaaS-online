import { createClient } from "npm:@supabase/supabase-js@2";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

const TIKTOK_API_BASE = "https://business-api.tiktok.com/open_api/v1.3";

interface OAuthStatePayload {
  organization_id: string;
  tenant_id?: string | null;
  return_to?: string;
  exp?: number;
}

interface TikTokTokenData {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  refresh_expires_in?: number;
  open_id?: string;
  advertiser_ids?: Array<string | number>;
  scope?: number[] | string;
}

interface TikTokEnvelope<T> {
  code: number;
  message: string;
  request_id?: string;
  data?: T;
}

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

function redirectResponse(url: string): Response {
  return new Response(null, {
    status: 302,
    headers: { ...CORS_HEADERS, Location: url },
  });
}

function base64UrlToUint8Array(input: string): Uint8Array {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (normalized.length % 4)) % 4;
  const binary = atob(normalized + "=".repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function timingSafeEqualHex(a: string, b: string): boolean {
  const cleanA = a.trim().toLowerCase();
  const cleanB = b.trim().toLowerCase();
  if (cleanA.length !== cleanB.length || cleanA.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < cleanA.length; i++) {
    diff |= cleanA.charCodeAt(i) ^ cleanB.charCodeAt(i);
  }
  return diff === 0;
}

async function computeHmacHex(message: string, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function isUuid(val: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);
}

async function parseAndVerifyState(
  rawState: string,
  secret: string
): Promise<OAuthStatePayload> {
  const dotIdx = rawState.lastIndexOf(".");
  if (dotIdx <= 0) {
    throw new Error("Parâmetro state inválido ou sem assinatura HMAC.");
  }

  const encodedPayload = rawState.slice(0, dotIdx);
  const providedSig = rawState.slice(dotIdx + 1);
  const expectedSig = await computeHmacHex(encodedPayload, secret);

  if (!timingSafeEqualHex(providedSig, expectedSig)) {
    throw new Error("Assinatura do parâmetro state inválida.");
  }

  const jsonStr = new TextDecoder().decode(base64UrlToUint8Array(encodedPayload));
  const parsed = JSON.parse(jsonStr) as Partial<OAuthStatePayload>;

  if (!parsed.organization_id || !isUuid(parsed.organization_id)) {
    throw new Error("organization_id ausente ou inválido no state.");
  }

  if (typeof parsed.exp === "number" && Date.now() > parsed.exp) {
    throw new Error("Sessão de autorização TikTok expirada. Tente conectar novamente.");
  }

  return {
    organization_id: parsed.organization_id,
    tenant_id: typeof parsed.tenant_id === "string" && isUuid(parsed.tenant_id)
      ? parsed.tenant_id
      : null,
    return_to:
      parsed.return_to === "/crm/integracoes" || parsed.return_to === "/settings/integrations"
        ? parsed.return_to
        : "/settings/integrations",
    exp: parsed.exp,
  };
}

async function exchangeAuthCode(
  appId: string,
  secret: string,
  authCode: string
): Promise<TikTokTokenData> {
  const res = await fetch(`${TIKTOK_API_BASE}/oauth2/access_token/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      app_id: appId,
      secret,
      auth_code: authCode,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Falha HTTP ao trocar auth_code no TikTok (${res.status}): ${errText}`);
  }

  const json = (await res.json()) as TikTokEnvelope<TikTokTokenData>;
  if (json.code !== 0 || !json.data?.access_token) {
    throw new Error(
      `TikTok recusou a troca do auth_code (code ${json.code}): ${json.message || "sem detalhes"}`
    );
  }

  return json.data;
}

async function fetchLinkedAdvertiserIds(
  appId: string,
  secret: string,
  accessToken: string,
  seedAdvertisers: Array<string | number>
): Promise<string[]> {
  const ids = new Set<string>(seedAdvertisers.map((id) => String(id).trim()).filter(Boolean));

  const url = new URL(`${TIKTOK_API_BASE}/oauth2/advertiser/get/`);
  url.searchParams.set("app_id", appId);
  url.searchParams.set("secret", secret);

  try {
    const res = await fetch(url.toString(), {
      method: "GET",
      headers: { "Access-Token": accessToken },
    });
    if (res.ok) {
      const json = (await res.json()) as TikTokEnvelope<{
        list?: Array<{ advertiser_id?: string | number; advertiser_name?: string }>;
      }>;
      if (json.code === 0 && Array.isArray(json.data?.list)) {
        for (const item of json.data.list) {
          const idStr = String(item.advertiser_id ?? "").trim();
          if (idStr) ids.add(idStr);
        }
      }
    }
  } catch (err) {
    console.warn("[tiktok-oauth-callback] advertiser/get warning:", err);
  }

  return Array.from(ids);
}

async function fetchBusinessAccountId(
  accessToken: string,
  tokenData: TikTokTokenData,
  advertiserIds: string[]
): Promise<string> {
  if (tokenData.open_id && tokenData.open_id.trim()) {
    return tokenData.open_id.trim();
  }

  try {
    const res = await fetch(`${TIKTOK_API_BASE}/business/get/`, {
      method: "GET",
      headers: { "Access-Token": accessToken },
    });
    if (res.ok) {
      const json = (await res.json()) as TikTokEnvelope<{
        business_id?: string;
        open_id?: string;
        user_id?: string;
        username?: string;
      }>;
      const foundId = json.data?.business_id || json.data?.open_id || json.data?.user_id;
      if (json.code === 0 && typeof foundId === "string" && foundId.trim()) {
        return foundId.trim();
      }
    }
  } catch (err) {
    console.warn("[tiktok-oauth-callback] business/get warning:", err);
  }

  if (advertiserIds.length > 0) {
    return `adv_${advertiserIds[0]}`;
  }

  throw new Error("Não foi possível identificar o business_id ou advertiser_ids da conta TikTok.");
}

async function subscribeAdvertiserLeadWebhook(
  appId: string,
  secret: string,
  accessToken: string,
  advertiserId: string,
  callbackUrl: string
): Promise<{ advertiser_id: string; ok: boolean; error?: string }> {
  try {
    const res = await fetch(`${TIKTOK_API_BASE}/subscription/subscribe/`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Access-Token": accessToken,
      },
      body: JSON.stringify({
        app_id: appId,
        secret,
        subscribe_entity: "LEAD",
        callback_url: callbackUrl,
        subscription_detail: {
          advertiser_id: advertiserId,
        },
      }),
    });

    const json = (await res.json().catch(() => ({
      code: res.status,
      message: `HTTP ${res.status}`,
    }))) as TikTokEnvelope<Record<string, unknown>>;

    if (!res.ok || json.code !== 0) {
      return {
        advertiser_id: advertiserId,
        ok: false,
        error: `code ${json.code}: ${json.message}`,
      };
    }

    return { advertiser_id: advertiserId, ok: true };
  } catch (err) {
    return {
      advertiser_id: advertiserId,
      ok: false,
      error: err instanceof Error ? err.message : "Erro ao inscrever webhook LEAD",
    };
  }
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }

  const supabaseUrl = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/+$/, "");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const appId = Deno.env.get("TIKTOK_APP_ID") ?? "";
  const appSecret = Deno.env.get("TIKTOK_SECRET") ?? "";
  const frontendUrl = (Deno.env.get("FRONTEND_URL") ?? "").replace(/\/+$/, "");

  const reqUrl = new URL(req.url);
  const wantsJson =
    req.method === "POST" ||
    reqUrl.searchParams.get("format") === "json" ||
    (req.headers.get("accept") ?? "").includes("application/json");

  const failRedirectOrJson = (code: string, message: string, returnTo = "/settings/integrations", status = 400) => {
    if (wantsJson || !frontendUrl) {
      return jsonResponse({ ok: false, error: message, code }, status);
    }
    const target = `${frontendUrl}${returnTo}?tiktok=${encodeURIComponent(code)}&message=${encodeURIComponent(message)}`;
    return redirectResponse(target);
  };

  if (!supabaseUrl || !serviceRoleKey || !appId || !appSecret) {
    return failRedirectOrJson(
      "not_configured",
      "Variáveis de ambiente obrigatórias do TikTok ou Supabase estão ausentes.",
      "/settings/integrations",
      500
    );
  }

  let authCode = "";
  let rawState = "";

  try {
    if (req.method === "GET") {
      authCode = (reqUrl.searchParams.get("auth_code") ?? reqUrl.searchParams.get("code") ?? "").trim();
      rawState = (reqUrl.searchParams.get("state") ?? "").trim();
    } else if (req.method === "POST") {
      const body = (await req.json()) as {
        auth_code?: unknown;
        code?: unknown;
        state?: unknown;
      };
      authCode = String(body.auth_code ?? body.code ?? "").trim();
      rawState = String(body.state ?? "").trim();
    } else {
      return jsonResponse({ ok: false, error: "Método HTTP não permitido." }, 405);
    }

    if (!authCode || !rawState) {
      return failRedirectOrJson(
        "missing_params",
        "Parâmetros auth_code (ou code) e state são obrigatórios."
      );
    }

    const state = await parseAndVerifyState(rawState, appSecret);
    const returnTo = state.return_to ?? "/settings/integrations";

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: orgRow, error: orgError } = await admin
      .from("organizations")
      .select("id")
      .eq("id", state.organization_id)
      .maybeSingle();

    if (orgError || !orgRow?.id) {
      return failRedirectOrJson(
        "invalid_organization",
        "Organização não encontrada para concluir a conexão TikTok.",
        returnTo,
        404
      );
    }

    // 1. Exchange auth_code for access_token & refresh_token
    const tokenData = await exchangeAuthCode(appId, appSecret, authCode);
    const accessToken = tokenData.access_token!;
    const refreshToken = tokenData.refresh_token ?? null;
    const expiresInSeconds =
      typeof tokenData.expires_in === "number" && tokenData.expires_in > 0
        ? tokenData.expires_in
        : 86_400 * 30;
    const tokenExpiresAt = new Date(Date.now() + expiresInSeconds * 1000).toISOString();

    // 2. Fetch advertiser_ids and tiktok_business_id
    const advertiserIds = await fetchLinkedAdvertiserIds(
      appId,
      appSecret,
      accessToken,
      Array.isArray(tokenData.advertiser_ids) ? tokenData.advertiser_ids : []
    );
    const tiktokBusinessId = await fetchBusinessAccountId(accessToken, tokenData, advertiserIds);

    // 3. Subscribe every linked advertiser_id to LEAD webhook events
    const webhookUrl = `${supabaseUrl}/functions/v1/tiktok-webhook`;
    const subscriptions = await Promise.all(
      advertiserIds.map((advId) =>
        subscribeAdvertiserLeadWebhook(appId, appSecret, accessToken, advId, webhookUrl)
      )
    );

    const nowIso = new Date().toISOString();

    // 4. Upsert tokens and IDs into public.tiktok_integrations
    const { error: upsertErr } = await admin.from("tiktok_integrations").upsert(
      {
        organization_id: state.organization_id,
        tiktok_business_id: tiktokBusinessId,
        advertiser_ids: advertiserIds,
        access_token: accessToken,
        refresh_token: refreshToken,
        token_expires_at: tokenExpiresAt,
        status: "active",
        updated_at: nowIso,
      },
      { onConflict: "organization_id,tiktok_business_id" }
    );

    if (upsertErr) {
      throw new Error(`Erro ao salvar integração TikTok no banco: ${upsertErr.message}`);
    }

    // 5. Mirror non-secret connection status into public.channel_integrations for CRM UI
    let tenantId = state.tenant_id ?? null;
    if (!tenantId) {
      const { data: tenantRow } = await admin
        .from("tenants")
        .select("id")
        .eq("organization_id", state.organization_id)
        .order("criado_em", { ascending: true })
        .limit(1)
        .maybeSingle();
      tenantId = tenantRow?.id ?? null;
    }

    await admin.from("channel_integrations").upsert(
      {
        organization_id: state.organization_id,
        tenant_id: tenantId,
        channel: "tiktok_business",
        display_name: "TikTok for Business",
        status: "connected",
        public_config: {
          tiktokBusinessId,
          advertiserIds,
          advertiserCount: advertiserIds.length,
          webhookSubscribedCount: subscriptions.filter((s) => s.ok).length,
          connectedAt: nowIso,
        },
        secrets_masked: {
          accessToken: `${accessToken.slice(0, 6)}••••`,
        },
        sync_enabled: true,
        last_tested_at: nowIso,
        last_error: null,
        updated_at: nowIso,
      },
      { onConflict: "organization_id,channel" }
    );

    if (wantsJson || !frontendUrl) {
      return jsonResponse({
        ok: true,
        organization_id: state.organization_id,
        tiktok_business_id: tiktokBusinessId,
        advertiser_ids: advertiserIds,
        token_expires_at: tokenExpiresAt,
        subscriptions,
      });
    }

    return redirectResponse(`${frontendUrl}${returnTo}?tiktok=connected`);
  } catch (err) {
    console.error("[tiktok-oauth-callback] error:", err);
    const msg = err instanceof Error ? err.message : "Erro interno ao conectar TikTok Business.";
    return failRedirectOrJson("error", msg, "/settings/integrations", 500);
  }
});
