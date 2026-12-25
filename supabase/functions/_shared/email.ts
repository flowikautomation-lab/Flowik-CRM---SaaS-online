export type EmailLocale = "en" | "es" | "pt-BR";

export type NotificationTemplate =
  | "account_created"
  | "payment_confirmed"
  | "subscription_activated"
  | "payment_failed"
  | "subscription_canceled"
  | "billing_updated";

interface EmailPayload {
  subject: string;
  html: string;
}

const TEMPLATES: Record<
  NotificationTemplate,
  Record<EmailLocale, (vars: { name?: string; orgName?: string; planName?: string }) => EmailPayload>
> = {
  account_created: {
    en: ({ name }) => ({
      subject: "Welcome to FLOWIK CRM",
      html: `<p>Hello ${name || "there"},</p><p>Your FLOWIK CRM account has been created. Complete your subscription checkout to activate your organization workspace.</p>`,
    }),
    es: ({ name }) => ({
      subject: "Bienvenido a FLOWIK CRM",
      html: `<p>Hola ${name || ""},</p><p>Tu cuenta en FLOWIK CRM fue creada. Completa el checkout de tu suscripción para activar tu espacio de trabajo.</p>`,
    }),
    "pt-BR": ({ name }) => ({
      subject: "Bem-vindo ao FLOWIK CRM",
      html: `<p>Olá ${name || ""},</p><p>Sua conta no FLOWIK CRM foi criada. Conclua o checkout da assinatura para ativar o ambiente da sua organização.</p>`,
    }),
  },
  payment_confirmed: {
    en: ({ planName }) => ({
      subject: "Payment confirmed — FLOWIK CRM",
      html: `<p>Your monthly payment for the <strong>${planName || "FLOWIK CRM"}</strong> plan has been confirmed.</p>`,
    }),
    es: ({ planName }) => ({
      subject: "Pago confirmado — FLOWIK CRM",
      html: `<p>Tu pago mensual para el plan <strong>${planName || "FLOWIK CRM"}</strong> ha sido confirmado.</p>`,
    }),
    "pt-BR": ({ planName }) => ({
      subject: "Pagamento confirmado — FLOWIK CRM",
      html: `<p>Seu pagamento mensal do plano <strong>${planName || "FLOWIK CRM"}</strong> foi confirmado.</p>`,
    }),
  },
  subscription_activated: {
    en: ({ orgName, planName }) => ({
      subject: "Your FLOWIK CRM workspace is active",
      html: `<p>Your subscription (${planName || "FLOWIK CRM"}) for <strong>${orgName || "your organization"}</strong> is now active. You can now complete onboarding and access your CRM.</p>`,
    }),
    es: ({ orgName, planName }) => ({
      subject: "Tu espacio en FLOWIK CRM está activo",
      html: `<p>Tu suscripción (${planName || "FLOWIK CRM"}) para <strong>${orgName || "tu organización"}</strong> ya está activa. Ya puedes completar el onboarding y acceder al CRM.</p>`,
    }),
    "pt-BR": ({ orgName, planName }) => ({
      subject: "Seu ambiente no FLOWIK CRM está ativo",
      html: `<p>Sua assinatura (${planName || "FLOWIK CRM"}) para <strong>${orgName || "sua organização"}</strong> está ativa. Agora você pode concluir o onboarding e acessar o CRM.</p>`,
    }),
  },
  payment_failed: {
    en: ({ orgName }) => ({
      subject: "Action required: Payment failed — FLOWIK CRM",
      html: `<p>We could not process the recurring payment for <strong>${orgName || "your organization"}</strong>. Please update your payment method in the Billing Portal to avoid interruption.</p>`,
    }),
    es: ({ orgName }) => ({
      subject: "Acción requerida: Pago fallido — FLOWIK CRM",
      html: `<p>No pudimos procesar el pago recurrente de <strong>${orgName || "tu organización"}</strong>. Actualiza tu método de pago en el Portal de Facturación.</p>`,
    }),
    "pt-BR": ({ orgName }) => ({
      subject: "Ação necessária: Falha no pagamento — FLOWIK CRM",
      html: `<p>Não foi possível processar o pagamento recorrente de <strong>${orgName || "sua organização"}</strong>. Atualize sua forma de pagamento no Portal de Cobrança.</p>`,
    }),
  },
  subscription_canceled: {
    en: ({ orgName }) => ({
      subject: "Subscription canceled — FLOWIK CRM",
      html: `<p>The subscription for <strong>${orgName || "your organization"}</strong> has been canceled. You can reactivate anytime from your Billing page.</p>`,
    }),
    es: ({ orgName }) => ({
      subject: "Suscripción cancelada — FLOWIK CRM",
      html: `<p>La suscripción de <strong>${orgName || "tu organización"}</strong> ha sido cancelada. Puedes reactivarla cuando quieras desde Facturación.</p>`,
    }),
    "pt-BR": ({ orgName }) => ({
      subject: "Assinatura cancelada — FLOWIK CRM",
      html: `<p>A assinatura de <strong>${orgName || "sua organização"}</strong> foi cancelada. Você pode reativá-la a qualquer momento na página de Cobrança.</p>`,
    }),
  },
  billing_updated: {
    en: ({ orgName }) => ({
      subject: "Billing details updated — FLOWIK CRM",
      html: `<p>The billing configuration for <strong>${orgName || "your organization"}</strong> has been updated.</p>`,
    }),
    es: ({ orgName }) => ({
      subject: "Facturación actualizada — FLOWIK CRM",
      html: `<p>La configuración de facturación de <strong>${orgName || "tu organización"}</strong> fue actualizada.</p>`,
    }),
    "pt-BR": ({ orgName }) => ({
      subject: "Cobrança atualizada — FLOWIK CRM",
      html: `<p>A configuração de cobrança de <strong>${orgName || "sua organização"}</strong> foi atualizada.</p>`,
    }),
  },
};

