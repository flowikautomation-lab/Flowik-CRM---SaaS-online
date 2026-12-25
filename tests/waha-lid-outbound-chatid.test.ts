import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { resolveWahaOutboundChatId } from "../src/lib/whatsapp/types";

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf8");

describe("WAHA @lid -> @c.us outbound chatId resolution", () => {
  it("resolves @lid JIDs to canonical phone @c.us when telefone is available", () => {
    expect(resolveWahaOutboundChatId("140677543411908@lid", "554198925475")).toBe(
      "554198925475@c.us"
    );
  });

  it("normalizes @s.whatsapp.net (with optional device suffix) to @c.us", () => {
    expect(resolveWahaOutboundChatId("554198925475:13@s.whatsapp.net", null)).toBe(
      "554198925475@c.us"
    );
  });

  it("keeps @c.us intact", () => {
    expect(resolveWahaOutboundChatId("554198925475@c.us", "554198925475")).toBe(
      "554198925475@c.us"
    );
  });

  it("preserves group JIDs (@g.us)", () => {
    expect(resolveWahaOutboundChatId("120363012345@g.us", "554198925475")).toBe(
      "120363012345@g.us"
    );
  });

  it("falls back safely to original @lid when telefone is missing", () => {
    expect(resolveWahaOutboundChatId("140677543411908@lid", "")).toBe(
      "140677543411908@lid"
    );
  });

  it("wires resolveWahaOutboundChatId across ai-fallback, send-media, and waha-send", () => {
    const aiFallback = read("src/lib/whatsapp/ai-fallback.ts");
    expect(aiFallback).toContain("resolveWahaOutboundChatId");
    expect(aiFallback).toContain("waha_fallback_send_failed");

    const sendMedia = read("src/app/api/inbox/send-media/route.ts");
    expect(sendMedia).toContain("resolveWahaOutboundChatId");
    expect(sendMedia).toContain('.select("id, chat_id, telefone")');

    const wahaSend = read("CRM - FLOWIK Automation/supabase/functions/waha-send/index.ts");
    expect(wahaSend).toContain("function resolveWahaOutboundChatId");
    expect(wahaSend).toContain(".select('id, chat_id, telefone, session_id')");
    expect(wahaSend).toContain("chatId: targetChatId");
  });
});
