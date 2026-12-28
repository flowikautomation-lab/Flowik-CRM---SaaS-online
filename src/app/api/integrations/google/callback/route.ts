import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  buildMaskedSecrets,
  decryptChannelSecrets,
  encryptChannelSecrets,
  CHANNEL_CATALOG,
} from "@/lib/integrations/channels";
import {
  exchangeGoogleCodeForTokens,
  fetchGoogleUserEmail,
  syncRecentGmailMessagesForOrg,
  verifyGoogleOAuthState,
} from "@/lib/integrations/google-oauth";
import { syncUnsyncedAppointmentsForTenant } from "@/lib/integrations/calendar-sync";

/**
 * GET /api/integrations/google/callback
 * Exchanges the Google authorization code for access + refresh tokens, stores them
 * encrypted in `channel_integrations`, and redirects back to `/crm/integracoes`.
 */
export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin;
  const code = req.nextUrl.searchParams.get("code");
  const rawState = req.nextUrl.searchParams.get("state");
  const oauthError = req.nextUrl.searchParams.get("error");

  if (oauthError) {
    return NextResponse.redirect(`${origin}/crm/integracoes?google_oauth=cancelled`);
  }
  if (!code || !rawState) {
    return NextResponse.redirect(`${origin}/crm/integracoes?google_oauth=invalid_state`);
  }

  const state = verifyGoogleOAuthState(rawState);
  if (!state) {
    return NextResponse.redirect(`${origin}/crm/integracoes?google_oauth=invalid_state`);
  }

  const returnTo =
    state.returnTo === "/onboarding" ||
    state.returnTo === "/crm/google-meu-negocio" ||
    state.returnTo === "/crm/emails"
      ? state.returnTo
      : "/crm/integracoes";

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.redirect(
      `${origin}${returnTo}?google_oauth=error&app=${encodeURIComponent(state.app)}`
    );
  }

  try {
    const tokens = await exchangeGoogleCodeForTokens(code, origin);
    const connectedEmail = await fetchGoogleUserEmail(tokens.accessToken);
    const nowIso = new Date().toISOString();

    const dbChannel = state.app === "google_mail" ? "custom_email" : state.app;
    const { data: existing } = await admin
      .from("channel_integrations")
      .select("id, public_config, secrets_encrypted, webhook_token")
      .eq("organization_id", state.organizationId)
      .eq("channel", dbChannel)
      .maybeSingle();

    const existingPublic =
      (existing?.public_config as Record<string, unknown> | undefined) || {};
    const nextPublicConfig: Record<string, unknown> = {
      ...existingPublic,
      authMethod: "oauth",
      connectedEmail: connectedEmail || existingPublic.connectedEmail || null,
      ...(state.app === "google_calendar"
        ? { calendarId: String(existingPublic.calendarId || "primary") }
        : {}),
      ...(state.app === "google_mail"
        ? {
            provider: "gmail_oauth",
            fromEmail: connectedEmail || existingPublic.fromEmail || null,
            verified: true,
          }
        : {}),
    };

    let preservedRefreshToken: string | null = null;
    if (!tokens.refreshToken && existing?.secrets_encrypted) {
      try {
        const prevSecrets = decryptChannelSecrets(
          state.organizationId,
          dbChannel as never,
          existing.secrets_encrypted
        );
        if (prevSecrets.refreshToken) {
          preservedRefreshToken = prevSecrets.refreshToken;
        }
      } catch {
        preservedRefreshToken = null;
      }
    }

    const effectiveRefreshToken = tokens.refreshToken || preservedRefreshToken;
    const secretMap: Record<string, string> = {
      accessToken: tokens.accessToken,
      expiresAt: String(tokens.expiresAt),
      ...(effectiveRefreshToken ? { refreshToken: effectiveRefreshToken } : {}),
    };

    const encrypted = encryptChannelSecrets(state.organizationId, dbChannel as never, secretMap);
    const masked = buildMaskedSecrets(secretMap);
    const webhookToken =
      existing?.webhook_token || crypto.randomBytes(24).toString("base64url");

    const { error: upsertError } = await admin.from("channel_integrations").upsert(
      {
        organization_id: state.organizationId,
        tenant_id: state.tenantId,
        channel: dbChannel,
        display_name: CHANNEL_CATALOG[dbChannel].label,
        status: "connected",
        public_config: nextPublicConfig,
        secrets_encrypted: encrypted,
        secrets_masked: masked,
        webhook_token: webhookToken,
        sync_enabled: true,
        last_tested_at: nowIso,
        last_error: null,
        updated_by: state.userId,
        updated_at: nowIso,
        ...(existing ? {} : { created_by: state.userId }),
      },
      { onConflict: "organization_id,channel" }
    );

    if (upsertError) {
      console.error("Failed to save Google OAuth integration:", upsertError.code, upsertError.message);
      return NextResponse.redirect(
        `${origin}${returnTo}?google_oauth=error&app=${encodeURIComponent(state.app)}&reason=db_save_failed`
      );
    }

    if (state.app === "google_mail" && state.tenantId && connectedEmail) {
      const domainPart = connectedEmail.split("@")[1] || "gmail.com";
      const fromName = connectedEmail.split("@")[0] || "Flowik CRM";
      await admin.from("email_domains").upsert(
        {
          tenant_id: state.tenantId,
          organization_id: state.organizationId,
          provider: "gmail_oauth",
          domain_name: domainPart.toLowerCase(),
          from_email: connectedEmail.toLowerCase(),
          from_name: fromName,
          reply_to_email: connectedEmail.toLowerCase(),
          spf_status: "verified",
          dkim_status: "verified",
          dmarc_status: "verified",
          verified: true,
          dns_records: [],
          updated_at: nowIso,
        },
        { onConflict: "tenant_id" }
      );

      // Immediately import the latest 5 received + 5 sent emails from Gmail
      await syncRecentGmailMessagesForOrg(
        admin,
        state.organizationId,
        state.tenantId,
        5
      ).catch(() => undefined);
    }

    if (state.app === "google_calendar" && state.tenantId) {
      await syncUnsyncedAppointmentsForTenant(
        admin,
        state.organizationId,
        state.tenantId
      ).catch(() => undefined);
    }

    return NextResponse.redirect(
      `${origin}${returnTo}?google_oauth=connected&app=${encodeURIComponent(state.app)}`
    );
  } catch {
    return NextResponse.redirect(
      `${origin}${returnTo}?google_oauth=error&app=${encodeURIComponent(state.app)}`
    );
  }
}
