import crypto from "node:crypto";
import { readServerEnv } from "@/lib/env";

export const INVITE_EXPIRES_DAYS = 7;

export function generateInviteToken(): { rawToken: string; tokenHash: string } {
  const rawToken = crypto.randomBytes(32).toString("base64url");
  return { rawToken, tokenHash: hashInviteToken(rawToken) };
}

export function hashInviteToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken.trim(), "utf8").digest("hex");
}

import { buildWhiteEmailHtml, escapeEmailHtml } from "@/lib/email/light-template";

function buildTeamInviteHtml(params: {
  companyName: string;
  inviterName: string;
  roleLabel: string;
  teamNames: string[];
  inviteUrl: string;
  expiresDays: number;
}): string {
  const company = escapeEmailHtml(params.companyName);
  const inviter = escapeEmailHtml(params.inviterName);
  const role = escapeEmailHtml(params.roleLabel);
  const url = escapeEmailHtml(params.inviteUrl);
  const teamsLine =
    params.teamNames.length > 0
      ? `<p style="margin:0 0 18px;font-size:13px;line-height:1.55;color:#475569;">Equipes vinculadas: <strong style="color:#0F172A;">${params.teamNames.map(escapeEmailHtml).join(", ")}</strong></p>`
      : "";

  return buildWhiteEmailHtml({
    eyebrow: "Flowik CRM",
    title: `Você foi convidado para ${company}`,
    bodyHtml: `
      <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#475569;">
        <strong style="color:#0F172A;">${inviter}</strong> convidou você para acessar o workspace <strong style="color:#0F172A;">${company}</strong> com o papel de <strong style="color:#0F172A;">${role}</strong>.
      </p>
      ${teamsLine}
      <div style="margin:24px 0;">
        <a href="${url}" style="display:inline-block;padding:12px 24px;border-radius:10px;background-color:#2563EB;color:#FFFFFF;font-size:14px;font-weight:600;text-decoration:none;">
          Aceitar convite e criar senha
        </a>
      </div>
      <p style="margin:0;font-size:13px;line-height:1.55;color:#475569;">
        Ao abrir o link, seu e-mail já estará preenchido. Você só precisará criar uma senha e confirmar com o código de 6 dígitos.
      </p>`,
    footerNote: `Este convite expira em ${params.expiresDays} dias. A assinatura da empresa é gerenciada pelo administrador que enviou o convite.`,
  });
}

export async function sendTeamInviteEmail(params: {
  to: string;
  companyName: string;
  inviterName: string;
  role: string;
  teamNames: string[];
  inviteUrl: string;
}): Promise<{ delivered: boolean; error?: string }> {
  const apiKey = readServerEnv("RESEND_API_KEY") || readServerEnv("EMAIL_PROVIDER_API_KEY");
  const from = readServerEnv("EMAIL_FROM_ADDRESS") || "Flowik CRM <noreply@flowik.online>";
  if (!apiKey) {
    return { delivered: false, error: "RESEND_NOT_CONFIGURED" };
  }

  const roleLabel =
    params.role === "owner" ? "Owner" : params.role === "admin" ? "Administrador" : "Agente";

  const text = [
    `Você foi convidado para a empresa ${params.companyName} no Flowik CRM!`,
    `${params.inviterName} convidou você com o papel de ${roleLabel}.`,
    params.teamNames.length > 0 ? `Equipes: ${params.teamNames.join(", ")}` : "",
    "",
    `Acesse para criar sua senha e confirmar seu e-mail: ${params.inviteUrl}`,
    "",
    `Este convite expira em ${INVITE_EXPIRES_DAYS} dias.`,
  ]
    .filter(Boolean)
    .join("\n");

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    redirect: "manual",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [params.to.trim().toLowerCase()],
      subject: `Convite para ${params.companyName} | Flowik CRM`,
      html: buildTeamInviteHtml({
        companyName: params.companyName,
        inviterName: params.inviterName,
        roleLabel,
        teamNames: params.teamNames,
        inviteUrl: params.inviteUrl,
        expiresDays: INVITE_EXPIRES_DAYS,
      }),
      text,
    }),
    cache: "no-store",
  });

  if (res.status >= 300 && res.status < 400) {
    return { delivered: false, error: `RESEND_REDIRECT_${res.status}` };
  }
  if (!res.ok) {
    return { delivered: false, error: `RESEND_HTTP_${res.status}` };
  }
  return { delivered: true };
}
