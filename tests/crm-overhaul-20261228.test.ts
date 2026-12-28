import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { plainTextToCleanHtml, smartPersonalizeEmail } from "../src/lib/email/provider";
import {
  decodeHtmlEntities,
  formatCleanEmailPlainText,
  htmlToEditablePlainText,
  sanitizeEmailHtml,
} from "../CRM - FLOWIK Automation/frontend/src/lib/emailFormatter";
import { NAVIGATION_GROUPS } from "../src/config/navigation";
import { ACCESS_MATRIX } from "../config/access";

describe("Email formatting & variable-free smart personalization", () => {
  it("converts plain-text paragraphs to clean HTML paragraphs", () => {
    const html = plainTextToCleanHtml("Olá!\n\nConfira nossa novidade.\nLinha 2");
    expect(html).toContain("<p");
    expect(html).toContain("Olá!");
    expect(html).toContain("Confira nossa novidade.<br/>Linha 2");
  });

  it("auto-personalizes greetings without requiring {{nome}} while preserving legacy variables", () => {
    const autoBody = smartPersonalizeEmail("Olá!\n\nPreparamos uma oferta.", {
      nome: "Maria Silva",
      oferta: "Plano Pro",
    }, { convertPlainTextToHtml: true });
    expect(autoBody).toContain("Olá, Maria!");

    const legacy = smartPersonalizeEmail("Oi {{nome}}, conheça {{oferta}}!", {
      nome: "João Souza",
      oferta: "Flowik",
    });
    expect(legacy).toBe("Oi João, conheça Flowik!");
  });

  it("cleans ugly plain-text emails, entities, ASCII separators, and wrapped URLs", () => {
    expect(decodeHtmlEntities("Security &amp; Supply Chain &#39;CI&#39;")).toBe(
      "Security & Supply Chain 'CI'"
    );
    const blocks = formatCleanEmailPlainText(
      `Upstash\n( https://upstash.com?\nutm_campaign=onboarding&utm_source=customerio )\n\n***************\nWhat people build next\n***************\n\nHi there,\n• Build workflows`
    );
    expect(blocks.some((b) => b.type === "heading" && b.text === "What people build next")).toBe(
      true
    );
    expect(blocks.some((b) => b.type === "bullet" && b.text === "Build workflows")).toBe(true);
    expect(blocks[0].links?.[0]?.url).toContain("https://upstash.com");

    const safe = sanitizeEmailHtml(
      `<p>Oi</p><script>alert(1)</script><a href="https://flowik.online" onclick="evil()">Ir</a>`
    );
    expect(safe).not.toContain("<script");
    expect(safe).not.toContain("onclick");
    expect(safe).toContain('target="_blank"');

    expect(htmlToEditablePlainText("<p>Olá, {{nome}}!</p><p>Bem-vindo.</p>")).toBe(
      "Olá!\n\nBem-vindo."
    );
  });
});

describe("Sidebar reorganization & access matrix coverage", () => {
  it("places E-mails below Inbox, Activities below Agentes, Redes Sociais top-level, FollowUp flat, and Google Meu Negócio above Associados", () => {
    const byId = new Map(NAVIGATION_GROUPS.map((g) => [g.id, g.items]));

    const principal = byId.get("PRINCIPAL") || [];
    const pSlugs = principal.map((i) => i.slug);
    expect(pSlugs.indexOf("emails")).toBe(pSlugs.indexOf("inbox") + 1);
    expect(principal.find((i) => i.slug === "inbox")?.children).toBeUndefined();

    const ia = byId.get("IA & AUTOMAÇÃO") || [];
    const iaSlugs = ia.map((i) => i.slug);
    expect(iaSlugs.indexOf("activities")).toBe(iaSlugs.indexOf("agentes") + 1);
    expect(ia.find((i) => i.slug === "followup")?.children).toBeUndefined();
    const social = ia.find((i) => i.slug === "automacoes-sociais");
    expect(social?.label).toBe("Redes Sociais");
    expect(social?.requiresSocialConnection).toBeUndefined();

    const gestao = byId.get("GESTÃO") || [];
    const gSlugs = gestao.map((i) => i.slug);
    expect(gSlugs.indexOf("google-meu-negocio")).toBe(gSlugs.indexOf("associados") - 1);
  });

  it("registers route:/notificacoes and api:notifications:read in ACCESS_MATRIX", () => {
    expect(ACCESS_MATRIX["route:/notificacoes"]).toBeDefined();
    expect(ACCESS_MATRIX["api:notifications:read"]).toBeDefined();
    expect(ACCESS_MATRIX["route:/notificacoes"].allowDuringReadOnly).toBe(true);
  });
});

describe("WAHA enum query safety (no status.eq.connected / ONLINE)", () => {
  it("never compares Postgres sessao_status enum against invalid string values", () => {
    const files = [
      "supabase/functions/n8n-crm-bridge/followup-dispatch.ts",
      "CRM - FLOWIK Automation/supabase/functions/n8n-crm-bridge/followup-dispatch.ts",
      "src/app/api/followup/dispatch/route.ts",
      "src/app/api/followup/run/route.ts",
      "src/lib/email/ai-email-agent.ts",
      "CRM - FLOWIK Automation/supabase/functions/waha-send/index.ts",
    ];
    for (const rel of files) {
      const content = fs.readFileSync(path.resolve(rel), "utf8");
      expect(content, `${rel} compares enum status to connected`).not.toMatch(
        /(?<!connection_)status\.eq\.connected/i
      );
      expect(content, `${rel} contains "ONLINE"`).not.toContain('"ONLINE"');
    }
  });
});
