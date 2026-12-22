import { describe, expect, it } from "vitest";
import { splitAiMessageBubbles } from "../CRM - FLOWIK Automation/frontend/src/lib/inboxSplit";

describe("splitAiMessageBubbles", () => {
  it("splits paragraphs separated by blank lines into separate bubbles", () => {
    const input =
      "Obrigado por informar!\n\nTemos o modelo RoadSafe por R$ 329.\n\nDeseja agendar a instalação?";
    expect(splitAiMessageBubbles(input)).toEqual([
      "Obrigado por informar!",
      "Temos o modelo RoadSafe por R$ 329.",
      "Deseja agendar a instalação?",
    ]);
  });

  it("handles CRLF line endings and whitespace-only separator lines", () => {
    const input = "Primeira parte.\r\n   \r\nSegunda parte.\r\n\r\n\r\nTerceira parte.";
    expect(splitAiMessageBubbles(input)).toEqual([
      "Primeira parte.",
      "Segunda parte.",
      "Terceira parte.",
    ]);
  });

  it("keeps single-paragraph text with single newlines together", () => {
    const input = "Linha 1\nLinha 2";
    expect(splitAiMessageBubbles(input)).toEqual(["Linha 1\nLinha 2"]);
  });

  it("returns empty array for blank input", () => {
    expect(splitAiMessageBubbles("   \n\n  ")).toEqual([]);
  });
});
