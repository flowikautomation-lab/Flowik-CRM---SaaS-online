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

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function buildTeamInviteHtml(params: {
  companyName: string;
  inviterName: string;
  roleLabel: string;
  teamNames: string[];
  inviteUrl: string;
  expiresDays: number;
}): string {
  const company = escapeHtml(params.companyName);
  const inviter = escapeHtml(params.inviterName);
  const role = escapeHtml(params.roleLabel);
  const url = escapeHtml(params.inviteUrl);
  const teamsLine =
    params.teamNames.length > 0
      ? `<p style="margin:0 0 18px;font-size:13px;line-height:1.5;color:#A4ABB8;">Equipes vinculadas: <strong style="color:#F8F9FB;">${params.teamNames.map(escapeHtml).join(", ")}</strong></p>`
      : "";

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /></head>
<body style="margin:0;padding:24px;background-color:#0D0D12;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#F8F9FB;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:540px;margin:0 auto;background-color:#14161F;border:1px solid #272835;border-radius:16px;padding:32px;">
    <tr>
      <td>
        <p style="margin:0 0 8px;font-size:13px;font-weight:600;letter-spacing:0.04em;color:#40C4AA;">FLOWIK CRM</p>
        <h1 style="margin:0 0 12px;font-size:22px;font-weight:600;color:#F8F9FB;">Você foi convidado para a empresa ${company}</h1>
        <p style="margin:0 0 16px;font-size:14px;line-height:1.55;color:#A4ABB8;">
          <strong style="color:#F8F9FB;">${inviter}</strong> convidou você para acessar o workspace <strong style="color:#F8F9FB;">${company}</strong> com o papel de <strong style="color:#F8F9FB;">${role}</strong>.
        </p>
        ${teamsLine}
        <div style="margin:24px 0;">
          <a href="${url}" style="display:inline-block;padding:12px 24px;border-radius:10px;background-color:#F8F9FB;color:#0D0D12;font-size:14px;font-weight:600;text-decoration:none;">
            Aceitar convite e criar senha
          </a>
        </div>
        <p style="margin:0 0 10px;font-size:12px;line-height:1.5;color:#808897;">
          Ao abrir o link, seu e-mail já estará preenchido: você só precisará criar uma senha e confirmar seu e-mail com o código de 6 dígitos.
        </p>
        <p style="margin:0;font-size:12px;line-height:1.5;color:#808897;">
          Este convite expira em ${params.expiresDays} dias. A assinatura da empresa é gerenciada pelo administrador que enviou o convite.
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`;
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
      subject: `Convite para ${params.companyName} — Flowik CRM`,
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
