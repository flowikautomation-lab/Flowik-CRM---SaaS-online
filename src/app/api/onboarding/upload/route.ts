import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { authorizeWorkspaceRequest } from "@/lib/security/authorize";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { sanitizeHtmlServer, verifyUploadedFile } from "@/lib/security/validation";
import { emitSecurityEvent } from "@/lib/security/audit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { DEFAULT_AGENT_HORARIOS, ensureMirrorTenant } from "@/lib/onboarding/server";

const MAX_KNOWLEDGE_PDF_BYTES = 5 * 1024 * 1024; // 5 MB

export async function POST(req: NextRequest) {
  const authz = await authorizeWorkspaceRequest(req, "api:onboarding:manage");
  if (!authz.ok) {
    return authz.response;
  }

  const rl = await checkRateLimit("api", `onboarding-upload:${authz.ctx.organizationId}`, {
    limit: 20,
    windowSeconds: 300,
  });
  if (!rl.allowed) {
    return buildRateLimitResponse(rl, "Upload limit reached. Try again shortly.");
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Storage unavailable" }, { status: 503 });
  }

  const formData = await req.formData().catch(() => null);
  const file = formData?.get("file");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "PDF file is required." }, { status: 400 });
  }

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  // Enforce strict magic-bytes check (%PDF-) and size limit on the server
  const verified = verifyUploadedFile({
    buffer,
    declaredMime: "application/pdf",
    maxBytes: MAX_KNOWLEDGE_PDF_BYTES,
  });

  if (!verified.ok) {
    await emitSecurityEvent({
      organizationId: authz.ctx.organizationId,
      requestId: authz.ctx.requestId,
      actorUserId: authz.ctx.userId,
      eventType: "onboarding_invalid_upload_rejected",
      resource: "api:onboarding:upload",
      severity: "warning",
      ipAddress: authz.ctx.ipAddress,
      metadata: { reason: verified.reason, fileName: file.name.slice(0, 80) },
    });
    return NextResponse.json(
      { error: verified.reason || "Invalid PDF file signature", code: "invalid_file" },
      { status: 400 }
    );
  }

  const safeFileName = sanitizeHtmlServer(file.name.replace(/[^\w.\- ]+/g, "_")).slice(0, 96) || "document.pdf";
  const storagePath = `${authz.ctx.organizationId}/knowledge/${crypto.randomUUID()}.pdf`;

  const { error: uploadErr } = await admin.storage
    .from("workspace-uploads")
    .upload(storagePath, buffer, {
      contentType: "application/pdf",
      upsert: false,
    });

  if (uploadErr) {
    return NextResponse.json({ error: uploadErr.message }, { status: 500 });
  }

  const { data: org } = await admin
    .from("organizations")
    .select("name, slug")
    .eq("id", authz.ctx.organizationId)
    .single();

  const tenantId = await ensureMirrorTenant(
    admin,
    authz.ctx.organizationId,
    org?.name || "FLOWIK Workspace",
    org?.slug || `org-${authz.ctx.organizationId.slice(0, 6)}`
  );

  // Ensure default AI agent exists to attach knowledge row
  let { data: agent } = await admin
    .from("ai_agents")
    .select("id")
    .eq("tenant_id", tenantId)
    .limit(1)
    .maybeSingle();

  if (!agent) {
    const { data: createdAgent } = await admin
      .from("ai_agents")
      .insert({
        tenant_id: tenantId,
        tipo: "atendimento",
        nome: "Flo Sales AI",
        ativo: false,
        personalidade: "consultative",
        prompt: "Assistente comercial FLOWIK CRM.",
        transferir_apos_minutos: 15,
        horarios: DEFAULT_AGENT_HORARIOS,
      })
      .select("id")
      .single();
    agent = createdAgent;
  }

  if (!agent?.id) {
    return NextResponse.json({ error: "Failed to initialize AI agent" }, { status: 500 });
  }

  const excerptText = buffer
    .toString("latin1")
    .replace(/[^\x20-\x7E\n]/g, " ")
    .replace(/\s+/g, " ")
    .slice(0, 1200);

  const { data: docRow, error: docErr } = await admin
    .from("agent_knowledge")
    .insert({
      agent_id: agent.id,
      tenant_id: tenantId,
      titulo: safeFileName,
      conteudo: `[PDF:${storagePath}] ${sanitizeHtmlServer(excerptText) || safeFileName}`,
    })
    .select("id, titulo, conteudo, criado_em")
    .single();

  if (docErr || !docRow) {
    return NextResponse.json({ error: docErr?.message || "Failed to index document" }, { status: 500 });
  }

  // Generate short-lived signed URL (60s) only for immediate confirmation metadata
  const { data: signed } = await admin.storage
    .from("workspace-uploads")
    .createSignedUrl(storagePath, 60);

  await emitSecurityEvent({
    organizationId: authz.ctx.organizationId,
    requestId: authz.ctx.requestId,
    actorUserId: authz.ctx.userId,
    eventType: "onboarding_knowledge_pdf_uploaded",
    resource: "api:onboarding:upload",
    severity: "info",
    ipAddress: authz.ctx.ipAddress,
    metadata: { docId: docRow.id, bytes: buffer.length },
  });

  return NextResponse.json(
    {
      doc: {
        id: docRow.id,
        title: docRow.titulo,
        excerpt: `${Math.ceil(buffer.length / 1024)} KB · PDF verificado`,
        createdAt: docRow.criado_em,
      },
      signedPreviewAvailable: Boolean(signed?.signedUrl),
    },
    { status: 201 }
  );
}
