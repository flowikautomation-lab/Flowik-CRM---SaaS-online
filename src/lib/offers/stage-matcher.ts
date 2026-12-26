import { normalizeEventName } from "@/lib/offers/funnel-metrics";

export interface MatchableOfferStage {
  id: string;
  nome: string;
  event_name: string;
  url_match?: string | null;
  ordem: number;
  is_conversao: boolean;
}

export function extractPagePath(pageUrl: string | null | undefined): string {
  const raw = String(pageUrl || "").trim();
  if (!raw) return "/";
  try {
    const parsed = new URL(raw);
    return parsed.pathname || "/";
  } catch {
    if (raw.startsWith("/")) return raw.split("?")[0].split("#")[0] || "/";
    return "/";
  }
}

export function matchesUrlPattern(
  pageUrl: string | null | undefined,
  urlMatchRaw: string | null | undefined
): boolean {
  const patternStr = String(urlMatchRaw || "").trim();
  if (!patternStr || !pageUrl) return false;

  const lowerFull = pageUrl.toLowerCase();
  const pathOnly = extractPagePath(pageUrl).toLowerCase().replace(/\/+$/, "") || "/";

  const tokens = patternStr
    .split(",")
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);

  for (const token of tokens) {
    // Exact root match ("/") must NOT accidentally match "/features" or "/pricing"
    if (token === "/") {
      if (pathOnly === "/") return true;
      continue;
    }
    const cleanToken = token.replace(/\/+$/, "");
    if (cleanToken.startsWith("/")) {
      if (pathOnly === cleanToken || pathOnly.startsWith(`${cleanToken}/`)) return true;
      if (pathOnly.includes(cleanToken)) return true;
    } else if (lowerFull.includes(cleanToken)) {
      return true;
    }
  }
  return false;
}

const SEMANTIC_STAGE_RULES: Array<{
  urlHints: string[];
  eventHints: string[];
  stageHints: string[];
  requireConversion?: boolean;
}> = [
  {
    urlHints: ["/obrigado", "/thank", "/assinatura-ativa", "/sucesso", "/confirmado", "/success"],
    eventHints: ["purchase", "compra", "paid", "order_completed", "subscribed"],
    stageHints: ["comprou", "compra", "purchase", "obrigado", "conversao", "assinou", "pago"],
    requireConversion: true,
  },
  {
    urlHints: ["/checkout", "/pagamento", "/carrinho", "/cart", "/pay", "/billing"],
    eventHints: ["initiate_checkout", "begin_checkout", "checkout", "add_payment_info"],
    stageHints: ["checkout", "pagamento", "carrinho"],
  },
  {
    urlHints: ["/contato", "/contact", "/cadastro", "/register", "/orcamento", "/lead", "/formulario"],
    eventHints: ["lead_form", "form_submit", "submit_form", "generate_lead", "lead"],
    stageHints: ["form", "lead", "contato", "cadastr", "orcamento"],
  },
  {
    urlHints: ["/oferta", "/offer", "/pricing", "/planos", "/preco", "/precos", "/features", "/funcionalidades", "/produto", "/servico"],
    eventHints: ["view_offer", "view_pricing", "view_item", "view_plans"],
    stageHints: ["oferta", "offer", "plano", "pricing", "funcionalidade", "servico", "produto"],
  },
  {
    urlHints: ["/vsl", "/video", "/aula", "/webinar", "/apresentacao", "/demo", "/ai"],
    eventHints: ["view_vsl", "video_start", "video_play", "watch_video"],
    stageHints: ["vsl", "video", "aula", "demo", "apresenta", "inicio", "visita"],
  },
];

/**
 * Matches an incoming tracking event against the offer's stages in 3 layers:
 * 1) Exact normalized event_name
 * 2) Comma-separated url_match rules (with exact "/" root safety)
 * 3) Semantic auto-mapping for standard institutional, SaaS, VSL & e-commerce URLs
 */
export function matchOfferStage(
  stages: MatchableOfferStage[],
  normalizedEvent: string,
  pageUrl: string | null | undefined
): MatchableOfferStage | null {
  if (!stages.length) return null;

  // 1. Exact event_name match
  const exact = stages.find(
    (s) => normalizeEventName(s.event_name) === normalizedEvent
  );
  if (exact) return exact;

  // 2. Explicit URL pattern match (comma-separated, root "/" exact)
  if (pageUrl) {
    const byUrl = stages.find((s) => matchesUrlPattern(pageUrl, s.url_match));
    if (byUrl) return byUrl;
  }

  // 3. Semantic auto-detection for page views, forms, checkouts and purchases
  const isTrackableNav =
    normalizedEvent === "page_view" ||
    normalizedEvent === "lead_form" ||
    normalizedEvent === "form_submit" ||
    normalizedEvent === "initiate_checkout" ||
    normalizedEvent === "purchase";
  if (!isTrackableNav) return null;

  const pathOnly = extractPagePath(pageUrl).toLowerCase();
  const normStageText = (s: MatchableOfferStage) =>
    `${s.nome} ${s.event_name}`
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();

  for (const rule of SEMANTIC_STAGE_RULES) {
    const hitEvent = rule.eventHints.includes(normalizedEvent);
    const hitUrl = pathOnly && rule.urlHints.some((hint) => pathOnly.includes(hint));
    if (!hitEvent && !hitUrl) continue;

    const matched = stages.find((st) => {
      if (rule.requireConversion && st.is_conversao) return true;
      const txt = normStageText(st);
      return rule.stageHints.some((hint) => txt.includes(hint));
    });
    if (matched) return matched;
  }

  return null;
}
