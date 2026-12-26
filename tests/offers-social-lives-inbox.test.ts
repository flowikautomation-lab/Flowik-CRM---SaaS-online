import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseMetaAdPixelsResponse } from "@/lib/integrations/meta-oauth";
import {
  mapOfferEventToMetaCapiName,
  selectPrimaryMetaPixel,
} from "@/lib/integrations/meta-ads-pixel";
import {
  appendConfiguredLink,
  extractMetaCommentEvents,
  extractMetaDirectMessages,
  extractMetaFollowerEvents,
  matchesSocialRule,
  splitSocialMessages,
} from "@/lib/social/meta-automations";

const ROOT = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");

describe("Migration 202612260003 — Social Lives, Followers, AI Inbox, Birthdays & Pixel", () => {
  it("expands social_automation_rules, messages, reminders, and offers schemas cleanly", () => {
    const mig = read(
      "supabase/migrations/202612260003_social_lives_followers_inbox_and_pixel.sql"
    );
    expect(mig).toContain("'live_keyword_dm'");
    expect(mig).toContain("'new_follower_dm'");
    expect(mig).toContain("'social_inbox_ai'");
    expect(mig).toContain("ADD COLUMN IF NOT EXISTS link_url text");
    expect(mig).toContain("ADD COLUMN IF NOT EXISTS mensagens_picadas boolean");
    expect(mig).toContain("ADD COLUMN IF NOT EXISTS usar_ia boolean");
    expect(mig).toContain("ADD COLUMN IF NOT EXISTS canal text");
    expect(mig).toContain("ADD COLUMN IF NOT EXISTS origem_evento text");
    expect(mig).toContain("'aniversario'");
    expect(mig).toContain("ADD COLUMN IF NOT EXISTS meta_pixel_id text");
  });
});

describe("Meta Pixel auto-provisioning & CAPI mapping", () => {
  it("parses ad pixels and picks the first available pixel", () => {
    const pixels = parseMetaAdPixelsResponse({
      data: [
        { id: "111", name: "Pixel Antigo", is_unavailable: true },
        { id: "222", name: "Pixel Principal Flowik", is_unavailable: false, last_fired_time: "2026-12-26T12:00:00Z" },
      ],
    });
    expect(pixels).toHaveLength(2);
    expect(selectPrimaryMetaPixel(pixels)?.id).toBe("222");
    expect(selectPrimaryMetaPixel([])).toBeNull();
  });

  it("maps offer events to Meta CAPI event names", () => {
    expect(mapOfferEventToMetaCapiName("page_view")).toBe("PageView");
    expect(mapOfferEventToMetaCapiName("view_vsl")).toBe("ViewContent");
    expect(mapOfferEventToMetaCapiName("submit_form")).toBe("Lead");
    expect(mapOfferEventToMetaCapiName("initiate_checkout")).toBe("InitiateCheckout");
    expect(mapOfferEventToMetaCapiName("purchase")).toBe("Purchase");
    expect(mapOfferEventToMetaCapiName("heartbeat")).toBeNull();
  });
});

