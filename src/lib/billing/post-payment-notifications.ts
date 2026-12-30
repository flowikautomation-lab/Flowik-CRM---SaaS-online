import type { SupabaseClient } from "@supabase/supabase-js";
import { readServerEnv } from "@/lib/env";
import { buildWhiteEmailHtml, escapeEmailHtml } from "@/lib/email/light-template";
import {
  dispatchWhatsAppAlert,
  sendPlanPurchaseWhatsAppCongratulations,
} from "@/lib/alerts/notify-owner";

const OWNER_TENANT_FALLBACK = "00000000-0000-0000-0000-000000000001";
const DEFAULT_OWNER_WHATSAPP = "5541987850821@c.us";

function resolveAppOrigin(): string {
  const configured =
    readServerEnv("NEXT_PUBLIC_APP_URL") ||
    readServerEnv("FLOWIK_APP_URL") ||
    "https://flowik.online";
  return configured.trim().replace(/\/+$/, "");
}

function formatPlanLabel(planSlug?: string | null): string {
  const s = String(planSlug || "professional").toLowerCase().trim();
  if (s === "start" || s === "starter") return "Start";
  if (s === "business") return "Business";
  return "Professional";
}

function formatIntervalLabel(interval?: string | null): string {
  const s = String(interval || "monthly").toLowerCase().trim();
  if (s === "annual" || s === "year" || s === "yearly") return "Anual";
  if (s === "biennial" || s === "24m") return "24 meses";
  return "Mensal";
}

function formatMoneyMinor(amountMinor?: number | null, currency?: string | null): string | null {
  if (typeof amountMinor !== "number" || !Number.isFinite(amountMinor) || amountMinor <= 0) {
    return null;
  }
  const curr = String(currency || "brl").toUpperCase();
  const locale = curr === "BRL" ? "pt-BR" : curr === "EUR" ? "es-ES" : "en-US";
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: curr,
    }).format(amountMinor / 100);
  } catch {
    return `${curr} ${(amountMinor / 100).toFixed(2)}`;
  }
}

export async function sendPlanPurchaseThankYouEmail(params: {
  to: string;
  buyerName?: string | null;
  planSlug?: string | null;
  billingInterval?: string | null;
  amountMinor?: number | null;
  currency?: string | null;
}): Promise<boolean> {
  const apiKey = readServerEnv("RESEND_API_KEY") || readServerEnv("EMAIL_PROVIDER_API_KEY");
  const from =
    readServerEnv("EMAIL_FROM_ADDRESS") || "Flowik CRM <noreply@flowik.online>";
  const normalizedTo = params.to.trim().toLowerCase();
  if (!apiKey || !normalizedTo || !normalizedTo.includes("@")) return false;

  const firstName = params.buyerName?.trim().split(/\s+/)[0] || "";
  const safeGreeting = firstName ? `Parabéns, ${escapeEmailHtml(firstName)}!` : "Parabéns!";
  const planName = formatPlanLabel(params.planSlug);
  const intervalLabel = formatIntervalLabel(params.billingInterval);
  const amountFormatted = formatMoneyMinor(params.amountMinor, params.currency);
  const appOrigin = resolveAppOrigin();
  const crmUrl = `${appOrigin}/crm/dashboard`;

  const summaryRows = [
    ["Plano ativo", planName],
    ["Ciclo", intervalLabel],
    ...(amountFormatted ? [["Valor confirmado", amountFormatted]] : []),
    ["Status", "Ativo e liberado"],
  ]
    .map(
      ([label, val]) =>
        `<tr><td style="padding:8px 12px;border-bottom:1px solid #E2E8F0;font-weight:600;color:#0F172A;width:150px;">${escapeEmailHtml(
          label
        )}</td><td style="padding:8px 12px;border-bottom:1px solid #E2E8F0;color:#334155;">${escapeEmailHtml(
          val
        )}</td></tr>`
    )
    .join("");

  const html = buildWhiteEmailHtml({
    eyebrow: "Pagamento confirmado · Flowik CRM",
    title: `${safeGreeting} Seu plano ${escapeEmailHtml(planName)} está ativo`,
    bodyHtml: `
      <p style="margin:0 0 16px;font-size:14px;line-height:1.65;color:#475569;">
        Muito obrigado por confiar no <strong style="color:#0F172A;">Flowik CRM</strong>! Confirmamos o seu pagamento via Stripe e todos os recursos do seu plano já estão desbloqueados.
      </p>
      <table style="width:100%;border-collapse:collapse;border:1px solid #E2E8F0;border-radius:10px;overflow:hidden;font-size:13px;margin:16px 0 20px;">
        ${summaryRows}
      </table>
      <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 18px;">
        <tr>
          <td style="border-radius:10px;background-color:#111827;">
            <a href="${escapeEmailHtml(crmUrl)}" style="display:inline-block;padding:12px 22px;font-size:13px;font-weight:600;color:#FFFFFF;text-decoration:none;border-radius:10px;">
              Acessar meu CRM agora
            </a>
          </td>
        </tr>
      </table>
      <p style="margin:0;font-size:13px;line-height:1.6;color:#475569;">
        Precisa de ajuda para configurar seus agentes ou automações? Fale conosco pelo WhatsApp
        <a href="https://wa.me/5541987850821" style="color:#2563EB;text-decoration:none;font-weight:600;">+55 41 98785-0821</a>.
      </p>`,
    footerNote:
      "Você recebeu este e-mail porque sua assinatura no Flowik CRM foi confirmada pela Stripe. Suporte: support@flowik.online.",
  });

  const text = [
    firstName ? `Parabéns, ${firstName}!` : "Parabéns!",
    "",
    `Muito obrigado por assinar o Flowik CRM! Seu plano ${planName} (${intervalLabel}) já está ativo e liberado.`,
    amountFormatted ? `Valor confirmado: ${amountFormatted}` : "",
    "",
    `Acesse seu painel: ${crmUrl}`,
    "Suporte via WhatsApp: https://wa.me/5541987850821 | support@flowik.online",
  ]
    .filter(Boolean)
    .join("\n");

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey.trim()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [normalizedTo],
        subject: `Parabéns! Seu plano Flowik CRM ${planName} está ativo`,
        html,
        text,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      console.warn("[post-payment-email] Resend returned HTTP", res.status);
    }
    return res.ok;
  } catch (err) {
    console.warn("[post-payment-email] Error sending email:", err instanceof Error ? err.message : String(err));
    return false;
  }
}

