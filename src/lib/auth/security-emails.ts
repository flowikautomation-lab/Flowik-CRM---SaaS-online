import { readServerEnv } from "@/lib/env";
import { buildWhiteEmailHtml, escapeEmailHtml } from "@/lib/email/light-template";

async function sendResendEmail(params: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<boolean> {
  const apiKey = readServerEnv("RESEND_API_KEY") || readServerEnv("EMAIL_PROVIDER_API_KEY");
  const from =
    readServerEnv("EMAIL_FROM_ADDRESS") || "Flowik CRM <noreply@flowik.online>";

  if (!apiKey) return false;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [params.to.trim().toLowerCase()],
        subject: params.subject,
        html: params.html,
        text: params.text,
      }),
      cache: "no-store",
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function sendEmailChangedAlertToOldEmail(params: {
  oldEmail: string;
  newEmailMasked: string;
  userName?: string | null;
  ipAddress?: string | null;
}): Promise<boolean> {
  const nowLabel = new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const greeting = params.userName ? `Olá, ${escapeEmailHtml(params.userName.trim())}!` : "Olá!";
  const ipLine = params.ipAddress
    ? `<p style="margin:0 0 10px;font-size:13px;color:#475569;">Endereço IP aproximado: <strong style="color:#0F172A;">${escapeEmailHtml(params.ipAddress)}</strong></p>`
    : "";

  const html = buildWhiteEmailHtml({
    eyebrow: "Alerta de Segurança · Flowik CRM",
    title: "O e-mail da sua conta foi alterado",
    bodyHtml: `
      <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#334155;">
        ${greeting} Confirmamos uma solicitação de alteração do endereço de e-mail da sua conta Flowik CRM em <strong>${escapeEmailHtml(nowLabel)}</strong>.
      </p>
      <div style="margin:0 0 16px;padding:14px 16px;border-radius:10px;background-color:#FEF2F2;border:1px solid #FECACA;">
        <p style="margin:0;font-size:13px;color:#991B1B;">
          <strong>Novo e-mail vinculado:</strong> ${escapeEmailHtml(params.newEmailMasked)}
        </p>
      </div>
      ${ipLine}
      <p style="margin:0;font-size:13px;line-height:1.6;color:#475569;">
        Se foi você, nenhuma ação adicional é necessária. Se você <strong>não reconhece</strong> esta alteração, entre em contato imediatamente com nosso suporte em <a href="mailto:support@flowik.online" style="color:#2563EB;font-weight:600;">support@flowik.online</a> para bloquear e recuperar sua conta.
      </p>`,
    footerNote: "Este é um alerta automático de segurança enviado ao seu endereço anterior.",
  });

  const text = [
    params.userName ? `Olá, ${params.userName.trim()}!` : "Olá!",
    "",
    `O e-mail da sua conta Flowik CRM foi alterado em ${nowLabel}.`,
    `Novo e-mail vinculado: ${params.newEmailMasked}`,
    "",
    "Se você não reconhece esta alteração, entre em contato imediatamente com support@flowik.online.",
  ].join("\n");

  return sendResendEmail({
    to: params.oldEmail,
    subject: "Alerta de segurança: e-mail da conta alterado | Flowik CRM",
    html,
    text,
  });
}

