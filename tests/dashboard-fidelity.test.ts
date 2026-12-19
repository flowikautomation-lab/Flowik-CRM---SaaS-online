import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  classifyLeadQualification,
  computePeriodDelta,
  formatDateRangeLabel,
} from "../CRM - FLOWIK Automation/frontend/src/lib/dashboard-helpers";

describe("Phase 2 Dashboard Fidelity & Helpers", () => {
  it("classifies lead qualification from tags first and falls back to stage/value", () => {
    const stageMap = new Map([
      ["s1", { nome: "Novo Lead", tipo: "aberto", is_inicial: true }],
      ["s2", { nome: "Qualificado", tipo: "aberto", is_inicial: false }],
      ["s3", { nome: "Perdido", tipo: "perdido", is_inicial: false }],
    ]);

    expect(
      classifyLeadQualification(
        { tags: ["SQL"], valor_estimado: 0, stage_id: "s1", ultima_msg_em: null },
        stageMap
      )
    ).toBe("quente");
    expect(
      classifyLeadQualification(
        { tags: ["morno"], valor_estimado: 15000, stage_id: "s2", ultima_msg_em: null },
        stageMap
      )
    ).toBe("morno");
    expect(
      classifyLeadQualification(
        { tags: [], valor_estimado: 0, stage_id: "s1", ultima_msg_em: null },
        stageMap
      )
    ).toBe("frio");
    expect(
      classifyLeadQualification(
        { tags: [], valor_estimado: 8000, stage_id: "s1", ultima_msg_em: "2026-12-19T10:00:00Z" },
        stageMap
      )
    ).toBe("quente");
    expect(
      classifyLeadQualification(
        { tags: [], valor_estimado: 0, stage_id: "s3", ultima_msg_em: "2026-12-19T10:00:00Z" },
        stageMap
      )
    ).toBe("frio");
  });

  it("formats date range label cleanly in pt-BR and computes real period delta", () => {
    const labelSameYear = formatDateRangeLabel(
      new Date(2026, 10, 19),
      new Date(2026, 11, 19)
    );
    expect(labelSameYear).toBe("19 nov – 19 dez 2026");

    const now = new Date("2026-12-19T12:00:00Z");
    const delta = computePeriodDelta(
      [
        { criado_em: "2026-12-15T10:00:00Z", valor_estimado: 15000 },
        { criado_em: "2026-12-01T10:00:00Z", valor_estimado: 10000 },
      ],
      10,
      now
    );
    expect(delta.currentValue).toBe(15000);
    expect(delta.previousValue).toBe(10000);
    expect(delta.percentChange).toBe(50);

    const noPrev = computePeriodDelta(
      [{ criado_em: "2026-12-15T10:00:00Z", valor_estimado: 5000 }],
      10,
      now
    );
    expect(noPrev.percentChange).toBeNull();
  });

  it("matches Phase 2 Figma Financial Dashboard structure and removes all AI clichés", () => {
    const dashboard = fs.readFileSync(
      path.resolve("CRM - FLOWIK Automation/frontend/src/pages/DashboardPage.tsx"),
      "utf8"
    );
    const widgets = fs.readFileSync(
      path.resolve("CRM - FLOWIK Automation/frontend/src/components/dashboard/DashboardWidgets.tsx"),
      "utf8"
    );

    const combined = `${dashboard}\n${widgets}`;

    for (const required of [
      "90D",
      "30D",
      "7D",
      "24H",
      "Filtrar",
      "Pipeline estimado",
      "Abrir funil",
      "Abrir inbox",
      "Atendimento",
      "Qualificação de leads",
      "Volume de mensagens",
      "Conversas recentes",
      "Distribuição do funil",
      "DashboardSkeleton",
      "Tentar novamente",
    ]) {
      expect(combined, `Dashboard should contain "${required}"`).toContain(required);
    }

    for (const forbidden of [
      "RESUMO DO DIA",
      "Tempo real",
      "BRL · Real brasileiro",
      "Omnichannel",
      "Bem-vindo de volta",
      "border-dashed",
      "rgba(51,207,255",
      "font-mono",
      "<Info ",
    ]) {
      expect(combined, `Dashboard must NOT contain "${forbidden}"`).not.toContain(forbidden);
    }
  });
});
