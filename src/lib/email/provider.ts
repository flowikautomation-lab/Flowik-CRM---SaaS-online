import crypto from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { readServerEnv, resolvePublicAppOrigin } from "@/lib/env";
import { decryptField } from "@/lib/security/crypto";
import { buildWhiteEmailHtml } from "@/lib/email/light-template";
import { sendGmailOAuthEmailForOrg } from "@/lib/integrations/google-oauth";

const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,24}/;

export function extractEmailFromText(text: string | null | undefined): string | null {
  if (!text) return null;
  const match = String(text).match(EMAIL_REGEX);
  if (!match) return null;
  const candidate = match[0].trim().toLowerCase().replace(/[.,;:!?)]+$/, "");
  if (candidate.length < 6 || candidate.length > 254) return null;
  if (candidate.endsWith("@c.us") || candidate.endsWith("@g.us") || candidate.endsWith("@lid")) {
    return null;
  }
  return candidate;
}

export function renderEmailVariables(
  template: string,
  vars: Record<string, string | null | undefined>
): string {
  return String(template || "").replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key: string) => {
    const val = vars[key] ?? vars[key.toLowerCase()];
    return val != null ? String(val) : "";
  });
}

function escapeHtmlBasic(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Automatically converts plain-text paragraphs into clean HTML paragraphs
 * when the user writes normal text without raw <p> tags.
 */
export function plainTextToCleanHtml(input: string | null | undefined): string {
  const raw = String(input || "").trim();
  if (!raw) return "";
  if (/<\/?(p|div|br|table|tr|td|ul|ol|li|h[1-6])\b/i.test(raw)) {
    return raw;
  }
  const paragraphs = raw.split(/\n\s*\n/).map((block) => block.trim()).filter(Boolean);
  return paragraphs
    .map((block) => {
      const inner = escapeHtmlBasic(block).replace(/\n/g, "<br/>");
      return `<p style="margin:0 0 14px 0;line-height:1.6;">${inner}</p>`;
    })
    .join("");
}

/**
 * Personalizes subject and body automatically with the contact's first name
 * even when the user does NOT write {{nome}} / {{oferta}} variables.
 * Still supports legacy {{nome}}, {{oferta}}, and {{empresa}} placeholders.
 */
export function smartPersonalizeEmail(
  template: string,
  vars: { nome?: string | null; oferta?: string | null; empresa?: string | null },
  options?: { isSubject?: boolean; convertPlainTextToHtml?: boolean }
): string {
  const raw = String(template || "").trim();
  const hasExplicitNameVar = /\{\{\s*nome\s*\}\}/i.test(raw);
  const cleanFirstName = (vars.nome || "").trim().split(/\s+/)[0] || "";
  const isGenericName =
    !cleanFirstName || /^(cliente|lead|contato|visitante|amigo)$/i.test(cleanFirstName);

  let out = renderEmailVariables(raw, {
    nome: isGenericName ? "cliente" : cleanFirstName,
    oferta: vars.oferta || "nossas soluções",
    empresa: vars.empresa || "nossa equipe",
  });

  if (!hasExplicitNameVar && !isGenericName) {
    if (options?.isSubject) {
      out = out.replace(
        /^(Olá|Oi|Bom dia|Boa tarde|Boa noite|Bem-vindo\(a\)|Seja bem-vindo\(a\))([!,.:?\s])/i,
        (_, greet: string, sep: string) => `${greet}, ${cleanFirstName}${sep}`
      );
    } else {
      out = out.replace(
        /^(\s*(?:<p[^>]*>\s*)?)(Olá|Oi|Bom dia|Boa tarde|Boa noite|Bem-vindo\(a\)|Seja bem-vindo\(a\))([!,.\s])/i,
        (_, prefix: string, greet: string, sep: string) =>
          `${prefix}${greet}, ${cleanFirstName}${sep}`
      );
    }
  }

  if (options?.convertPlainTextToHtml) {
    out = plainTextToCleanHtml(out);
  }

  return out;
}

function getUnsubscribeSecret(): string {
  const configured =
    readServerEnv("UNSUBSCRIBE_HMAC_SECRET") ||
    readServerEnv("AUTOMATION_SECRETS_MASTER_KEY") ||
    readServerEnv("FLOWIK_ENCRYPTION_MASTER_KEY");
  if (configured && configured.trim().length >= 16) {
    return crypto
      .createHmac("sha256", configured.trim())
      .update("flowik:email-unsubscribe:v1", "utf8")
      .digest("hex");
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("UNSUBSCRIBE_HMAC_SECRET_NOT_CONFIGURED");
  }
  return "flowik-unsubscribe-dev-key";
}

export function signUnsubscribeToken(tenantId: string, email: string): string {
  const normalized = email.trim().toLowerCase();
  return crypto
    .createHmac("sha256", getUnsubscribeSecret())
    .update(`${tenantId}:${normalized}`, "utf8")
    .digest("hex")
    .slice(0, 32);
}

export function verifyUnsubscribeToken(
  tenantId: string,
  email: string,
  sig: string
): boolean {
  if (!sig || !tenantId || !email) return false;
  const expected = signUnsubscribeToken(tenantId, email);
  const a = Buffer.from(sig.toLowerCase(), "utf8");
  const b = Buffer.from(expected.toLowerCase(), "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function buildUnsubscribeUrl(
  origin: string | undefined,
  tenantId: string,
  email: string
): string {
  const base = resolvePublicAppOrigin(origin || "https://flowik.online").replace(/\/+$/, "");
  const normalized = email.trim().toLowerCase();
  const sig = signUnsubscribeToken(tenantId, normalized);
  return `${base}/api/email/unsubscribe?t=${encodeURIComponent(tenantId)}&e=${encodeURIComponent(normalized)}&sig=${encodeURIComponent(sig)}`;
}

export interface DnsRecordView {
  record: string;
  name: string;
  type: string;
  value: string;
  status: string;
  priority?: number;
}

export interface DomainVerifyResult {
  ok: boolean;
  resendDomainId: string | null;
  spfStatus: string;
  dkimStatus: string;
  dmarcStatus: string;
  verified: boolean;
  dnsRecords: DnsRecordView[];
  error?: string;
}

export async function verifyResendDomain(params: {
  apiKey: string;
  domainName: string;
  existingResendDomainId?: string | null;
}): Promise<DomainVerifyResult> {
  const headers = {
    Authorization: `Bearer ${params.apiKey.trim()}`,
    "Content-Type": "application/json",
  };
  const domain = params.domainName.trim().toLowerCase();

  let domainId = params.existingResendDomainId || null;

  try {
    if (!domainId) {
      const listRes = await fetch("https://api.resend.com/domains", {
        method: "GET",
        headers,
        signal: AbortSignal.timeout(10000),
      });
      if (listRes.ok) {
        const listJson = (await listRes.json()) as {
          data?: Array<{ id?: string; name?: string }>;
        };
        const found = (listJson.data || []).find(
          (d) => (d.name || "").toLowerCase() === domain
        );
        if (found?.id) domainId = found.id;
      }
    }

    if (!domainId) {
      const createRes = await fetch("https://api.resend.com/domains", {
        method: "POST",
        headers,
        body: JSON.stringify({ name: domain }),
        signal: AbortSignal.timeout(10000),
      });
      const createJson = (await createRes.json().catch(() => ({}))) as {
        id?: string;
        message?: string;
      };
      if (!createRes.ok || !createJson.id) {
        return {
          ok: false,
          resendDomainId: null,
          spfStatus: "error",
          dkimStatus: "error",
          dmarcStatus: "pending",
          verified: false,
          dnsRecords: [],
          error: createJson.message || `Resend HTTP ${createRes.status}`,
        };
      }
      domainId = createJson.id;
    }

    // Trigger DNS verification check
    await fetch(`https://api.resend.com/domains/${encodeURIComponent(domainId)}/verify`, {
      method: "POST",
      headers,
      signal: AbortSignal.timeout(10000),
    }).catch(() => undefined);

    const detailRes = await fetch(
      `https://api.resend.com/domains/${encodeURIComponent(domainId)}`,
      {
        method: "GET",
        headers,
        signal: AbortSignal.timeout(10000),
      }
    );

    if (!detailRes.ok) {
      return {
        ok: false,
        resendDomainId: domainId,
        spfStatus: "pending",
        dkimStatus: "pending",
        dmarcStatus: "pending",
        verified: false,
        dnsRecords: [],
        error: `Falha ao consultar domínio no Resend (HTTP ${detailRes.status}).`,
      };
    }

    const detail = (await detailRes.json()) as {
      status?: string;
      records?: Array<{
        record?: string;
        name?: string;
        type?: string;
        value?: string;
        status?: string;
        priority?: number;
      }>;
    };

    const records: DnsRecordView[] = (detail.records || []).map((r) => ({
      record: String(r.record || ""),
      name: String(r.name || ""),
      type: String(r.type || ""),
      value: String(r.value || ""),
      status: String(r.status || "pending"),
      priority: typeof r.priority === "number" ? r.priority : undefined,
    }));

    const hasDmarc = records.some((r) => r.name.toLowerCase().includes("_dmarc"));
    if (!hasDmarc) {
      records.push({
        record: "DMARC",
        name: `_dmarc.${domain}`,
        type: "TXT",
        value: `v=DMARC1; p=none; rua=mailto:postmaster@${domain}`,
        status: "recommended",
      });
    }

    const spfRec = records.find(
      (r) =>
        r.record.toUpperCase().includes("SPF") ||
        (r.type === "TXT" && r.value.includes("v=spf1"))
    );
    const dkimRec = records.find(
      (r) =>
        r.record.toUpperCase().includes("DKIM") ||
        r.name.toLowerCase().includes("_domainkey")
    );
    const dmarcRec = records.find((r) => r.name.toLowerCase().includes("_dmarc"));

    const verified =
      String(detail.status || "").toLowerCase() === "verified" ||
      (spfRec?.status === "verified" && dkimRec?.status === "verified");

    return {
      ok: true,
      resendDomainId: domainId,
      spfStatus: spfRec?.status || "pending",
      dkimStatus: dkimRec?.status || "pending",
      dmarcStatus: dmarcRec?.status || "recommended",
      verified,
      dnsRecords: records,
    };
  } catch (err) {
    return {
      ok: false,
      resendDomainId: domainId,
      spfStatus: "error",
      dkimStatus: "error",
      dmarcStatus: "pending",
      verified: false,
      dnsRecords: [],
      error: err instanceof Error ? err.message : "Erro ao verificar DNS no Resend.",
    };
  }
}

export function decryptEmailDomainSecrets(
  tenantId: string,
  envelope: string | null | undefined
): Record<string, string> {
  if (!envelope) return {};
  try {
    const raw = decryptField(envelope, `email_domain:${tenantId}`);
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === "string") out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

export interface SendTenantEmailResult {
  ok: boolean;
  externalMessageId?: string | null;
  status: "sent" | "unsubscribed" | "failed";
  error?: string;
}

/**
 * Sends a tenant-branded email strictly respecting opt-outs and tenant credentials.
 */
export async function sendTenantEmail(params: {
  admin: SupabaseClient;
  tenantId: string;
  to: string;
  subject: string;
  bodyHtml: string;
  bodyText?: string;
  eyebrow?: string;
  origin?: string;
  skipOptOutCheck?: boolean;
}): Promise<SendTenantEmailResult> {
  const recipient = params.to.trim().toLowerCase();
  if (!recipient || !EMAIL_REGEX.test(recipient)) {
    return { ok: false, status: "failed", error: "Endereço de e-mail inválido." };
  }

  if (!params.skipOptOutCheck) {
    const { data: optOut } = await params.admin
      .from("email_opt_outs")
      .select("email")
      .eq("tenant_id", params.tenantId)
      .eq("email", recipient)
      .maybeSingle();
    if (optOut?.email) {
      return { ok: false, status: "unsubscribed", error: "Destinatário descadastrado (opt-out)." };
    }
  }

  const [{ data: domainRow }, { data: tenantRow }] = await Promise.all([
    params.admin
      .from("email_domains")
      .select("*")
      .eq("tenant_id", params.tenantId)
      .maybeSingle(),
    params.admin.from("tenants").select("nome").eq("id", params.tenantId).maybeSingle(),
  ]);

  const secrets = decryptEmailDomainSecrets(params.tenantId, domainRow?.secrets_encrypted);
  const apiKey = (secrets.apiKey || readServerEnv("RESEND_API_KEY") || "").trim();
  const fromEmail =
    domainRow?.from_email ||
    readServerEnv("RESEND_FROM_EMAIL") ||
    "noreply@flowik.online";
  const fromName = domainRow?.from_name || tenantRow?.nome || "Flowik CRM";
  const signature = domainRow?.signature_html
    ? `<div style="margin-top:20px;color:#334155;font-size:13px;">${domainRow.signature_html}</div>`
    : "";
  const unsubscribeUrl = buildUnsubscribeUrl(params.origin, params.tenantId, recipient);

  const html = buildWhiteEmailHtml({
    eyebrow: params.eyebrow || fromName,
    title: params.subject,
    bodyHtml: `<div style="font-size:14px;line-height:1.6;color:#1E293B;">${params.bodyHtml}</div>${signature}`,
    footerNote: `Enviado por ${fromName}. Não deseja mais receber nossos e-mails? <a href="${unsubscribeUrl}" style="color:#2563EB;text-decoration:underline;">Descadastrar-se aqui</a>.`,
  });

  if (process.env.NODE_ENV === "test") {
    return { ok: true, externalMessageId: `test_email_${Date.now()}`, status: "sent" };
  }

  if (domainRow?.provider === "gmail_oauth" && domainRow.organization_id) {
    const gmailRes = await sendGmailOAuthEmailForOrg(params.admin, domainRow.organization_id, {
      fromName,
      fromEmail,
      to: recipient,
      replyTo: domainRow.reply_to_email || fromEmail,
      subject: params.subject,
      html,
      unsubscribeUrl,
    });
    return gmailRes.ok
      ? { ok: true, externalMessageId: gmailRes.externalMessageId, status: "sent" }
      : { ok: false, status: "failed", error: gmailRes.error };
  }

  if (!apiKey) {
    return {
      ok: false,
      status: "failed",
      error: "Chave de API do provedor de e-mail não configurada.",
    };
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: `${fromName} <${fromEmail}>`,
        to: [recipient],
        reply_to: domainRow?.reply_to_email || fromEmail,
        subject: params.subject,
        html,
        text: params.bodyText || params.bodyHtml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
        headers: {
          "List-Unsubscribe": `<${unsubscribeUrl}>`,
        },
      }),
      signal: AbortSignal.timeout(12000),
    });

    const json = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok) {
      return {
        ok: false,
        status: "failed",
        error: json.message || `Resend HTTP ${res.status}`,
      };
    }

    return {
      ok: true,
      externalMessageId: json.id || null,
      status: "sent",
    };
  } catch (err) {
    return {
      ok: false,
      status: "failed",
      error: err instanceof Error ? err.message : "Erro ao enviar e-mail.",
    };
  }
}
