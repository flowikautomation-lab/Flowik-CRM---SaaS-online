import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { readServerEnv } from "@/lib/env";

export async function GET(req: NextRequest) {
  const tenantId = req.nextUrl.searchParams.get("tenant_id") || "";
  if (!z.string().uuid().safeParse(tenantId).success) {
    return NextResponse.json({ error: "tenant_id inválido." }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    return NextResponse.json({ error: "Serviço indisponível." }, { status: 503 });
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const { data: member } = await admin
    .from("tenant_members")
    .select("role, ativo")
    .eq("tenant_id", tenantId)
    .eq("user_id", user.id)
    .maybeSingle();
  const { data: profile } = await admin
    .from("profiles")
    .select("is_super_admin")
    .eq("id", user.id)
    .maybeSingle();

  if (profile?.is_super_admin !== true) {
    return NextResponse.json(
      { error: "Extensões reservadas exclusivamente ao administrador Flowik." },
      { status: 403 }
    );
  }
  if (!member || member.ativo === false) {
    return NextResponse.json({ error: "Sem permissão neste workspace." }, { status: 403 });
  }

  const [{ data: devices }, { data: usageRows }, { data: addons }, { data: waitlist }, { data: accessRaw }] =
    await Promise.all([
      admin
        .from("extension_devices")
        .select("id, extension_slug, device_name, status, last_seen_at, created_at, user_id")
        .eq("tenant_id", tenantId)
        .eq("status", "ativo")
        .order("created_at", { ascending: false }),
      admin
        .from("extension_usage_counters")
        .select("recurso, periodo, usado")
        .eq("tenant_id", tenantId)
        .order("periodo", { ascending: false })
        .limit(10),
      admin
        .from("subscription_addons")
        .select("addon, status, valido_ate")
        .eq("tenant_id", tenantId),
      admin
        .from("feature_waitlist")
        .select("feature_slug")
        .eq("tenant_id", tenantId)
        .eq("user_id", user.id),
      admin.rpc("tenant_access_internal", { p_tenant: tenantId }),
    ]);

  const access = String(accessRaw || "trial");
  const hasLeads500 =
    access === "pago" &&
    (addons || []).some(
      (a) =>
        a.addon === "leads_500" &&
        (a.status === "ativo" || a.status === "cancelado") &&
        new Date(a.valido_ate).getTime() > Date.now()
    );

  const monthKey = new Date().toISOString().slice(0, 7);
  const mapsRow = (usageRows || []).find(
    (u) => u.recurso === "leads_maps" && (access === "trial" || u.periodo.startsWith(monthKey))
  );
  const meetRow = (usageRows || []).find(
    (u) => u.recurso === "meet_minutos" && (access === "trial" || u.periodo.startsWith(monthKey))
  );

  return NextResponse.json(
    {
      access,
      devices: devices || [],
      usage: {
        leads_maps: { usado: mapsRow?.usado || 0, limite: 50000 },
        meet_minutos: { usado: meetRow?.usado || 0, limite: 99999 },
      },
      addons: {
        leads_500: hasLeads500,
      },
      waitlist: (waitlist || []).map((w) => w.feature_slug),
      installUrls: {
        meet_assistant:
          readServerEnv("CHROME_STORE_MEET_URL") || "/privacidade-extensoes#instalar-meet",
        maps_leads:
          readServerEnv("CHROME_STORE_MAPS_URL") || "/privacidade-extensoes#instalar-maps",
      },
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