describe("Social Lives, Followers, Configurable Link & Split Messages", () => {
  it("appends configured link without duplication", () => {
    expect(
      appendConfiguredLink("Confira os detalhes", "https://flowik.online/oferta", "Link")
    ).toBe("Confira os detalhes\n\nLink: https://flowik.online/oferta");

    expect(
      appendConfiguredLink(
        "Acesse https://flowik.online/oferta agora",
        "https://flowik.online/oferta",
        "Link"
      )
    ).toBe("Acesse https://flowik.online/oferta agora");
  });

  it("splits social replies into bubbles only when split is enabled", () => {
    const text = "Oi, tudo bem?\n\nSegue o link da oferta:\nhttps://flowik.online";
    expect(splitSocialMessages(text, false)).toHaveLength(1);
    expect(splitSocialMessages(text, true)).toHaveLength(2);
  });

  it("extracts Facebook Live video comments and matches live_keyword_dm rules", () => {
    const fbLiveEvents = extractMetaCommentEvents("facebook_messenger", {
      entry: [
        {
          changes: [
            {
              field: "live_videos",
              value: {
                comment_id: "fb-live-c1",
                video_id: "vid-999",
                message: "EU QUERO acesso!",
                from: { id: "u9", name: "Carlos" },
              },
            },
          ],
        },
      ],
    });
    expect(fbLiveEvents).toHaveLength(1);
    expect(fbLiveEvents[0].isLiveComment).toBe(true);
    expect(
      matchesSocialRule(
        {
          ativo: true,
          plataforma: "facebook",
          tipo: "live_keyword_dm",
          escopo_posts: "all",
          post_ids: [],
          palavras_chave: ["eu quero"],
        },
        fbLiveEvents[0]
      )
    ).toBe(true);

    // Non-live comment must NOT trigger live_keyword_dm
    expect(
      matchesSocialRule(
        {
          ativo: true,
          plataforma: "facebook",
          tipo: "live_keyword_dm",
          escopo_posts: "all",
          post_ids: [],
          palavras_chave: ["eu quero"],
        },
        { ...fbLiveEvents[0], isLiveComment: false }
      )
    ).toBe(false);
  });

  it("extracts inbound Direct/Messenger messages (ignoring echo) and follower events", () => {
    const dms = extractMetaDirectMessages("instagram_direct", {
      entry: [
        {
          messaging: [
            {
              sender: { id: "ig-user-1" },
              timestamp: 1798300000000,
              message: { mid: "m1", text: "Olá, qual o preço?" },
            },
            {
              sender: { id: "ig-self" },
              timestamp: 1798300001000,
              message: { mid: "m2", text: "Eco", is_echo: true },
            },
          ],
        },
      ],
    });
    expect(dms).toHaveLength(1);
    expect(dms[0].senderId).toBe("ig-user-1");
    expect(dms[0].text).toBe("Olá, qual o preço?");

    const followers = extractMetaFollowerEvents("instagram_direct", {
      entry: [
        {
          changes: [
            {
              field: "follows",
              value: { follower_id: "f-42", username: "joana_silva" },
            },
          ],
        },
      ],
    });
    expect(followers).toHaveLength(1);
    expect(followers[0].followerId).toBe("f-42");
    expect(followers[0].followerName).toBe("joana_silva");
  });
});

describe("Frontend wiring across Ofertas, Lembretes, Automações Sociais & Inbox", () => {
  it("simplifies Ofertas Instalação tab and adds OffersGuidedWalkthrough", () => {
    const ofertas = read("CRM - FLOWIK Automation/frontend/src/pages/OfertasPage.tsx");
    expect(ofertas).toContain("OffersGuidedWalkthrough");
    expect(ofertas).toContain("1. Conectar sua Landing Page");
    expect(ofertas).toContain("2. Conectar seu Servidor ou Gateway de Pagamento (Webhook)");
    expect(ofertas).toContain("Passo a passo");
    expect(ofertas).not.toContain("4. Parâmetros de URL para Meta Ads");
    expect(ofertas).toContain("/api/offers/pixel.js?key=");
  });

  it("moves Aniversariantes to Lembretes and adds Lives, Followers & AI Inbox to Automações Sociais", () => {
    const lembretes = read("CRM - FLOWIK Automation/frontend/src/pages/LembretesPage.tsx");
    expect(lembretes).toContain("aniversariantes");
    expect(lembretes).toContain("Aniversariantes");
    expect(lembretes).toContain("/api/social/birthday-dispatch");

    const social = read("CRM - FLOWIK Automation/frontend/src/pages/AutomacoesSociaisPage.tsx");
    expect(social).toContain("live_keyword_dm");
    expect(social).toContain("new_follower_dm");
    expect(social).toContain("social_inbox_ai");
    expect(social).toContain("/api/social/live-status");
    expect(social).toContain("Mensagens picadas");
    expect(social).not.toContain("birthday_reminder' &&");
    expect(social).not.toContain("Disparar aniversariantes de hoje");
  });

  it("tags conversations & messages with channel names and supports social replies in Inbox", () => {
    const inbox = read("CRM - FLOWIK Automation/frontend/src/pages/InboxPage.tsx");
    expect(inbox).toContain("getChannelMeta");
    expect(inbox).toContain("/api/inbox/send-social");
    expect(inbox).toContain("Todos os canais");
    expect(inbox).toContain("Instagram");
    expect(inbox).toContain("Facebook");
    expect(inbox).toContain("WhatsApp");
  });
});
