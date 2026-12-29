import { readServerEnv } from "@/lib/env";
import { buildWhiteEmailHtml, escapeEmailHtml } from "@/lib/email/light-template";

function resolveAppOrigin(): string {
  const configured =
    readServerEnv("NEXT_PUBLIC_APP_URL") ||
    readServerEnv("FLOWIK_APP_URL") ||
    "https://flowik.online";
  return configured.trim().replace(/\/+$/, "");
}

export async function sendWelcomeEmail(params: {
  to: string;
  fullName?: string | null;
}): Promise<void> {
  const apiKey = readServerEnv("RESEND_API_KEY") || readServerEnv("EMAIL_PROVIDER_API_KEY");
  const from =
    readServerEnv("EMAIL_FROM_ADDRESS") || "Flowik CRM <noreply@flowik.online>";

  if (!apiKey) return;

  const normalizedTo = params.to.trim().toLowerCase();
  if (!normalizedTo || !normalizedTo.includes("@")) return;

  const firstName = params.fullName
    ? params.fullName.trim().split(/\s+/)[0]
    : "";
  const safeGreeting = firstName
    ? `Olá, ${escapeEmailHtml(firstName)}!`
    : "Olá!";
  const appOrigin = resolveAppOrigin();
  const demoUrl = `${appOrigin}/?openDemo=1`;
  const crmUrl = `${appOrigin}/crm/dashboard`;

  const html = buildWhiteEmailHtml({
    eyebrow: "Bem-vindo ao Flowik CRM",
    title: "Sua conta está pronta para escalar seu atendimento",
    bodyHtml: `
      <p style="margin:0 0 16px;font-size:14px;line-height:1.65;color:#475569;">
        ${safeGreeting} É um prazer ter você com a gente no <strong style="color:#0F172A;">Flowik CRM</strong>.
        Agora você já pode conectar seu WhatsApp, configurar seu Agente de IA 24h, organizar seu funil e acompanhar suas conversas em tempo real.
      </p>
      <div style="margin:20px 0;padding:18px 20px;background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;">
        <p style="margin:0 0 8px;font-size:13px;font-weight:700;color:#0F172A;">Convite especial: demonstração gratuita</p>
        <p style="margin:0 0 16px;font-size:13px;line-height:1.55;color:#475569;">
          Quer configurar tudo com mais rapidez? Agende uma demonstração gratuita e guiada com nossa equipe para ver o Flowik CRM funcionando na prática para o seu negócio.
        </p>
        <table role="presentation" cellspacing="0" cellpadding="0">
          <tr>
            <td style="border-radius:10px;background-color:#111827;">
              <a href="${escapeEmailHtml(demoUrl)}" style="display:inline-block;padding:11px 20px;font-size:13px;font-weight:600;color:#FFFFFF;text-decoration:none;border-radius:10px;">
                Agendar demonstração gratuita
              </a>
            </td>
            <td style="width:10px;"></td>
            <td style="border-radius:10px;border:1px solid #CBD5E1;background-color:#FFFFFF;">
              <a href="${escapeEmailHtml(crmUrl)}" style="display:inline-block;padding:10px 18px;font-size:13px;font-weight:600;color:#0F172A;text-decoration:none;border-radius:10px;">
                Acessar o CRM
              </a>
            </td>
          </tr>
        </table>
      </div>
      <p style="margin:0;font-size:13px;line-height:1.6;color:#475569;">
        Se preferir falar diretamente pelo WhatsApp, nossa equipe também está disponível pelo número
        <a href="https://wa.me/5541987850821" style="color:#2563EB;text-decoration:none;font-weight:600;">+55 41 98785-0821</a>.
      </p>`,
    footerNote:
      "Você recebeu este e-mail porque criou e confirmou sua conta no Flowik CRM. Qualquer dúvida, responda para support@flowik.online.",
  });

  const text = [
    firstName ? `Olá, ${firstName}!` : "Olá!",
    "",
    "Bem-vindo ao Flowik CRM! Sua conta já está ativa e pronta para conectar seu WhatsApp, configurar seu Agente de IA 24h e acompanhar seus leads.",
    "",
    "Convite especial: agende uma demonstração gratuita e guiada com nossa equipe:",
    demoUrl,
    "",
    "Ou acesse direto o seu CRM:",
    crmUrl,
    "",
    "Dúvidas? WhatsApp: https://wa.me/5541987850821 | support@flowik.online",
  ].join("\n");

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [normalizedTo],
      subject: "Bem-vindo ao Flowik CRM! Agende sua demonstração gratuita",
      html,
      text,
    }),
    cache: "no-store",
  });

  if (!res.ok) {
    console.warn("[welcome-email] Resend returned HTTP", res.status);
  }
}
