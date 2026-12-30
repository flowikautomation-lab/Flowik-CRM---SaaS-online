import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { verifyCsrfOrigin } from "@/lib/security/session";

const bodySchema = z.object({
  tenantId: z.string().uuid(),
  eventName: z.enum(["Lead", "Schedule", "InitiateCheckout", "Purchase", "Contact"]),
  eventId: z.string().trim().min(4).max(120).optional(),
  email: z.string().email().optional(),
  phone: z.string().max(32).optional(),
  firstName: z.string().max(80).optional(),
  lastName: z.string().max(80).optional(),
  value: z.number().nonnegative().optional(),
  currency: z.string().length(3).default("BRL"),
  fbc: z.string().max(255).optional(),
  fbp: z.string().max(255).optional(),
  sourceUrl: z.string().url().optional(),
});

function sha256Norm(val: string): string {
  return crypto.createHash("sha256").update(val.trim().toLowerCase(), "utf8").digest("hex");
}

export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Origem não autorizada." }, { status: 403 });
  }
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    return NextResponse.json({ error: "Serviço indisponível." }, { status: 503 });
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Parâmetros inválidos para Meta CAPI." }, { status: 400 });
  }

  const d = parsed.data;
  const [{ data: member }, { data: profile }] = await Promise.all([
    admin.from("tenant_members").select("ativo").eq("tenant_id", d.tenantId).eq("user_id", user.id).maybeSingle(),
    admin.from("profiles").select("is_super_admin").eq("id", user.id).maybeSingle(),
  ]);
  if (!profile?.is_super_admin && (!member || member.ativo === false)) {
    return NextResponse.json({ error: "Sem permissão." }, { status: 403 });
  }

  const { data: settings } = await admin
    .from("automation_settings")
    .select("meta_capi_enabled, meta_capi_pixel_id, meta_capi_access_token")
    .eq("tenant_id", d.tenantId)
    .maybeSingle();

  if (!settings?.meta_capi_enabled || !settings.meta_capi_pixel_id || !settings.meta_capi_access_token) {
    return NextResponse.json(
      { error: "Meta CAPI não configurada neste workspace (Pixel ID e Access Token necessários)." },
      { status: 400 }
    );
  }

  const userData: Record<string, unknown> = {};
  if (d.email) userData.em = [sha256Norm(d.email)];
  if (d.phone) {
    const digits = d.phone.replace(/\D/g, "");
    if (digits.length >= 8) userData.ph = [sha256Norm(digits)];
  }
  if (d.firstName) userData.fn = [sha256Norm(d.firstName)];
  if (d.lastName) userData.ln = [sha256Norm(d.lastName)];
  if (d.fbc) userData.fbc = d.fbc;
  if (d.fbp) userData.fbp = d.fbp;

  const eventId = d.eventId || `fwk_${crypto.randomUUID()}`;
  const payload = {
    data: [
      {
        event_name: d.eventName,
        event_time: Math.floor(Date.now() / 1000),
        event_id: eventId,
        action_source: "website",
        ...(d.sourceUrl ? { event_source_url: d.sourceUrl } : {}),
        user_data: userData,
        ...(typeof d.value === "number"
          ? { custom_data: { value: d.value, currency: d.currency.toUpperCase() } }
          : {}),
      },
    ],
  };

  const pixelId = encodeURIComponent(String(settings.meta_capi_pixel_id).trim());
  const token = String(settings.meta_capi_access_token).trim();

  const metaRes = await fetch(
    `https://graph.facebook.com/v21.0/${pixelId}/events?access_token=${encodeURIComponent(token)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    }
  ).catch(() => null);

  if (!metaRes || !metaRes.ok) {
    const errText = metaRes ? await metaRes.text().catch(() => "") : "";
    return NextResponse.json(
      { error: "Falha ao enviar evento para Meta Conversions API.", detail: errText.slice(0, 160) },
      { status: 502 }
    );
  }

  const metaJson = (await metaRes.json().catch(() => ({}))) as { events_received?: number };
  return NextResponse.json({ ok: true, eventId, eventsReceived: metaJson.events_received ?? 1 });
}
