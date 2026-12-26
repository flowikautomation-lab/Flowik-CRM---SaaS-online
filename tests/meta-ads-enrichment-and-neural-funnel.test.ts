import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildAdOptimizationInsights,
  parseMetaCreative,
  parseMetaTargeting,
} from "@/lib/integrations/meta-ads-sync";

describe("Meta Ads Enrichment, Return Modal & Neural Funnel", () => {
  it("parses complete Meta audience targeting (age, gender, geo, interests, behaviors, custom vs lookalike, placements)", () => {
    const targeting = parseMetaTargeting({
      age_min: 25,
      age_max: 45,
      genders: [2],
      geo_locations: {
        countries: ["BR"],
        cities: [{ name: "Curitiba" }, { name: "São Paulo" }],
      },
      flexible_spec: [
        {
          interests: [{ name: "Empreendedorismo" }, { name: "Marketing digital" }],
          behaviors: [{ name: "Administradores de páginas do Facebook" }],
        },
      ],
      custom_audiences: [
        { name: "Visitantes 30d", subtype: "WEBSITE" },
        { name: "Lookalike 1% Compradores", subtype: "LOOKALIKE" },
      ],
      publisher_platforms: ["instagram", "facebook"],
      instagram_positions: ["stream", "reels"],
    });

    expect(targeting.ageMin).toBe(25);
    expect(targeting.ageMax).toBe(45);
    expect(targeting.genders).toEqual(["Feminino"]);
    expect(targeting.locations).toEqual(["BR", "Curitiba", "São Paulo"]);
    expect(targeting.interests).toContain("Empreendedorismo");
    expect(targeting.behaviors).toContain("Administradores de páginas do Facebook");
    expect(targeting.customAudiences).toEqual(["Visitantes 30d"]);
    expect(targeting.lookalikeAudiences).toEqual(["Lookalike 1% Compradores"]);
    expect(targeting.placements).toContain("reels");
  });

  it("parses Meta creative copy, destination URL, url_tags, and merged UTMs", () => {
    const creative = parseMetaCreative({
      id: "cr-123",
      call_to_action_type: "LEARN_MORE",
      url_tags: "utm_source=meta&utm_campaign={{campaign.name}}&ad_id={{ad.id}}",
      object_story_spec: {
        link_data: {
          name: "Automatize seu WhatsApp",
          message: "Responda leads em 3 segundos com IA.",
          description: "Teste grátis por 3 dias",
          link: "https://flowik.online/oferta?utm_medium=paid_social",
        },
      },
    });

    expect(creative.creativeId).toBe("cr-123");
    expect(creative.title).toBe("Automatize seu WhatsApp");
    expect(creative.body).toBe("Responda leads em 3 segundos com IA.");
    expect(creative.description).toBe("Teste grátis por 3 dias");
    expect(creative.cta).toBe("LEARN_MORE");
    expect(creative.destinationUrl).toBe(
      "https://flowik.online/oferta?utm_medium=paid_social"
    );
    expect(creative.utmParams.utm_source).toBe("meta");
    expect(creative.utmParams.utm_medium).toBe("paid_social");
    expect(creative.utmParams.ad_id).toBe("{{ad.id}}");
  });

  it("produces deterministic optimization insights crossing audience, creative, and funnel behavior", () => {
    const insights = buildAdOptimizationInsights(
      {
        creative_title: "CRM com IA para Clínicas",
        destination_url: "https://exemplo.com/pagina",
        utm_params: {},
        page_meta_tags: { title: "Página Institucional Genérica" },
        targeting: parseMetaTargeting({}),
        insights: {
          spend: 300,
          impressions: 2000,
          clicks: 12,
          ctr: 0.6,
          cpc: 25,
          cpm: 150,
          reach: 1800,
        },
      },
      { sessions: 20, conversions: 0 }
    );

    const ids = insights.map((i) => i.id);
    expect(ids).toContain("missing-utms");
    expect(ids).toContain("low-ctr");
    expect(ids).toContain("sessions-no-conversion");
    expect(ids).toContain("message-match");
    expect(ids).toContain("broad-targeting");
  });

  it("wires migration RLS, sync endpoint, heartbeat, ReturnModal, EnrichmentDrawer, and NeuralFunnelCanvas", () => {
    const root = process.cwd();
    const migration = fs.readFileSync(
      path.join(root, "supabase/migrations/202612260002_meta_ads_enrichment_and_presence.sql"),
      "utf8"
    );
    const syncRoute = fs.readFileSync(
      path.join(root, "src/app/api/integrations/meta-ads/sync/route.ts"),
      "utf8"
    );
    const pixelRoute = fs.readFileSync(
      path.join(root, "src/app/api/offers/pixel.js/route.ts"),
      "utf8"
    );
    const eventsRoute = fs.readFileSync(
      path.join(root, "src/app/api/offers/events/route.ts"),
      "utf8"
    );
    const ofertasPage = fs.readFileSync(
      path.join(root, "CRM - FLOWIK Automation/frontend/src/pages/OfertasPage.tsx"),
      "utf8"
    );
    const neuralCanvas = fs.readFileSync(
      path.join(root, "CRM - FLOWIK Automation/frontend/src/components/offers/NeuralFunnelCanvas.tsx"),
      "utf8"
    );

    expect(migration).toContain("ENABLE ROW LEVEL SECURITY");
    expect(migration).toContain("FORCE ROW LEVEL SECURITY");
    expect(migration).toContain("supabase_realtime");
    expect(syncRoute).toContain("syncMetaAdsCatalogForOrg");
    expect(pixelRoute).toContain("send('heartbeat')");
    expect(eventsRoute).toContain('normalizedEvent === "heartbeat"');
    expect(ofertasPage).toContain("MetaAdsReturnModal");
    expect(ofertasPage).toContain("AdEnrichmentDrawer");
    expect(ofertasPage).toContain("NeuralFunnelCanvas");
    expect(ofertasPage).toContain("/api/integrations/meta-ads/sync");
    expect(neuralCanvas).toContain("ao vivo");
  });
});
