import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  WHATSAPP_GENERIC_ERROR,
  WHATSAPP_INSTRUCTIONS,
  WHATSAPP_INSTRUCTION_SUMMARY,
  WHATSAPP_RISK_ACK_TEXT,
  deriveInitialViewFromSession,
  formatConnectedDatePtBr,
  formatMaskedPhoneClient,
  mapApiFailureToFriendlyMessage,
  mapRealtimeStatusToServerStatus,
} from "../CRM - FLOWIK Automation/frontend/src/components/integrations/whatsapp-modal-state";

describe("Phase 3 — Managed WhatsApp QR Modal State Machine & Hygiene", () => {
  it("exports exact PT-BR risk acknowledgment copy and QR instructions", () => {
    expect(WHATSAPP_RISK_ACK_TEXT).toBe(
      "Entendo que a conexão por QR code não é oficial do WhatsApp/Meta e pode levar à restrição ou ao bloqueio do número. Vou usar um número dedicado e só enviar mensagens a quem me procurou ou autorizou."
    );
    expect(WHATSAPP_INSTRUCTION_SUMMARY).toBe(
      "Abra o WhatsApp no celular > Configurações > Aparelhos conectados > Conectar um aparelho > aponte para este código"
    );
    expect(WHATSAPP_INSTRUCTIONS).toHaveLength(5);
    expect(WHATSAPP_GENERIC_ERROR).toBe(
      "Não foi possível gerar o QR agora. Tente novamente em instantes."
    );
  });

  it("maps realtime statuses (managed & legacy enums) accurately", () => {
    expect(mapRealtimeStatusToServerStatus("connected")).toBe("connected");
    expect(mapRealtimeStatusToServerStatus("WORKING")).toBe("connected");
    expect(mapRealtimeStatusToServerStatus("SCAN_QR_CODE")).toBe("scan_qr");
    expect(mapRealtimeStatusToServerStatus("STARTING")).toBe("connecting");
    expect(mapRealtimeStatusToServerStatus("FAILED")).toBe("failed");
    expect(mapRealtimeStatusToServerStatus("STOPPED")).toBe("disconnected");
    expect(mapRealtimeStatusToServerStatus("unknown_xyz")).toBeNull();
  });

  it("derives initial modal state from server session without skipping risk acknowledgment", () => {
    const base = {
      id: "11111111-1111-4111-8111-111111111111",
      phoneMasked: null,
      phoneLast4: null,
      connectedAt: null,
      lastSeenAt: null,
      riskAckVersion: "2026-12-19.v1",
      riskAckAt: "2026-12-19T18:00:00Z",
      createdAt: "2026-12-19T18:00:00Z",
    };

    expect(deriveInitialViewFromSession(null)).toBe("risk_ack");
    expect(deriveInitialViewFromSession({ ...base, status: "disconnected" })).toBe("risk_ack");
    expect(deriveInitialViewFromSession({ ...base, status: "scan_qr", riskAckAt: null })).toBe(
      "risk_ack"
    );
    expect(deriveInitialViewFromSession({ ...base, status: "scan_qr" })).toBe("loading_qr");
    expect(deriveInitialViewFromSession({ ...base, status: "connecting" })).toBe("connecting");
    expect(deriveInitialViewFromSession({ ...base, status: "connected" })).toBe("connected");
    expect(deriveInitialViewFromSession({ ...base, status: "failed" })).toBe("error");
  });

  it("formats masked phone and dates cleanly and maps API failures without technical leaks", () => {
    expect(formatMaskedPhoneClient("1234")).toBe("+55 ** *****-1234");
    expect(formatMaskedPhoneClient("12")).toBeNull();
    expect(formatConnectedDatePtBr("2026-12-19T18:30:00Z")).toContain("19/12/2026");
    expect(formatConnectedDatePtBr(null)).toBe("Agora há pouco");

    expect(mapApiFailureToFriendlyMessage({ status: 503, code: "no_capacity" })).toEqual({
      kind: "no_capacity",
      message: WHATSAPP_GENERIC_ERROR,
    });
    expect(mapApiFailureToFriendlyMessage({ status: 429 })).toMatchObject({
      kind: "rate_limited",
    });
    expect(mapApiFailureToFriendlyMessage({ status: 403, code: "plan_limit_exceeded" })).toMatchObject({
      kind: "plan_limit",
    });
    expect(mapApiFailureToFriendlyMessage({ status: 500, code: "internal_stacktrace" })).toEqual({
      kind: "generic",
      message: WHATSAPP_GENERIC_ERROR,
    });
  });

  it("removes ALL WAHA infrastructure fields, URLs, API Keys, and provider tabs from UI components", () => {
    const files = [
      path.resolve("CRM - FLOWIK Automation/frontend/src/components/integrations/WhatsAppQrModal.tsx"),
      path.resolve("CRM - FLOWIK Automation/frontend/src/pages/IntegracoesPage.tsx"),
      path.resolve("src/components/integrations/IntegrationsManager.tsx"),
    ];

    for (const filePath of files) {
      const content = fs.readFileSync(filePath, "utf8");
      expect(content, `${filePath} must not contain WAHA URL label`).not.toContain(
        "URL da instância WAHA"
      );
      expect(content, `${filePath} must not contain WAHA API Key label`).not.toContain(
        "API Key do WAHA"
      );
      expect(content, `${filePath} must not contain WhatsApp (WAHA) tab`).not.toContain(
        "WhatsApp (WAHA)"
      );
      expect(content, `${filePath} must not contain Cloud API (Meta) tab`).not.toContain(
        "Cloud API (Meta)"
      );
      expect(content, `${filePath} must not hardcode WAHA domain`).not.toContain(
        "waha.flowik.online"
      );
      expect(content, `${filePath} must not hardcode test WAHA domain`).not.toContain(
        "waha.189-11-190-147.sslip.io"
      );
    }

    const modalSrc = fs.readFileSync(files[0], "utf8");
    for (const marker of [
      'role="dialog"',
      'aria-modal="true"',
      'aria-live="polite"',
      'alt="Código QR para conectar seu WhatsApp ao Flowik"',
      "w-[256px] h-[256px]",
      "AbortController",
      "URL.revokeObjectURL",
      "BroadcastChannel",
      "Escape",
      "Gerar QR code",
      "Gerar novo código",
      "Atualizando em",
      "Conectando...",
      "Testar conexão",
      "Confirmar desconexão",
      "Tentar novamente",
      "API oficial da Meta",
      "Em breve",
    ]) {
      expect(modalSrc, `WhatsAppQrModal missing "${marker}"`).toContain(marker);
    }
  });
});
