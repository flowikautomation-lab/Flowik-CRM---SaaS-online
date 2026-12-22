import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { syncUnsyncedAppointmentsForTenant } from "@/lib/integrations/calendar-sync";
import { verifyCsrfOrigin } from "@/lib/security/session";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";

const SyncRequestSchema = z.object({
  tenant_id: z.string().uuid(),
});

/**
 * POST /api/agenda/appointments/sync
 * Pushes upcoming unsynced CRM appointments (`google_event_id IS NULL`) to Google Calendar.
 */
export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json(
      { error: "CSRF validation failed" },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "JSON inválido." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const parsed = SyncRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "tenant_id inválido." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const admin = createSupabaseAdminClient();
  const supabase = await createSupabaseServerClient();
  if (!admin || !supabase) {
    return NextResponse.json(
      { error: "Serviço de banco indisponível." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json(
      { error: "Não autenticado." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const tenantId = parsed.data.tenant_id;
  const [{ data: member }, { data: profile }, { data: tenant }] = await Promise.all([
    admin
      .from("tenant_members")
      .select("role")
      .eq("tenant_id", tenantId)
      .eq("user_id", user.id)
      .maybeSingle(),
    admin.from("profiles").select("is_super_admin").eq("id", user.id).maybeSingle(),
    admin.from("tenants").select("id, organization_id").eq("id", tenantId).maybeSingle(),
  ]);

  if (!member && !profile?.is_super_admin) {
    return NextResponse.json(
      { error: "Sem permissão neste workspace." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const rl = await checkRateLimit("api", `agenda-sync:${tenantId}`, {
    limit: 10,
    windowSeconds: 60,
  });
  if (!rl.allowed) return buildRateLimitResponse(rl);

  if (!tenant?.organization_id) {
    return NextResponse.json(
      { error: "Workspace sem organização vinculada." },
      { status: 404, headers: { "Cache-Control": "no-store" } }
    );
  }

  const result = await syncUnsyncedAppointmentsForTenant(
    admin,
    tenant.organization_id,
    tenant.id
  );

  return NextResponse.json(
    { ok: true, ...result },
    { headers: { "Cache-Control": "no-store" } }
  );
}
