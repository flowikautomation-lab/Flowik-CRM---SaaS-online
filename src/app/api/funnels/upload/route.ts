import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { verifyCsrfOrigin } from "@/lib/security/session";

const MAX_BYTES = 16 * 1024 * 1024;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "CSRF validation failed." }, { status: 403 });
  }
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    return NextResponse.json({ error: "Serviço indisponível." }, { status: 503 });
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const formData = await req.formData().catch(() => null);
  if (!formData) return NextResponse.json({ error: "Envio inválido." }, { status: 400 });

  const tenantId = String(formData.get("tenant_id") || "").trim();
  const file = formData.get("file");
  if (!UUID_RE.test(tenantId) || !(file instanceof File)) {
    return NextResponse.json({ error: "Parâmetros inválidos." }, { status: 400 });
  }
  if (file.size <= 0 || file.size > MAX_BYTES) {
    return NextResponse.json({ error: "Arquivo deve ter até 16 MB." }, { status: 400 });
  }

  const [{ data: member }, { data: profile }] = await Promise.all([
    admin.from("tenant_members").select("ativo").eq("tenant_id", tenantId).eq("user_id", user.id).maybeSingle(),
    admin.from("profiles").select("is_super_admin").eq("id", user.id).maybeSingle(),
  ]);
  if (!profile?.is_super_admin && (!member || member.ativo === false)) {
    return NextResponse.json({ error: "Sem permissão." }, { status: 403 });
  }

  const mime = (file.type || "application/octet-stream").split(";")[0].trim().toLowerCase();
  const extMatch = (file.name || "").match(/\.([a-z0-9]+)$/i);
  const rawExt = extMatch ? extMatch[1].toLowerCase() : "";
  const isImage = mime.startsWith("image/");
  const isAudio = mime.startsWith("audio/");
  const isPdf = mime === "application/pdf" || rawExt === "pdf";
  const isDoc =
    isPdf ||
    ["doc", "docx", "xls", "xlsx", "csv", "txt", "zip"].includes(rawExt) ||
    mime.includes("word") ||
    mime.includes("excel") ||
    mime.includes("spreadsheet") ||
    mime === "text/csv" ||
    mime === "text/plain" ||
    mime === "application/zip";

  if (!isImage && !isAudio && !isDoc) {
    return NextResponse.json(
      { error: "Envie imagem, áudio, PDF ou documento (DOC, XLS, CSV, TXT, ZIP)." },
      { status: 400 }
    );
  }

  const ext = rawExt || (isAudio ? "ogg" : isImage ? "jpg" : isPdf ? "pdf" : "bin");
  const objectPath = `${tenantId}/funnels/${crypto.randomUUID()}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const { error: uploadErr } = await admin.storage
    .from("inbox-media")
    .upload(objectPath, buffer, { contentType: mime, upsert: false });

  if (uploadErr) {
    return NextResponse.json({ error: "Erro ao salvar arquivo." }, { status: 500 });
  }

  const itemTipo = isAudio ? "audio" : isImage ? "imagem" : isPdf ? "pdf" : "documento";

  return NextResponse.json({
    ok: true,
    media_url: `storage://inbox-media/${objectPath}`,
    media_mimetype: mime,
    file_name: file.name || `funil.${ext}`,
    tipo: itemTipo,
  });
}
