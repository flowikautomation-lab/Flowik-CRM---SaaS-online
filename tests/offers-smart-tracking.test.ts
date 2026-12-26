import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  extractPagePath,
  matchesUrlPattern,
  matchOfferStage,
  type MatchableOfferStage,
} from "@/lib/offers/stage-matcher";

const saasStages: MatchableOfferStage[] = [
  { id: "s1", nome: "Página inicial", event_name: "page_home", url_match: "/", ordem: 0, is_conversao: false },
  { id: "s2", nome: "Funcionalidades", event_name: "view_features", url_match: "/features, /funcionalidades, /ai", ordem: 1, is_conversao: false },
  { id: "s3", nome: "Planos e oferta", event_name: "view_offer", url_match: "/pricing, /planos", ordem: 2, is_conversao: false },
  { id: "s4", nome: "Checkout", event_name: "initiate_checkout", url_match: "/checkout", ordem: 3, is_conversao: false },
  { id: "s5", nome: "Comprou", event_name: "purchase", url_match: "/assinatura-ativa, /obrigado", ordem: 4, is_conversao: true },
];

const legacyBlankUrlStages: MatchableOfferStage[] = [
  { id: "l1", nome: "Viu a VSL", event_name: "view_vsl", url_match: "", ordem: 0, is_conversao: false },
  { id: "l2", nome: "Viu a Oferta", event_name: "view_offer", url_match: "", ordem: 1, is_conversao: false },
  { id: "l3", nome: "Preencheu o Formulário", event_name: "lead_form", url_match: "", ordem: 2, is_conversao: false },
  { id: "l4", nome: "Checkout", event_name: "initiate_checkout", url_match: "", ordem: 3, is_conversao: false },
  { id: "l5", nome: "Comprou", event_name: "purchase", url_match: "", ordem: 4, is_conversao: true },
];

describe("Smart Offer Stage Matching (All Website Types)", () => {
  it("extracts paths safely from full URLs and relative paths", () => {
    expect(extractPagePath("https://flowik.online/pricing?utm_source=meta")).toBe("/pricing");
    expect(extractPagePath("https://flowik.online/")).toBe("/");
    expect(extractPagePath("/features#demo")).toBe("/features");
  });

  it("matches root '/' strictly without swallowing subpages", () => {
    expect(matchesUrlPattern("https://flowik.online/", "/")).toBe(true);
    expect(matchesUrlPattern("https://flowik.online/features", "/")).toBe(false);
    expect(matchesUrlPattern("https://flowik.online/features", "/features, /funcionalidades")).toBe(true);
    expect(matchesUrlPattern("https://flowik.online/planos", "/pricing, /planos")).toBe(true);
  });

  it("maps real SaaS and institutional page visits accurately via url_match", () => {
    expect(matchOfferStage(saasStages, "page_view", "https://flowik.online/")?.id).toBe("s1");
    expect(matchOfferStage(saasStages, "page_view", "https://flowik.online/features")?.id).toBe("s2");
    expect(matchOfferStage(saasStages, "page_view", "https://flowik.online/pricing")?.id).toBe("s3");
    expect(matchOfferStage(saasStages, "page_view", "https://flowik.online/checkout?plan=pro")?.id).toBe("s4");
    expect(matchOfferStage(saasStages, "page_view", "https://flowik.online/assinatura-ativa")?.id).toBe("s5");
  });

  it("auto-maps legacy offers with blank url_match using semantic URL detection", () => {
    expect(matchOfferStage(legacyBlankUrlStages, "page_view", "https://flowik.online/pricing")?.id).toBe("l2");
    expect(matchOfferStage(legacyBlankUrlStages, "page_view", "https://flowik.online/features")?.id).toBe("l2");
    expect(matchOfferStage(legacyBlankUrlStages, "page_view", "https://flowik.online/ai")?.id).toBe("l1");
    expect(matchOfferStage(legacyBlankUrlStages, "lead_form", "https://flowik.online/contato")?.id).toBe("l3");
    expect(matchOfferStage(legacyBlankUrlStages, "page_view", "https://flowik.online/checkout")?.id).toBe("l4");
    expect(matchOfferStage(legacyBlankUrlStages, "page_view", "https://flowik.online/obrigado")?.id).toBe("l5");
  });

  it("upgrades pixel.js to auto-track page_path, page_title, scroll_depth, cta_click, lead_form, and page_exit", () => {
    const pixelSrc = fs.readFileSync(path.resolve("src/app/api/offers/pixel.js/route.ts"), "utf8");
    expect(pixelSrc).toContain("page_path");
    expect(pixelSrc).toContain("page_title");
    expect(pixelSrc).toContain("scroll_depth");
    expect(pixelSrc).toContain("cta_click");
    expect(pixelSrc).toContain("lead_form");
    expect(pixelSrc).toContain("page_exit");
    expect(pixelSrc).toContain("card|cartao|cvv");
  });

  it("uses real SVG brand logos in ChannelsShowcaseSection with top-aligned circles", () => {
    const channelsSrc = fs.readFileSync(
      path.resolve("src/components/landing/ChannelsShowcaseSection.tsx"),
      "utf8"
    );
    expect(channelsSrc).toContain("renderLogo");
    expect(channelsSrc).toContain("items-start justify-center");
    expect(channelsSrc).not.toContain("MessageCircle");
    expect(channelsSrc).not.toContain("Share2");
    expect(channelsSrc).not.toContain("MapPin");
    expect(channelsSrc).toContain("#25D366");
    expect(channelsSrc).toContain("#1877F2");
    expect(channelsSrc).toContain("#0081FB");
    expect(channelsSrc).toContain("#229ED9");
    expect(channelsSrc).toContain("#EA4335");
  });
});
