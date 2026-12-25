import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { verifyCsrfOrigin } from "@/lib/security/session";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { assertSafeExternalUrl } from "@/lib/security/validation";
import { decryptField } from "@/lib/security/crypto";
import { readServerEnv } from "@/lib/env";
import { buildWhiteEmailHtml, escapeEmailHtml } from "@/lib/email/light-template";

const NO_STORE = { "Cache-Control": "no-store, private" };

const approveSchema = z.object({
  tenant_id: z.string().uuid(),
  action: z.enum(["approve", "reject"]),
  numero_nf: z.string().trim().max(64).optional(),
  pdf_url: z.string().trim().url().max(500).optional(),
  motivo: z.string().trim().max(300).optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "CSRF validation failed." }, { status: 403, headers: NO_STORE });
  }
  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: "ID de nota inválido." }, { status: 400, headers: NO_STORE });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400, headers: NO_STORE });
  }
  const parsed = approveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400, headers: NO_STORE });
  }

  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    return NextResponse.json({ error: "Serviço indisponível." }, { status: 503, headers: NO_STORE });
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401, headers: NO_STORE });
  }

  const [{ data: member }, { data: profile }] = await Promise.all([
    admin
      .from("tenant_members")
      .select("role, ativo")
      .eq("tenant_id", parsed.data.tenant_id)
      .eq("user_id", user.id)
      .maybeSingle(),
    admin.from("profiles").select("is_super_admin").eq("id", user.id).maybeSingle(),
  ]);
  const allowed =
    Boolean(profile?.is_super_admin) ||
    (member?.ativo !== false && (member?.role === "owner" || member?.role === "admin"));
  if (!allowed) {
    return NextResponse.json(
      { error: "Apenas Owner ou Admin podem aprovar Notas Fiscais." },
      { status: 403, headers: NO_STORE }
    );
  }

  const rl = await checkRateLimit("api", `invoice-approve:${user.id}`, { limit: 20, windowSeconds: 60 });
  if (!rl.allowed) return buildRateLimitResponse(rl);

  const { data: invoice } = await admin
    .from("invoice_records")
    .select("*")
    .eq("id", id)
    .eq("tenant_id", parsed.data.tenant_id)
    .maybeSingle();
  if (!invoice) {
    return NextResponse.json({ error: "Nota fiscal não encontrada." }, { status: 404, headers: NO_STORE });
  }

  const nowIso = new Date().toISOString();

  if (parsed.data.action === "reject") {
    const { data: rejected } = await admin
      .from("invoice_records")
      .update({
        status: "rejected",
        erro: parsed.data.motivo || "Recusada pelo gestor.",
        approved_by: user.id,
        approved_at: nowIso,
        atualizado_em: nowIso,
      })
      .eq("id", id)
      .eq("tenant_id", parsed.data.tenant_id)
      .select("*")
      .single();
    return NextResponse.json({ ok: true, invoice: rejected }, { headers: NO_STORE });
  }

  const { data: settings } = await admin
    .from("invoice_settings")
    .select("*")
    .eq("tenant_id", parsed.data.tenant_id)
    .maybeSingle();

  let numeroNf = parsed.data.numero_nf || invoice.numero_nf || `NF-${Date.now().toString().slice(-6)}`;
  let pdfUrl = parsed.data.pdf_url || invoice.pdf_url || null;
  let xmlUrl = invoice.xml_url || null;
  let providerRef = invoice.provider_ref || null;
  let status: "issued" | "sent" | "failed" = "issued";
  let lastErr: string | null = null;

  // Dispatch to external fiscal provider / webhook when configured
  if (settings?.provider !== "manual" && settings?.webhook_url) {
    try {
      const safeUrl = assertSafeExternalUrl(settings.webhook_url);
      let bearerToken = "";
      if (settings.api_token_encrypted) {
        try {
          bearerToken = decryptField(settings.api_token_encrypted, `invoice:${parsed.data.tenant_id}`);
        } catch {
          bearerToken = "";
        }
      }
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10_000);
      const res = await fetch(safeUrl.toString(), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {}),
        },
        body: JSON.stringify({
          ambiente: settings.ambiente,
          provider: settings.provider,
          prestador: {
            cnpj: settings.cnpj,
            razao_social: settings.razao_social,
            inscricao_municipal: settings.inscricao_municipal,
            codigo_servico: settings.codigo_servico,
            serie: settings.serie,
            aliquota_iss: settings.aliquota_iss,
          },
          tomador: {
            nome: invoice.cliente_nome,
            documento: invoice.cliente_documento,
            email: invoice.cliente_email,
            telefone: invoice.cliente_telefone,
          },
          servico: {
            descricao: invoice.descricao_servico,
            valor: Number(invoice.valor),
          },
        }),
        redirect: "manual",
        signal: controller.signal,
      }).finally(() => clearTimeout(timer));

      if (res.ok) {
        const json = (await res.json().catch(() => ({}))) as {
          numero?: string;
          numero_nf?: string;
          pdf_url?: string;
          xml_url?: string;
          id?: string;
        };
        numeroNf = json.numero_nf || json.numero || numeroNf;
        pdfUrl = json.pdf_url || pdfUrl;
        xmlUrl = json.xml_url || xmlUrl;
        providerRef = json.id || providerRef;
      } else {
        status = "failed";
        lastErr = `Provedor fiscal respondeu HTTP ${res.status}`;
      }
    } catch (err) {
      status = "failed";
      lastErr = err instanceof Error ? err.message : "Falha ao comunicar com provedor fiscal.";
    }
  }

  let sentWhatsappAt: string | null = null;
  let sentEmailAt: string | null = null;

  const valueFormatted = `R$ ${Number(invoice.valor).toFixed(2).replace(".", ",")}`;
  const templateMsg =
    settings?.mensagem_envio ||
    "Olá {nome}! Sua Nota Fiscal #{numero} no valor de {valor} foi emitida. Acesse aqui: {link}";
  const msgText = templateMsg
    .replace(/\{nome\}/gi, (invoice.cliente_nome || "cliente").split(" ")[0])
    .replace(/\{numero\}/gi, numeroNf)
    .replace(/\{valor\}/gi, valueFormatted)
    .replace(/\{link\}/gi, pdfUrl || "enviada em anexo")
    .trim();

  if (status !== "failed" && settings?.auto_send_whatsapp && invoice.cliente_telefone) {
    const wahaBase = (readServerEnv("WAHA_BASE_URL") || "").replace(/\/+$/, "");
    const wahaKey = readServerEnv("WAHA_API_KEY") || "";
    const digits = String(invoice.cliente_telefone).replace(/\D/g, "");
    const { data: session } = await admin
      .from("whatsapp_sessions")
      .select("waha_session_name, session_name")
      .eq("tenant_id", parsed.data.tenant_id)
      .or("connection_status.eq.connected,status.eq.WORKING,status.eq.connected")
      .limit(1)
      .maybeSingle();
    const sName = session?.waha_session_name || session?.session_name;
    if (wahaBase && sName && digits.length >= 8) {
      try {
        const waRes = await fetch(`${wahaBase}/api/sendText`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(wahaKey ? { "X-Api-Key": wahaKey } : {}),
          },
          body: JSON.stringify({
            session: sName,
            chatId: `${digits}@c.us`,
            text: msgText,
          }),
        });
        if (waRes.ok) {
          sentWhatsappAt = new Date().toISOString();
          status = "sent";
          if (invoice.contact_id) {
            await admin.from("messages").insert({
              tenant_id: parsed.data.tenant_id,
              contact_id: invoice.contact_id,
              direcao: "out",
              remetente: "humano",
              tipo: "texto",
              conteudo: msgText,
            });
          }
        }
      } catch {
        // Non-blocking
      }
    }
  }

  if (status !== "failed" && settings?.auto_send_email && invoice.cliente_email) {
    const resendKey = readServerEnv("RESEND_API_KEY") || readServerEnv("EMAIL_PROVIDER_API_KEY");
    const from = readServerEnv("EMAIL_FROM_ADDRESS") || "Flowik CRM <noreply@flowik.online>";
    if (resendKey) {
      try {
        const emailHtml = buildWhiteEmailHtml({
          eyebrow: settings.razao_social || "Flowik CRM",
          title: `Nota Fiscal #${numeroNf} emitida`,
          bodyHtml: `
            <p style="margin:0 0 12px;font-size:14px;color:#475569;">Olá, <strong style="color:#0F172A;">${escapeEmailHtml(invoice.cliente_nome)}</strong>.</p>
            <p style="margin:0 0 12px;font-size:14px;color:#475569;">Sua nota fiscal referente a <strong style="color:#0F172A;">${escapeEmailHtml(invoice.descricao_servico)}</strong> no valor de <strong style="color:#0F172A;">${escapeEmailHtml(valueFormatted)}</strong> foi emitida com sucesso.</p>
            ${pdfUrl ? `<div style="margin:20px 0;"><a href="${escapeEmailHtml(pdfUrl)}" style="display:inline-block;padding:12px 22px;border-radius:10px;background-color:#2563EB;color:#FFFFFF;font-size:14px;font-weight:600;text-decoration:none;">Baixar Nota Fiscal (PDF)</a></div>` : ""}
          `,
          footerNote: "Este comprovante foi enviado automaticamente após aprovação do gestor.",
        });
        const emRes = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            from,
            to: [invoice.cliente_email],
            subject: `Nota Fiscal #${numeroNf} | ${settings.razao_social || "Flowik CRM"}`,
            html: emailHtml,
            text: msgText,
          }),
        });
        if (emRes.ok) {
          sentEmailAt = new Date().toISOString();
          status = "sent";
        }
      } catch {
        // Non-blocking
      }
    }
  }

  const { data: updated } = await admin
    .from("invoice_records")
    .update({
      status,
      numero_nf: numeroNf,
      pdf_url: pdfUrl,
      xml_url: xmlUrl,
      provider_ref: providerRef,
      erro: lastErr,
      approved_by: user.id,
      approved_at: nowIso,
      sent_whatsapp_at: sentWhatsappAt,
      sent_email_at: sentEmailAt,
      atualizado_em: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("tenant_id", parsed.data.tenant_id)
    .select("*")
    .single();

  return NextResponse.json(
    { ok: status !== "failed", invoice: updated },
    { status: status === "failed" ? 502 : 200, headers: NO_STORE }
  );
}