export async function resolveSuperAdminWahaSession(
  admin: SupabaseClient
): Promise<string | null> {
  try {
    const { data: superProfiles } = await admin
      .from("profiles")
      .select("id")
      .eq("is_super_admin", true)
      .limit(10);

    const superUserIds = (superProfiles || [])
      .map((p) => String(p.id || ""))
      .filter(Boolean);

    const superTenantIds = new Set<string>([OWNER_TENANT_FALLBACK]);

    if (superUserIds.length > 0) {
      const [{ data: orgMembers }, { data: tenantMembers }] = await Promise.all([
        admin
          .from("organization_members")
          .select("organization_id")
          .in("user_id", superUserIds)
          .limit(20),
        admin
          .from("tenant_members")
          .select("tenant_id")
          .in("user_id", superUserIds)
          .limit(20),
      ]);

      for (const tm of tenantMembers || []) {
        if (tm?.tenant_id) superTenantIds.add(String(tm.tenant_id));
      }

      const orgIds = (orgMembers || [])
        .map((m) => String(m.organization_id || ""))
        .filter(Boolean);
      if (orgIds.length > 0) {
        const { data: orgTenants } = await admin
          .from("tenants")
          .select("id")
          .in("organization_id", orgIds)
          .limit(20);
        for (const t of orgTenants || []) {
          if (t?.id) superTenantIds.add(String(t.id));
        }
      }
    }

    const { data: activeSess } = await admin
      .from("whatsapp_sessions")
      .select("waha_session_name, session_name")
      .in("tenant_id", Array.from(superTenantIds))
      .or("connection_status.eq.connected,status.eq.WORKING")
      .order("atualizado_em", { ascending: false })
      .limit(1)
      .maybeSingle();

    const resolved = String(
      activeSess?.waha_session_name || activeSess?.session_name || ""
    ).trim();
    return resolved || (readServerEnv("FLOWIK_OWNER_WAHA_SESSION") || "default").trim();
  } catch {
    return (readServerEnv("FLOWIK_OWNER_WAHA_SESSION") || "default").trim();
  }
}

export async function resolveBuyerContactInfo(
  admin: SupabaseClient,
  organizationId: string,
  fallbackUserId?: string | null
): Promise<{
  email: string | null;
  name: string | null;
  phone: string | null;
}> {
  let ownerId = fallbackUserId || null;
  if (!ownerId) {
    const { data: orgRow } = await admin
      .from("organizations")
      .select("owner_id")
      .eq("id", organizationId)
      .maybeSingle();
    ownerId = orgRow?.owner_id ? String(orgRow.owner_id) : null;
  }

  let email: string | null = null;
  let name: string | null = null;
  let phone: string | null = null;

  if (ownerId) {
    const { data: profile } = await admin
      .from("profiles")
      .select("email, full_name, nome, phone, telefone, whatsapp")
      .eq("id", ownerId)
      .maybeSingle();
    if (profile) {
      email = (profile as { email?: string | null }).email || null;
      name =
        (profile as { full_name?: string | null; nome?: string | null }).full_name ||
        (profile as { nome?: string | null }).nome ||
        null;
      phone =
        (profile as { whatsapp?: string | null; telefone?: string | null; phone?: string | null })
          .whatsapp ||
        (profile as { telefone?: string | null }).telefone ||
        (profile as { phone?: string | null }).phone ||
        null;
    }

    if (!email || !phone) {
      try {
        const { data: authData } = await admin.auth.admin.getUserById(ownerId);
        if (authData?.user) {
          if (!email) email = authData.user.email || null;
          const meta = authData.user.user_metadata || {};
          if (!name) {
            name =
              (meta.full_name as string | undefined) ||
              (meta.name as string | undefined) ||
              (meta.nome as string | undefined) ||
              null;
          }
          if (!phone) {
            phone =
              authData.user.phone ||
              (meta.whatsapp as string | undefined) ||
              (meta.phone as string | undefined) ||
              (meta.telefone as string | undefined) ||
              null;
          }
        }
      } catch {
        // non-fatal
      }
    }
  }

  if (!phone) {
    const { data: tenantRow } = await admin
      .from("tenants")
      .select("telefone_whatsapp, business_phone, onboarding_qualification")
      .eq("organization_id", organizationId)
      .limit(1)
      .maybeSingle();
    if (tenantRow) {
      const qual = (tenantRow as { onboarding_qualification?: Record<string, unknown> | null })
        .onboarding_qualification;
      phone =
        (tenantRow as { telefone_whatsapp?: string | null }).telefone_whatsapp ||
        (tenantRow as { business_phone?: string | null }).business_phone ||
        (typeof qual?.whatsapp === "string" ? qual.whatsapp : null) ||
        (typeof qual?.phone === "string" ? qual.phone : null) ||
        null;
    }
  }

  return {
    email: email ? email.trim() : null,
    name: name ? name.trim() : null,
    phone: phone ? phone.trim() : null,
  };
}