export async function sendPasswordChangedAlert(params: {
  email: string;
  userName?: string | null;
  ipAddress?: string | null;
}): Promise<boolean> {
  const nowLabel = new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const greeting = params.userName ? `Olá, ${escapeEmailHtml(params.userName.trim())}!` : "Olá!";
  const ipLine = params.ipAddress
    ? `<p style="margin:0 0 10px;font-size:13px;color:#475569;">Endereço IP aproximado: <strong style="color:#0F172A;">${escapeEmailHtml(params.ipAddress)}</strong></p>`
    : "";

  const html = buildWhiteEmailHtml({
    eyebrow: "Alerta de Segurança · Flowik CRM",
    title: "Sua senha foi alterada",
    bodyHtml: `
      <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#334155;">
        ${greeting} A senha da sua conta Flowik CRM foi atualizada com sucesso em <strong>${escapeEmailHtml(nowLabel)}</strong>.
      </p>
      ${ipLine}
      <p style="margin:0;font-size:13px;line-height:1.6;color:#475569;">
        Se você <strong>não realizou</strong> esta alteração, redefina sua senha imediatamente ou contate <a href="mailto:support@flowik.online" style="color:#2563EB;font-weight:600;">support@flowik.online</a>.
      </p>`,
    footerNote: "Por segurança, recomendamos ativar a autenticação em dois fatores (2FA).",
  });

  const text = [
    params.userName ? `Olá, ${params.userName.trim()}!` : "Olá!",
    "",
    `A senha da sua conta Flowik CRM foi alterada em ${nowLabel}.`,
    "Se você não reconhece esta alteração, entre em contato imediatamente com support@flowik.online.",
  ].join("\n");

  return sendResendEmail({
    to: params.email,
    subject: "Alerta de segurança: senha alterada | Flowik CRM",
    html,
    text,
  });
}

export async function sendAccountDeletedLgpdEmail(params: {
  email: string;
  userName?: string | null;
  protocolId: string;
}): Promise<boolean> {
  const nowLabel = new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const greeting = params.userName ? `Olá, ${escapeEmailHtml(params.userName.trim())}!` : "Olá!";

  const html = buildWhiteEmailHtml({
    eyebrow: "Privacidade e LGPD · Flowik CRM",
    title: "Confirmação de exclusão de conta",
    bodyHtml: `
      <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#334155;">
        ${greeting} Conforme sua solicitação em <strong>${escapeEmailHtml(nowLabel)}</strong> (protocolo <strong>${escapeEmailHtml(params.protocolId)}</strong>), seus dados pessoais e sensíveis foram removidos ou anonimizados do Flowik CRM.
      </p>
      <div style="margin:0 0 16px;padding:14px 16px;border-radius:10px;background-color:#F8FAFC;border:1px solid #E2E8F0;font-size:13px;color:#334155;line-height:1.6;">
        <p style="margin:0 0 6px;"><strong>Retenções obrigatórias por lei (LGPD, art. 16, I):</strong></p>
        <ul style="margin:0;padding-left:18px;color:#475569;">
          <li>Documentos fiscais e registros de pagamento: 5 anos (CTN / legislação fiscal).</li>
          <li>Registros mínimos de acesso e segurança anonimizados: 6 meses (Marco Civil da Internet, art. 15).</li>
          <li>Comprovante deste pedido de exclusão e aceites de termos: 5 anos (prestação de contas LGPD).</li>
        </ul>
      </div>
      <p style="margin:0;font-size:13px;color:#475569;">
        Em caso de dúvidas, fale com nosso encarregado de dados (DPO) em <a href="mailto:support@flowik.online" style="color:#2563EB;font-weight:600;">support@flowik.online</a>.
      </p>`,
    footerNote: "Este é o último e-mail referente à conta encerrada.",
  });

  const text = [
    params.userName ? `Olá, ${params.userName.trim()}!` : "Olá!",
    "",
    `Sua conta no Flowik CRM foi excluída em ${nowLabel}. Protocolo: ${params.protocolId}.`,
    "Seus dados pessoais foram apagados/anonimizados. Apenas registros exigidos por lei permanecem retidos pelo prazo legal (fiscal: 5 anos; logs de acesso anonimizados: 6 meses; comprovante de exclusão/termos: 5 anos).",
    "Contato DPO: support@flowik.online",
  ].join("\n");

  return sendResendEmail({
    to: params.email,
    subject: "Confirmação de exclusão de conta (LGPD) | Flowik CRM",
    html,
    text,
  });
}

export function maskEmailAddress(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return "***";
  const prefix = local.slice(0, Math.min(2, local.length));
  return `${prefix}***@${domain}`;
}
