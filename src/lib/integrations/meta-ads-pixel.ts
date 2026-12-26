import crypto from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchMetaAdPixels, type MetaAdPixel } from "@/lib/integrations/meta-oauth";

const DEFAULT_OFFER_STAGES = [
  { nome: "Viu a VSL", cor: "#6366F1", icone: "PlayCircle", event_name: "view_vsl", ordem: 0, is_conversao: false },
  { nome: "Viu a Oferta", cor: "#3B82F6", icone: "Eye", event_name: "view_offer", ordem: 1, is_conversao: false },
  { nome: "Preencheu Formulário", cor: "#F59E0B", icone: "FileText", event_name: "submit_form", ordem: 2, is_conversao: false },
  { nome: "Checkout", cor: "#EC4899", icone: "ShoppingCart", event_name: "initiate_checkout", ordem: 3, is_conversao: false },
  { nome: "Comprou", cor: "#10B981", icone: "CheckCircle2", event_name: "purchase", ordem: 4, is_conversao: true },
];

export function selectPrimaryMetaPixel(pixels: MetaAdPixel[]): MetaAdPixel | null {
  if (!Array.isArray(pixels) || pixels.length === 0) return null;
  const available = pixels.find((p) => !p.isUnavailable);
  return available ?? pixels[0] ?? null;
}

/**
 * Automatically detects available Meta Pixels for the connected Ad Account,
 * updates any existing tenant offers missing a pixel ID, and creates a default
 * offer with the 5 standard funnel stages when the tenant has zero offers.
 */
export async function autoProvisionMetaPixelAndOffer(params: {
  admin: SupabaseClient;
  tenantId: string;
  adAccountId: string;
  accessToken: string;
}): Promise<{ pixels: MetaAdPixel[]; primaryPixel: MetaAdPixel | null; createdDefaultOffer: boolean }> {
  const { admin, tenantId, adAccountId, accessToken } = params;

  const pixels = await fetchMetaAdPixels(adAccountId, accessToken).catch(() => []);
  const primaryPixel = selectPrimaryMetaPixel(pixels);

  const { data: existingOffers } = await admin
    .from("offers")
    .select("id, meta_pixel_id")
    .eq("tenant_id", tenantId);

  let createdDefaultOffer = false;

  if (!existingOffers || existingOffers.length === 0) {
    const { data: created } = await admin
      .from("offers")
      .insert({
        tenant_id: tenantId,
        nome: "Oferta Principal Meta Ads",
        descricao: "Criada automaticamente ao conectar sua conta Meta Ads.",
        ativo: true,
        meta_pixel_id: primaryPixel?.id ?? null,
        meta_pixel_name: primaryPixel?.name ?? null,
      })
      .select("id")
      .maybeSingle();

    if (created?.id) {
      createdDefaultOffer = true;
      await admin.from("offer_stages").insert(
        DEFAULT_OFFER_STAGES.map((st) => ({
          tenant_id: tenantId,
          offer_id: created.id,
          ...st,
        }))
      );
    }
  } else if (primaryPixel) {
    const missingIds = existingOffers
      .filter((o) => !o.meta_pixel_id)
      .map((o) => o.id as string);
    if (missingIds.length > 0) {
      await admin
        .from("offers")
        .update({
          meta_pixel_id: primaryPixel.id,
          meta_pixel_name: primaryPixel.name,
        })
        .eq("tenant_id", tenantId)
        .in("id", missingIds);
    }
  }

  return { pixels, primaryPixel, createdDefaultOffer };
}

function sha256Lower(value: string): string {
  return crypto.createHash("sha256").update(value.trim().toLowerCase()).digest("hex");
}

export function mapOfferEventToMetaCapiName(eventName: string): string | null {
  const norm = String(eventName || "").trim().toLowerCase();
  if (norm === "page_view" || norm === "pageview") return "PageView";
  if (norm === "view_vsl" || norm === "view_offer" || norm === "view_content") return "ViewContent";
  if (norm === "submit_form" || norm === "lead") return "Lead";
  if (norm === "initiate_checkout" || norm === "checkout") return "InitiateCheckout";
  if (norm === "purchase" || norm === "comprou") return "Purchase";
  return null;
}

/**
 * Best-effort server-side forwarding to Meta Conversions API (CAPI) using the
 * automatically detected Pixel ID and encrypted Meta Ads access token.
 */
export async function forwardEventToMetaCapi(params: {
  pixelId: string;
  accessToken: string;
  eventName: string;
  eventId: string;
  pageUrl?: string | null;
  email?: string | null;
  phone?: string | null;
  fbclid?: string | null;
  clientIp?: string | null;
  userAgent?: string | null;
}): Promise<boolean> {
  if (process.env.NODE_ENV === "test") return true;
  const capiEvent = mapOfferEventToMetaCapiName(params.eventName);
  if (!capiEvent || !params.pixelId || !params.accessToken) return false;

  const userData: Record<string, unknown> = {};
  if (params.email) userData.em = [sha256Lower(params.email)];
  if (params.phone) {
    const digits = params.phone.replace(/\D/g, "");
    if (digits.length >= 8) userData.ph = [sha256Lower(digits)];
  }
  if (params.fbclid) {
    userData.fbc = `fb.1.${Math.floor(Date.now() / 1000)}.${params.fbclid}`;
  }
  if (params.clientIp && params.clientIp !== "unknown") {
    userData.client_ip_address = params.clientIp;
  }
  if (params.userAgent) {
    userData.client_user_agent = params.userAgent;
  }

  const body = {
    data: [
      {
        event_name: capiEvent,
        event_time: Math.floor(Date.now() / 1000),
        event_id: params.eventId,
        action_source: "website",
        event_source_url: params.pageUrl || undefined,
        user_data: userData,
      },
    ],
  };

  try {
    const res = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(params.pixelId)}/events?access_token=${encodeURIComponent(params.accessToken)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(5000),
      }
    );
    return res.ok;
  } catch {
    return false;
  }
}
