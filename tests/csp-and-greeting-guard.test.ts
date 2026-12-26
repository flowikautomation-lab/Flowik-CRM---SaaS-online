import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  hasRecentGreetingOrReply,
  stripDuplicateGreeting,
} from "@/lib/whatsapp/greeting-guard";

describe("Production CSP & Canonical Origin Guard", () => {
  it("redirects www.flowik.online to canonical apex and explicitly allows https://flowik.online in script-src and connect-src", () => {
    const proxySrc = fs.readFileSync(path.resolve("src/proxy.ts"), "utf8");
    expect(proxySrc).toContain('hostHeader === "www.flowik.online"');
    expect(proxySrc).toContain("NextResponse.redirect(canonicalUrl, 308)");
    expect(proxySrc).toContain("https://flowik.online");
    expect(proxySrc).toContain("script-src 'self' 'nonce-${nonce}' ${appOriginList}");
    expect(proxySrc).toContain("connect-src 'self' ${appOriginList}");
  });
});

describe("AI Greeting Deduplication Guard", () => {
  it("detects recent outbound replies within the 6-hour window", () => {
    const now = new Date("2026-12-26T20:16:00-03:00").getTime();
    expect(
      hasRecentGreetingOrReply(
        [{ direcao: "out", enviada_em: "2026-12-26T20:15:00-03:00", conteudo: "Boa noite, Mateus!" }],
        now
      )
    ).toBe(true);
    expect(
      hasRecentGreetingOrReply(
        [{ direcao: "out", enviada_em: "2026-12-26T10:00:00-03:00", conteudo: "Bom dia!" }],
        now
      )
    ).toBe(false);
    expect(hasRecentGreetingOrReply([{ direcao: "in", conteudo: "Boa noite" }], now)).toBe(false);
  });

  it("strips duplicate leading greetings without breaking substantive replies or first greetings", () => {
    // Exact screenshot case:
    expect(
      stripDuplicateGreeting(
        "Boa noite, Mateus! Claro, vou te passar as nossas opções disponíveis no momento.\n\nTemos o Aro 13 EcoGrip por R$ 289.",
        true
      )
    ).toBe(
      "Claro, vou te passar as nossas opções disponíveis no momento.\n\nTemos o Aro 13 EcoGrip por R$ 289."
    );

    expect(
      stripDuplicateGreeting("Olá, Mateus! Tudo bem? Como posso ajudar?", true)
    ).toBe("Como posso ajudar?");

    expect(stripDuplicateGreeting("Boa noite, vou verificar agora.", true)).toBe(
      "Vou verificar agora."
    );

    expect(
      stripDuplicateGreeting("Boa noite, Mateus! Tudo bem?\n\nTemos o Aro 13 por R$ 289.", true)
    ).toBe("Temos o Aro 13 por R$ 289.");

    // Standalone greeting kept intact so reply is never empty
    expect(stripDuplicateGreeting("Boa noite!", true)).toBe("Boa noite!");

    // First message of conversation keeps greeting intact
    expect(stripDuplicateGreeting("Boa noite, Mateus! Tudo bem?", false)).toBe(
      "Boa noite, Mateus! Tudo bem?"
    );

    // Mid-sentence greeting untouched
    expect(stripDuplicateGreeting("Combinado, boa noite também!", true)).toBe(
      "Combinado, boa noite também!"
    );
  });

  it("enforces anti-repeat greeting guard in fallback and both n8n-crm-bridge copies", () => {
    const fallbackSrc = fs.readFileSync(path.resolve("src/lib/whatsapp/ai-fallback.ts"), "utf8");
    expect(fallbackSrc).toContain("hasRecentGreetingOrReply");
    expect(fallbackSrc).toContain("stripDuplicateGreeting");

    const rootHandlers = fs.readFileSync(
      path.resolve("supabase/functions/n8n-crm-bridge/handlers.ts"),
      "utf8"
    );
    const crmHandlers = fs.readFileSync(
      path.resolve("CRM - FLOWIK Automation/supabase/functions/n8n-crm-bridge/handlers.ts"),
      "utf8"
    );
    expect(rootHandlers).toBe(crmHandlers);
    expect(rootHandlers).toContain("alreadyGreetedRecently");
    expect(rootHandlers).toContain("PROIBIDO REPETIR SAUDAÇÃO");
  });
});
