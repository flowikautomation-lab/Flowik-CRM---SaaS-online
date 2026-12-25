import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  extractMetaCommentEvents,
  matchesSocialRule,
} from "../src/lib/social/meta-automations";
import { INTEGRATION_PLAN_ACCESS, TRIAL_ALLOWED_INTEGRATIONS } from "../config/access";
import { CHANNEL_KEYS, CHANNEL_CATALOG } from "../src/lib/integrations/channels";

describe("Migration 202612250004 — RLS, tables & constraints", () => {
  const mig = fs.readFileSync(
    path.resolve("supabase/migrations/202612250004_offers_ai_outreach_social_gbp_voice.sql"),
    "utf8"
  );

  it("adds opt-in AI outreach columns to offers/offer_sessions and data_nascimento to contacts", () => {
    expect(mig).toContain("auto_ai_outreach_enabled");
    expect(mig).toContain("auto_ai_outreach_stage_id");
    expect(mig).toContain("auto_ai_outreach_prompt");
    expect(mig).toContain("auto_outreach_sent_at");
    expect(mig).toContain("ADD COLUMN IF NOT EXISTS data_nascimento date");
  });

  it("enforces ENABLE + FORCE ROW LEVEL SECURITY on all 5 new tables", () => {
    for (const table of [
      "social_automation_rules",
      "social_automation_logs",
      "google_business_profiles",
      "google_business_reviews",
      "assistant_audio_logs",
    ]) {
      expect(mig).toContain(`CREATE TABLE IF NOT EXISTS public.${table}`);
      expect(mig).toContain(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;`);
      expect(mig).toContain(`ALTER TABLE public.${table} FORCE ROW LEVEL SECURITY;`);
    }
    expect(mig).toContain("'google_business'::text");
    expect(mig).toContain("'automacoes-sociais'");
  });
});

describe("Meta Social Automations comment parser & rule matcher", () => {
  it("extracts Instagram comment webhook events accurately", () => {
    const events = extractMetaCommentEvents("instagram_direct", {
      entry: [
        {
          changes: [
            {
              field: "comments",
              value: {
                id: "ig_c1",
                text: "QUERO saber o preço!",
                from: { id: "u1", username: "maria_silva" },
                media: { id: "post_123", caption: "Lançamento Flowik" },
              },
            },
          ],
        },
      ],
    });
    expect(events).toHaveLength(1);
    expect(events[0].platform).toBe("instagram");
    expect(events[0].commentId).toBe("ig_c1");
    expect(events[0].postId).toBe("post_123");
    expect(events[0].authorName).toBe("maria_silva");
  });

  it("extracts Facebook feed comment webhook events accurately", () => {
    const events = extractMetaCommentEvents("facebook_messenger", {
      entry: [
        {
          changes: [
            {
              field: "feed",
              value: {
                item: "comment",
                verb: "add",
                comment_id: "fb_c1",
                post_id: "fb_post_9",
                message: "Gostaria de orçamento",
                from: { id: "u2", name: "João Pedro" },
              },
            },
          ],
        },
      ],
    });
    expect(events).toHaveLength(1);
    expect(events[0].platform).toBe("facebook");
    expect(events[0].commentId).toBe("fb_c1");
    expect(events[0].postId).toBe("fb_post_9");
  });

  it("matches rules case/accent-insensitively and enforces post scope", () => {
    const event = {
      platform: "instagram" as const,
      commentId: "c1",
      postId: "post_123",
      authorId: "u1",
      authorName: "Ana",
      text: "Quero um ORÇAMENTO agora",
      postCaption: null,
    };

    expect(
      matchesSocialRule(
        {
          ativo: true,
          plataforma: "instagram",
          tipo: "comment_to_dm",
          escopo_posts: "all",
          post_ids: [],
          palavras_chave: ["orcamento"],
        },
        event
      )
    ).toBe(true);

    expect(
      matchesSocialRule(
        {
          ativo: true,
          plataforma: "instagram",
          tipo: "comment_to_dm",
          escopo_posts: "specific",
          post_ids: ["other_post"],
          palavras_chave: ["orcamento"],
        },
        event
      )
    ).toBe(false);

    expect(
      matchesSocialRule(
        {
          ativo: false,
          plataforma: "instagram",
          tipo: "comment_to_dm",
          escopo_posts: "all",
          post_ids: [],
          palavras_chave: ["orcamento"],
        },
        event
      )
    ).toBe(false);
  });
});

describe("Google Business Profile, Offers Opt-in, Conditional Nav & Assistant Voice", () => {
  it("registers google_business in access matrix and channels catalog", () => {
    expect(CHANNEL_KEYS).toContain("google_business");
    expect(CHANNEL_CATALOG.google_business.label).toBe("Google Meu Negócio");
    expect(INTEGRATION_PLAN_ACCESS.google_business.availability).toBe("active");
    expect(TRIAL_ALLOWED_INTEGRATIONS.has("google_business")).toBe(true);
  });

  it("wires conditional Automações Sociais menu item in AppLayout", () => {
    const appLayout = fs.readFileSync(
      path.resolve("CRM - FLOWIK Automation/frontend/src/components/layout/AppLayout.tsx"),
      "utf8"
    );
    expect(appLayout).toContain("hasSocialChannelConnected");
    expect(appLayout).toContain("flowik:integrations-changed");
    expect(appLayout).toContain("requiresSocialConnection");
  });

  it("wires Offers opt-in AI outreach, GBP panel, and Assistant voice transcription", () => {
    const offersPage = fs.readFileSync(
      path.resolve("CRM - FLOWIK Automation/frontend/src/pages/OfertasPage.tsx"),
      "utf8"
    );
    expect(offersPage).toContain("auto_ai_outreach_enabled");
    expect(offersPage).toContain("IA contatou");

    const assistantPage = fs.readFileSync(
      path.resolve("CRM - FLOWIK Automation/frontend/src/pages/OSIntelligencePage.tsx"),
      "utf8"
    );
    expect(assistantPage).toContain("MediaRecorder");
    expect(assistantPage).toContain("/api/assistant/transcribe");
    expect(assistantPage).toContain("Transcrevendo áudio...");

    const transcribeRoute = fs.readFileSync(
      path.resolve("src/app/api/assistant/transcribe/route.ts"),
      "utf8"
    );
    expect(transcribeRoute).toContain("assistant_audio_logs");
    expect(transcribeRoute).toContain("whisper-1");

    const gbpRoute = fs.readFileSync(
      path.resolve("src/app/api/integrations/google-business/reviews/reply/route.ts"),
      "utf8"
    );
    expect(gbpRoute).toContain("generate_draft");
    expect(gbpRoute).toContain("publish");
  });
});
