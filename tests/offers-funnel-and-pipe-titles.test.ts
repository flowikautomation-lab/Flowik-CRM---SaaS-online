import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  computeOfferFunnelMetrics,
  normalizeEventName,
} from "../src/lib/offers/funnel-metrics";

describe("Pipe titles in routes & metadata", () => {
  it("uses '|' instead of em-dash '—' in page titles", () => {
    const files = [
      "CRM - FLOWIK Automation/frontend/index.html",
      "src/app/layout.tsx",
      "src/app/ai/page.tsx",
      "src/app/privacidade-extensoes/page.tsx",
    ];
    for (const rel of files) {
      const content = fs.readFileSync(path.resolve(rel), "utf8");
      expect(content, `${rel} should not contain em-dash in title`).not.toContain("FLOWIK CRM —");
      expect(content, `${rel} should not contain em-dash in AI title`).not.toContain(
        "AI-Integrated CRM —"
      );
      expect(content, `${rel} should not contain em-dash in extensions privacy title`).not.toContain(
        "Extensões — Flowik CRM"
      );
    }

    const appLayout = fs.readFileSync(
      path.resolve("CRM - FLOWIK Automation/frontend/src/components/layout/AppLayout.tsx"),
      "utf8"
    );
    expect(appLayout).toContain("`${currentModuleTitle} | FLOWIK CRM`");
  });
});

describe("Offers Meta Ads funnel metrics", () => {
  it("normalizes event names consistently", () => {
    expect(normalizeEventName("Viu a Oferta!")).toBe("viu_a_oferta");
    expect(normalizeEventName("  Initiate   Checkout  ")).toBe("initiate_checkout");
    expect(normalizeEventName("Comprou-2026")).toBe("comprou_2026");
  });

  it("computes reached, current, advance rate, drop-off rate, and attribution accurately", () => {
    const stages = [
      { id: "s1", nome: "Viu a VSL", cor: "#6366F1", icone: "PlayCircle", event_name: "view_vsl", ordem: 0, is_conversao: false },
      { id: "s2", nome: "Checkout", cor: "#EC4899", icone: "ShoppingCart", event_name: "checkout", ordem: 1, is_conversao: false },
      { id: "s3", nome: "Comprou", cor: "#10B981", icone: "CheckCircle2", event_name: "purchase", ordem: 2, is_conversao: true },
    ];
    const sessions = [
      { id: "u1", current_stage_id: "s1", reached_stage_ids: ["s1"], converted_at: null, campaign_id: "C1", ad_id: "A1", utm_source: "meta" },
      { id: "u2", current_stage_id: "s1", reached_stage_ids: ["s1"], converted_at: null, campaign_id: "C1", ad_id: "A1", utm_source: "meta" },
      { id: "u3", current_stage_id: "s2", reached_stage_ids: ["s1", "s2"], converted_at: null, campaign_id: "C1", ad_id: "A2", utm_source: "meta" },
      { id: "u4", current_stage_id: "s3", reached_stage_ids: ["s1", "s2", "s3"], converted_at: "2026-12-25T12:00:00Z", campaign_id: "C1", ad_id: "A2", utm_source: "meta" },
    ];

    const result = computeOfferFunnelMetrics(stages, sessions);
    expect(result.totalSessions).toBe(4);
    expect(result.totalConversions).toBe(1);
    expect(result.overallConversionRate).toBe(25);

    expect(result.stages[0].reachedCount).toBe(4);
    expect(result.stages[0].currentCount).toBe(2);
    expect(result.stages[1].reachedCount).toBe(2);
    expect(result.stages[1].advanceRate).toBe(50);
    expect(result.stages[1].dropoffCount).toBe(2);
    expect(result.stages[1].dropoffRate).toBe(50);
    expect(result.stages[2].reachedCount).toBe(1);
    expect(result.stages[2].advanceRate).toBe(50);
    expect(result.stages[2].overallRate).toBe(25);

    expect(result.attributionBreakdown).toHaveLength(2);
    const ad2 = result.attributionBreakdown.find((r) => r.ad === "A2");
    expect(ad2?.sessions).toBe(2);
    expect(ad2?.conversions).toBe(1);
    expect(ad2?.conversionRate).toBe(50);
  });
});

describe("Offers security, migration, API, and frontend wiring", () => {
  it("enforces FORCE RLS and Realtime in the offers migration", () => {
    const mig = fs.readFileSync(
      path.resolve("supabase/migrations/202612250003_offers_meta_ads_funnel_tracker.sql"),
      "utf8"
    );
    for (const table of ["offers", "offer_stages", "offer_sessions", "offer_events"]) {
      expect(mig).toContain(`CREATE TABLE IF NOT EXISTS public.${table}`);
      expect(mig).toContain(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;`);
      expect(mig).toContain(`ALTER TABLE public.${table} FORCE ROW LEVEL SECURITY;`);
    }
    expect(mig).toContain("ALTER PUBLICATION supabase_realtime ADD TABLE public.offer_sessions;");
    expect(mig).toContain("ALTER PUBLICATION supabase_realtime ADD TABLE public.offer_events;");
    expect(mig).toContain("public.is_member(tenant_id)");
  });

  it("exempts public offer endpoints from CSRF and applies CORS headers in proxy.ts", () => {
    const proxy = fs.readFileSync(path.resolve("src/proxy.ts"), "utf8");
    expect(proxy).toContain('pathname === "/api/offers/events"');
    expect(proxy).toContain('pathname === "/api/offers/pixel.js"');
    expect(proxy).toContain("Cross-Origin-Resource-Policy");
  });

  it("validates tracking key and handles sendBeacon/CORS in events and pixel routes", () => {
    const eventsRoute = fs.readFileSync(
      path.resolve("src/app/api/offers/events/route.ts"),
      "utf8"
    );
    expect(eventsRoute).toContain("TRACKING_KEY_REGEX");
    expect(eventsRoute).toContain("x-offer-key");
    expect(eventsRoute).toContain("checkRateLimit");

    const pixelRoute = fs.readFileSync(
      path.resolve("src/app/api/offers/pixel.js/route.ts"),
      "utf8"
    );
    expect(pixelRoute).toContain("window.flowikTrack");
    expect(pixelRoute).toContain("window.flowikIdentify");
    expect(pixelRoute).toContain("fbclid");
  });

  it("wires drag-and-drop builder and Supabase Realtime inside OfertasPage.tsx", () => {
    const page = fs.readFileSync(
      path.resolve("CRM - FLOWIK Automation/frontend/src/pages/OfertasPage.tsx"),
      "utf8"
    );
    expect(page).toContain("DndContext");
    expect(page).toContain("SortableContext");
    expect(page).toContain("postgres_changes");
    expect(page).toContain("offer_sessions");
    expect(page).toContain("offer_events");
    expect(page).toContain("/api/offers/pixel.js?key=");
  });
});
