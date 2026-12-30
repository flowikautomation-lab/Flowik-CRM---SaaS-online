import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { verifyCsrfOrigin } from "@/lib/security/session";

const MAX_LOGO_BYTES = 3 * 1024 * 1024; // 3 MB
const ALLOWED_TYPES: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/webp": ".webp",
  "image/gif": ".gif",
};

export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Origem não autorizada." }, { status: 403 });
  }

  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    return NextResponse.json({ error: "Serviço indisponível." }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const formData = await req.formData().catch(() => null);
  if (!formData) {
    return NextResponse.json({ error: "Envio inválido." }, { status: 400 });
  }

  const tenantId = String(formData.get("tenantId") || "").trim();
  const file = formData.get("file");

  if (!/^[0-9a-f-]{36}$/i.test(tenantId)) {
    return NextResponse.json({ error: "tenantId inválido." }, { status: 400 });
  }
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Selecione uma imagem de logo." }, { status: 400 });
  }
  if (file.size === 0 || file.size > MAX_LOGO_BYTES) {
    return NextResponse.json({ error: "A logo deve ter no máximo 3 MB." }, { status: 400 });
  }

  const mime = (file.type || "").toLowerCase();
  const ext = ALLOWED_TYPES[mime];
  if (!ext) {
    return NextResponse.json(
      { error: "Formato não suportado. Use PNG, JPG, WEBP ou GIF." },
      { status: 400 }
    );
  }

  const [{ data: member }, { data: profile }] = await Promise.all([
    admin
      .from("tenant_members")
      .select("ativo")
      .eq("tenant_id", tenantId)
      .eq("user_id", user.id)
      .maybeSingle(),
    admin.from("profiles").select("is_super_admin").eq("id", user.id).maybeSingle(),
  ]);
  if (!profile?.is_super_admin && (!member || member.ativo === false)) {
    return NextResponse.json({ error: "Sem permissão." }, { status: 403 });
  }

  const arrayBuffer = await file.arrayBuffer();
  const path = `proposal-logos/${tenantId}/${crypto.randomUUID()}${ext}`;

  const { error: uploadErr } = await admin.storage
    .from("product-images")
    .upload(path, arrayBuffer, {
      contentType: mime,
      upsert: false,
      cacheControl: "31536000",
    });

  if (uploadErr) {
    return NextResponse.json(
      { error: "Falha ao enviar logo. Tente novamente." },
      { status: 500 }
    );
  }

  const { data: pub } = admin.storage.from("product-images").getPublicUrl(path);
  const logoUrl = pub.publicUrl;

  const { data: current } = await admin
    .from("tenants")
    .select("proposal_settings")
    .eq("id", tenantId)
    .maybeSingle();

  await admin
    .from("tenants")
    .update({
      proposal_settings: {
        ...((current?.proposal_settings as Record<string, unknown>) || {}),
        logo_url: logoUrl,
      },
      atualizado_em: new Date().toISOString(),
    })
    .eq("id", tenantId);

  return NextResponse.json({ ok: true, logoUrl });
}