export async function dispatchPostPaymentNotifications(params: {
  admin: SupabaseClient;
  stripeEventId: string;
  organizationId: string;
  planSlug?: string | null;
  billingInterval?: string | null;
  amountMinor?: number | null;
  currency?: string | null;
  buyerEmailHint?: string | null;
  buyerUserIdHint?: string | null;
}): Promise<{
  skippedDuplicate: boolean;
  emailSent: boolean;
  whatsappBuyerSent: boolean;
  whatsappOwnerSent: boolean;
}> {
  const { data: subRow } = await params.admin
    .from("subscriptions")
    .select("id, metadata")
    .eq("organization_id", params.organizationId)
    .maybeSingle();

  const existingMeta =
    subRow?.metadata && typeof subRow.metadata === "object"
      ? (subRow.metadata as Record<string, unknown>)
      : {};

  if (existingMeta.purchase_notified_event_id === params.stripeEventId) {
    return {
      skippedDuplicate: true,
      emailSent: false,
      whatsappBuyerSent: false,
      whatsappOwnerSent: false,
    };
  }

  const nowIso = new Date().toISOString();
  if (subRow?.id) {
    await params.admin
      .from("subscriptions")
      .update({
        metadata: {
          ...existingMeta,
          purchase_notified_event_id: params.stripeEventId,
          purchase_notified_at: nowIso,
        },
      })
      .eq("id", subRow.id);
  }

  const contact = await resolveBuyerContactInfo(
    params.admin,
    params.organizationId,
    params.buyerUserIdHint
  );
  const recipientEmail = contact.email || params.buyerEmailHint || null;
  const planName = formatPlanLabel(params.planSlug);
  const intervalLabel = formatIntervalLabel(params.billingInterval);
  const amountFormatted = formatMoneyMinor(params.amountMinor, params.currency);

  const [emailSent, superSession] = await Promise.all([
    recipientEmail
      ? sendPlanPurchaseThankYouEmail({
          to: recipientEmail,
          buyerName: contact.name,
          planSlug: params.planSlug,
          billingInterval: params.billingInterval,
          amountMinor: params.amountMinor,
          currency: params.currency,
        })
      : Promise.resolve(false),
    resolveSuperAdminWahaSession(params.admin),
  ]);

  let whatsappBuyerSent = false;
  if (contact.phone) {
    const buyerRes = await sendPlanPurchaseWhatsAppCongratulations({
      buyerPhone: contact.phone,
      buyerName: contact.name,
      planName,
      billingIntervalLabel: intervalLabel,
      amountFormatted,
      sessionName: superSession,
    }).catch(() => ({ delivered: false }));
    whatsappBuyerSent = buyerRes.delivered;
  }

  const ownerChatId = (
    readServerEnv("FLOWIK_OWNER_WHATSAPP_CHAT_ID") || DEFAULT_OWNER_WHATSAPP
  ).trim();
  const ownerMessage = [
    "Nova venda confirmada no Flowik CRM!",
    `Cliente: ${contact.name || "Sem nome"}`,
    `E-mail: ${recipientEmail || "-"}`,
    contact.phone ? `WhatsApp: ${contact.phone}` : "",
    `Plano: ${planName} (${intervalLabel})`,
    amountFormatted ? `Valor: ${amountFormatted}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const ownerRes = await dispatchWhatsAppAlert({
    event: "plan_purchase_owner_alert",
    toChatId: ownerChatId,
    sessionName: superSession,
    data: {
      organization_id: params.organizationId,
      plan_slug: params.planSlug || null,
      amount_minor: params.amountMinor || null,
      currency: params.currency || null,
    },
    fallbackText: ownerMessage,
    message: ownerMessage,
  }).catch(() => ({ delivered: false }));

  return {
    skippedDuplicate: false,
    emailSent,
    whatsappBuyerSent,
    whatsappOwnerSent: ownerRes.delivered,
  };
}
