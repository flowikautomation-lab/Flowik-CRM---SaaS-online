export interface WhiteEmailLayoutOptions {
  eyebrow?: string;
  title: string;
  bodyHtml: string;
  footerNote?: string;
}

export function escapeEmailHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Clean light/white transactional email layout shared across all Resend emails.
 */
export function buildWhiteEmailHtml(opts: WhiteEmailLayoutOptions): string {
  const eyebrow = escapeEmailHtml(opts.eyebrow || "FLOWIK CRM");
  const title = escapeEmailHtml(opts.title);
  const footerNote = opts.footerNote
    ? `<p style="margin:20px 0 0;padding-top:16px;border-top:1px solid #E2E8F0;font-size:12px;line-height:1.5;color:#64748B;">${opts.footerNote}</p>`
    : "";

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
        <p style="margin:0 0 10px;font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#2563EB;">${eyebrow}</p>
        <h1 style="margin:0 0 14px;font-size:22px;font-weight:700;line-height:1.3;color:#0F172A;">${title}</h1>
        ${opts.bodyHtml}
        ${footerNote}
      </td>
    </tr>
  </table>
  <p style="max-width:560px;margin:16px auto 0;text-align:center;font-size:11px;color:#94A3B8;">
    Flowik CRM · Atendimento inteligente 24h para Vendas, Pós-vendas e Suporte
  </p>
</body>
</html>`;
}
