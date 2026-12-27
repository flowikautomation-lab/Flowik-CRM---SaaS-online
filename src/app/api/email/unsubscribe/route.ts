import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { verifyUnsubscribeToken } from "@/lib/email/provider";
import { escapeEmailHtml } from "@/lib/email/light-template";

function renderHtml(title: string, messageHtml: string) {
  const safeTitle = escapeEmailHtml(title);
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${safeTitle} | FLOWIK CRM</title>
</head>
<body style="margin:0;padding:48px 16px;background:#F8FAFC;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0F172A;">
  <main style="max-width:460px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:16px;padding:32px;text-align:center;">
    <h1 style="margin:0 0 12px;font-size:20px;">${safeTitle}</h1>
    <p style="margin:0;font-size:14px;line-height:1.6;color:#475569;">${messageHtml}</p>
  </main>
</body>
</html>`;
}

export async function GET(req: NextRequest) {
  const tenantId = (req.nextUrl.searchParams.get("t") || "").trim();
  const email = (req.nextUrl.searchParams.get("e") || "").trim().toLowerCase();
  const sig = (req.nextUrl.searchParams.get("sig") || "").trim();

  if (!tenantId || !email || !verifyUnsubscribeToken(tenantId, email, sig)) {
    return new NextResponse(
      renderHtml("Link inválido", "Não foi possível validar o link de descadastro."),
      { status: 400, headers: { "Content-Type": "text/html; charset=utf-8" } }
    );
  }

  const admin = createSupabaseAdminClient();
  if (admin) {
    await admin.from("email_opt_outs").upsert(
      { tenant_id: tenantId, email, reason: "unsubscribe" },
      { onConflict: "tenant_id,email" }
    );
  }

  return new NextResponse(
    renderHtml(
      "Descadastro confirmado",
      `O endereço <strong>${escapeEmailHtml(email)}</strong> foi removido da lista de envios e não receberá mais campanhas.`
    ),
    { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } }
  );
}
