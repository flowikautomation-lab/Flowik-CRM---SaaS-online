import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authorizeWorkspaceRequest } from "@/lib/security/authorize";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  getGoogleSheetDetailsForOrg,
  normalizeGoogleSheetAiConfig,
} from "@/lib/integrations/google-oauth";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";

const patchSheetsSchema = z.object({
  spreadsheetId: z.string().trim().max(256).optional(),
  sheetName: z.string().trim().max(120).optional(),
  aiConfig: z
    .object({
      readEnabled: z.boolean().optional(),
      writeLeadsEnabled: z.boolean().optional(),
      writeSalesEnabled: z.boolean().optional(),
      updateStockEnabled: z.boolean().optional(),
      salesSheetName: z.string().trim().max(80).optional(),
      productColumn: z.string().trim().max(60).optional(),
      stockColumn: z.string().trim().max(60).optional(),
      columnsHint: z.string().trim().max(240).optional(),
      writeColumns: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
    })
    .optional(),
});

/**
 * GET /api/integrations/google-sheets
 * Returns real live preview (title, tabs, headers, rows) and AI read/write config.
 */
export async function GET(req: NextRequest) {
  const auth = await authorizeWorkspaceRequest(req, "api:integrations:read", {
    skipCsrf: true,
  });
  if (!auth.ok) return auth.response;

  const rl = await checkRateLimit("api", `gsheets:read:${auth.ctx.organizationId}`, {
    limit: 30,
    windowSeconds: 60,
  });
  if (!rl.allowed) return buildRateLimitResponse(rl);

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  const spreadsheetId = req.nextUrl.searchParams.get("spreadsheetId") || undefined;
  const sheetName = req.nextUrl.searchParams.get("sheetName") || undefined;
  const details = await getGoogleSheetDetailsForOrg(admin, auth.ctx.organizationId, {
    spreadsheetId,
    sheetName,
    maxRows: 50,
  });

  return NextResponse.json(details, {
    headers: { "Cache-Control": "no-store, private" },
  });
}

/**
 * PATCH /api/integrations/google-sheets
 * Saves spreadsheetId, active sheetName, and AI read/write/stock configuration.
 */
export async function PATCH(req: NextRequest) {
  const auth = await authorizeWorkspaceRequest(req, "api:integrations:manage");
  if (!auth.ok) return auth.response;

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = patchSheetsSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "Configuração inválida." }, { status: 400 });
  }

  const { data: existing } = await admin
    .from("channel_integrations")
    .select("id, public_config")
    .eq("organization_id", auth.ctx.organizationId)
    .eq("channel", "google_sheets")
    .maybeSingle();

  if (!existing) {
    return NextResponse.json(
      { error: "Conecte o Google Sheets antes de configurar o Agente de IA." },
      { status: 404 }
    );
  }

  const prevPub = (existing.public_config as Record<string, unknown>) || {};
  const mergedAiConfig = normalizeGoogleSheetAiConfig({
    ...(typeof prevPub.aiConfig === "object" && prevPub.aiConfig ? prevPub.aiConfig : {}),
    ...(parsed.data.aiConfig || {}),
  });

  const nextPub: Record<string, unknown> = {
    ...prevPub,
    ...(parsed.data.spreadsheetId !== undefined
      ? { spreadsheetId: parsed.data.spreadsheetId }
      : {}),
    ...(parsed.data.sheetName !== undefined ? { sheetName: parsed.data.sheetName } : {}),
    aiConfig: mergedAiConfig,
  };

  const { error } = await admin
    .from("channel_integrations")
    .update({
      public_config: nextPub,
      updated_by: auth.ctx.userId,
      updated_at: new Date().toISOString(),
    })
    .eq("id", existing.id)
    .eq("organization_id", auth.ctx.organizationId);

  if (error) {
    return NextResponse.json({ error: "Erro ao salvar configuração." }, { status: 500 });
  }

  return NextResponse.json({ ok: true, aiConfig: mergedAiConfig, publicConfig: nextPub });
}
