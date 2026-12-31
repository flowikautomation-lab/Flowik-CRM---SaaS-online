/**
 * Security & quality guards for inbound WhatsApp messages:
 * - Blocks AI replies to contacts identified as "não informado" or Meta/WhatsApp system numbers.
 * - Blocks AI replies to OTP / verification codes and Meta business portfolio notices.
 * - Detects implicit AI handoff cues so the AI stops replying instead of looping.
 */

const SYSTEM_VERIFICATION_PHONES = new Set([
  "447710173736",
  "16505434800",
  "16505361212",
]);

export function normalizeSafetyText(val: string | null | undefined): string {
  return String(val || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function extractRawDigits(raw: string | null | undefined): string {
  const withoutDomain = String(raw || "").split("@")[0] || "";
  return withoutDomain.replace(/\D/g, "");
}

export function isUninformedContactOrNumber(params: {
  contactName?: string | null;
  pushName?: string | null;
  phone?: string | null;
  chatId?: string | null;
}): boolean {
  const names = [params.contactName, params.pushName].map(normalizeSafetyText);
  if (names.some((n) => n === "nao informado")) return true;

  const rawTargets = [params.phone, params.chatId].map(normalizeSafetyText);
  if (rawTargets.some((t) => t === "nao informado")) return true;

  const phoneDigits = extractRawDigits(params.phone);
  const chatDigits = extractRawDigits(params.chatId);
  const primaryDigits = phoneDigits || chatDigits;

  if (primaryDigits.length < 8) return true;
  if (
    SYSTEM_VERIFICATION_PHONES.has(phoneDigits) ||
    SYSTEM_VERIFICATION_PHONES.has(chatDigits)
  ) {
    return true;
  }

  return false;
}

const OTP_SYSTEM_PHRASE_RE =
  /(?:c[oó]digo\s+(?:do|da|de)\s+(?:instagram|facebook|whatsapp|google|verifica[cç][aã]o|seguran[cç]a|acesso|login)|n[aã]o\s+o\s+partilhes|n[aã]o\s+compartilhe(?:\s+este\s+c[oó]digo)?|verification\s+code|security\s+code|one[- ]time\s+password|do\s+not\s+share\s+(?:this\s+)?code|no\s+lo\s+compartas|conta\s+do\s+whatsapp\s+foi\s+associada|portef[oó]lio\s+de\s+neg[oó]cios|portf[oó]lio\s+de\s+neg[oó]cios|tu\s+c[oó]digo\s+es|your\s+(?:login\s+|security\s+|verification\s+)?code\s+is)/i;

const OTP_CODE_DIGITS_RE = /\b\d{4,8}\b/;
const OTP_KEYWORD_RE =
  /\b(c[oó]digo|code|pin|otp|token|verifica[cç][aã]o|verification|seguran[cç]a|security|autentica[cç][aã]o|2fa|instagram|facebook|whatsapp)\b/i;

export function isVerificationCodeOrSystemMessage(
  text: string | null | undefined
): boolean {
  const s = String(text || "").trim();
  if (!s) return false;
  if (OTP_SYSTEM_PHRASE_RE.test(s)) return true;
  if (OTP_CODE_DIGITS_RE.test(s) && OTP_KEYWORD_RE.test(s)) return true;
  return false;
}

const IMPLICIT_REPLY_HANDOFF_RE =
  /(?:vou\s+transferir|transferindo\s+voc[eê]|encaminhar\s+para\s+um\s+atendente|atendente\s+humano|equipe\s+humana|n[aã]o\s+tenho\s+essa\s+informa[cç][aã]o|n[aã]o\s+consigo\s+(?:ajudar|responder)|houve\s+uma\s+confus[aã]o\s+de\s+sistemas)/i;

const OTHER_BOT_INBOUND_RE =
  /(?:mensagem\s+autom[aá]tica\s+referente\s+a\s+outra\s+plataforma|trabalhamos\s+exclusivamente\s+com\s+a\s+venda\s+de)/i;

export function detectImplicitHandoffFromText(
  replyText: string | null | undefined,
  inboundText?: string | null
): {
  shouldPause: boolean;
  category: "nao_soube_responder" | "ajuda";
  reason: string;
} {
  const reply = String(replyText || "").trim();
  const inbound = String(inboundText || "").trim();

  if (inbound && OTHER_BOT_INBOUND_RE.test(inbound)) {
    return {
      shouldPause: true,
      category: "nao_soube_responder",
      reason: "Mensagem automática de outro negócio/robô detectada; IA pausada para evitar loop.",
    };
  }

  if (reply && IMPLICIT_REPLY_HANDOFF_RE.test(reply)) {
    const isUnknown =
      /(?:n[aã]o\s+tenho\s+essa\s+informa[cç][aã]o|n[aã]o\s+consigo\s+(?:ajudar|responder)|houve\s+uma\s+confus[aã]o\s+de\s+sistemas)/i.test(
        reply
      );
    return {
      shouldPause: true,
      category: isUnknown ? "nao_soube_responder" : "ajuda",
      reason: isUnknown
        ? "A IA indicou que não sabe responder ou detectou confusão de contexto."
        : "A IA indicou transferência para atendimento humano.",
    };
  }

  return { shouldPause: false, category: "ajuda", reason: "" };
}