function wrapWhiteEmail(subject: string, innerHtml: string): string {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="color-scheme" content="light" />
  <meta name="supported-color-schemes" content="light" />
</head>
<body style="margin:0;padding:32px 16px;background-color:#F8FAFC;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;color:#0F172A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background-color:#FFFFFF;border:1px solid #E2E8F0;border-radius:16px;box-shadow:0 4px 16px rgba(15,23,42,0.04);">
    <tr>
      <td style="padding:32px 32px 28px;">
        <p style="margin:0 0 10px;font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#2563EB;">FLOWIK CRM</p>
        <h1 style="margin:0 0 14px;font-size:20px;font-weight:700;line-height:1.3;color:#0F172A;">${subject}</h1>
        <div style="font-size:14px;line-height:1.6;color:#475569;">${innerHtml}</div>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function sendTransactionalEmail(params: {
  to: string;
  locale?: string | null;
  template: NotificationTemplate;
  vars?: { name?: string; orgName?: string; planName?: string };
}): Promise<{ sent: boolean; reason?: string }> {
  const apiKey = Deno.env.get("EMAIL_PROVIDER_API_KEY");
  const from = Deno.env.get("EMAIL_FROM_ADDRESS") ?? "noreply@flowik.com";

  if (!apiKey) {
    console.log(
      JSON.stringify({
        level: "info",
        event: "email_skipped_missing_key",
        template: params.template,
        to: params.to,
      })
    );
    return { sent: false, reason: "EMAIL_PROVIDER_API_KEY not configured" };
  }

  const locale: EmailLocale =
    params.locale === "es" || params.locale === "pt-BR" ? params.locale : "en";
  const payload = TEMPLATES[params.template][locale](params.vars ?? {});

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [params.to],
      subject: payload.subject,
      html: wrapWhiteEmail(payload.subject, payload.html),
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    console.error("Email send failed:", errText);
    return { sent: false, reason: errText };
  }

  return { sent: true };
}
