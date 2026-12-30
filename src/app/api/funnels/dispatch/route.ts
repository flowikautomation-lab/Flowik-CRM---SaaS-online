import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { assertPinnedWahaUrl, buildCfAccessHeaders, getWahaRuntimeConfig } from "@/lib/whatsapp/waha-config";
import { resolveWahaOutboundChatId } from "@/lib/whatsapp/types";
import { verifyCsrfOrigin } from "@/lib/security/session";
import { readServerEnv } from "@/lib/env";

const bodySchema = z.object({
  tenant_id: z.string().uuid(),
  contact_id: z.string().uuid(),
  funnel_id: z.string().uuid(),
});

async function loadMediaAsBase64(
  admin: NonNullable<ReturnType<typeof createSupabaseAdminClient>>,
  tenantId: string,
  mediaUrl: string,
  fallbackMime: string
): Promise<{ data: string; mimetype: string } | null> {
  if (mediaUrl.startsWith("storage://inbox-media/")) {
    const objectPath = mediaUrl.slice("storage://inbox-media/".length);
    if (!objectPath.startsWith(`${tenantId}/`) || objectPath.includes("..")) return null;
    const { data: blob } = await admin.storage.from("inbox-media").download(objectPath);
    if (!blob) return null;
    const buf = Buffer.from(await blob.arrayBuffer());
    return {
      data: buf.toString("base64"),
      mimetype: (blob.type || fallbackMime).split(";")[0].trim(),
    };
  }
  const res = await fetch(mediaUrl, { signal: AbortSignal.timeout(10_000) }).catch(() => null);
  if (!res || !res.ok) return null;
  const buf = Buffer.from(await res.arrayBuffer());
  return {
    data: buf.toString("base64"),
    mimetype: (res.headers.get("content-type") || fallbackMime).split(";")[0].trim(),
  };
}

export async function POST(req: NextRequest) {
  const admin = createSupabaseAdminClient();
  if (!admin) return NextResponse.json({ error: "Serviço indisponível." }, { status: 503 });

  const bridgeHeader = req.headers.get("x-flowik-bridge-secret") || "";
  const expectedBridge =
    readServerEnv("N8N_BRIDGE_SECRET") ||
    readServerEnv("FLOWIK_INTERNAL_DISPATCH_SECRET") ||
    readServerEnv("N8N_WEBHOOK_SECRET") ||
    "";
  const isBridgeCall = Boolean(expectedBridge && bridgeHeader && bridgeHeader === expectedBridge);

  if (!isBridgeCall && !verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "CSRF validation failed." }, { status: 403 });
  }

  let userId: string | null = null;
  if (!isBridgeCall) {
    const supabase = await createSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Serviço indisponível." }, { status: 503 });
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    userId = user.id;
  }

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  const { tenant_id: tenantId, contact_id: contactId, funnel_id: funnelId } = parsed.data;

  if (!isBridgeCall && userId) {
    const [{ data: member }, { data: profile }] = await Promise.all([
      admin.from("tenant_members").select("ativo").eq("tenant_id", tenantId).eq("user_id", userId).maybeSingle(),
      admin.from("profiles").select("is_super_admin").eq("id", userId).maybeSingle(),
    ]);
    if (!profile?.is_super_admin && (!member || member.ativo === false)) {
      return NextResponse.json({ error: "Sem permissão." }, { status: 403 });
    }
  }

  const [{ data: contact }, { data: funnel }, { data: items }, { data: sessions }] = await Promise.all([
    admin.from("contacts").select("id, nome, chat_id, telefone").eq("id", contactId).eq("tenant_id", tenantId).maybeSingle(),
    admin.from("quick_funnels").select("id, nome").eq("id", funnelId).eq("tenant_id", tenantId).maybeSingle(),
    admin.from("quick_funnel_items").select("*").eq("funnel_id", funnelId).eq("tenant_id", tenantId).order("ordem", { ascending: true }),
    admin.from("whatsapp_sessions").select("id, waha_session_name, session_name, status, connection_status").eq("tenant_id", tenantId).order("atualizado_em", { ascending: false }).limit(3),
  ]);

  if (!contact || !funnel) return NextResponse.json({ error: "Funil ou contato não encontrado." }, { status: 404 });
  if (!items || items.length === 0) return NextResponse.json({ error: "Este funil ainda não tem mensagens configuradas." }, { status: 400 });

  const cfg = getWahaRuntimeConfig();
  const wahaHeaders: Record<string, string> = { "Content-Type": "application/json", ...buildCfAccessHeaders(cfg) };
  if (cfg.apiKey) wahaHeaders["X-Api-Key"] = cfg.apiKey;

  let activeSession = (sessions || []).find(
    (s) => s.connection_status === "connected" || s.status === "WORKING" || s.status === "connected"
  );
  if (!activeSession) {
    for (const cand of sessions || []) {
      const sName = cand.waha_session_name || cand.session_name;
      if (!sName) continue;
      const checkRes = await fetch(
        assertPinnedWahaUrl(`${cfg.baseUrl}/api/sessions/${encodeURIComponent(sName)}`, cfg.baseUrl).toString(),
        { headers: wahaHeaders, cache: "no-store", signal: AbortSignal.timeout(5000) }
      ).catch(() => null);
      if (checkRes?.ok) {
        const sj = (await checkRes.json().catch(() => null)) as { status?: string } | null;
        const st = String(sj?.status || "").toUpperCase();
        if (st === "WORKING" || st === "CONNECTED") {
          activeSession = cand;
          break;
        }
      }
    }
  }

  if (!activeSession) {
    return NextResponse.json(
      { error: "Nenhuma sessão de WhatsApp conectada. Conecte em Integrações → WhatsApp." },
      { status: 409 }
    );
  }

  const sessionName = activeSession.waha_session_name || activeSession.session_name;
  const chatId = resolveWahaOutboundChatId(contact.chat_id, contact.telefone);
  const firstName = String(contact.nome || "").trim().split(/\s+/)[0] || "tudo bem";

  let sentCount = 0;
  let lastPreview = "";
  const nowIso = new Date().toISOString();

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (i > 0) {
      await new Promise((r) => setTimeout(r, Math.min(2500, Math.max(400, Number(item.delay_ms || 800)))));
    }
    const text = String(item.conteudo || "").replace(/\{nome\}/gi, firstName).trim();
    let ok = false;
    let extId: string | null = null;

    if (item.tipo === "texto" && text) {
      const res = await fetch(
        assertPinnedWahaUrl(`${cfg.baseUrl}/api/sendText`, cfg.baseUrl).toString(),
        {
          method: "POST",
          headers: wahaHeaders,
          body: JSON.stringify({ session: sessionName, chatId, text }),
          signal: AbortSignal.timeout(12_000),
        }
      ).catch(() => null);
      ok = Boolean(res?.ok);
      if (res?.ok) {
        const j = (await res.json().catch(() => null)) as { id?: string | { _serialized?: string } } | null;
        extId = typeof j?.id === "string" ? j.id : j?.id?._serialized || null;
      }
      lastPreview = text;
    } else if (item.tipo === "imagem" && item.media_url) {
      const media = await loadMediaAsBase64(admin, tenantId, String(item.media_url), String(item.media_mimetype || "image/jpeg"));
      if (media) {
        const res = await fetch(
          assertPinnedWahaUrl(`${cfg.baseUrl}/api/sendImage`, cfg.baseUrl).toString(),
          {
            method: "POST",
            headers: wahaHeaders,
            body: JSON.stringify({
              session: sessionName,
              chatId,
              file: { mimetype: media.mimetype, filename: item.file_name || "imagem.jpg", data: media.data },
              ...(text ? { caption: text } : {}),
            }),
            signal: AbortSignal.timeout(15_000),
          }
        ).catch(() => null);
        ok = Boolean(res?.ok);
        if (res?.ok) {
          const j = (await res.json().catch(() => null)) as { id?: string | { _serialized?: string } } | null;
          extId = typeof j?.id === "string" ? j.id : j?.id?._serialized || null;
        }
      }
      lastPreview = text || "[imagem]";
    } else if (item.tipo === "audio" && item.media_url) {
      // Send pre-recorded audio via sendVoice (convert:true) so WhatsApp displays it as a live PTT voice note!
      const media = await loadMediaAsBase64(admin, tenantId, String(item.media_url), String(item.media_mimetype || "audio/ogg"));
      if (media) {
        const res = await fetch(
          assertPinnedWahaUrl(`${cfg.baseUrl}/api/sendVoice`, cfg.baseUrl).toString(),
          {
            method: "POST",
            headers: wahaHeaders,
            body: JSON.stringify({
              session: sessionName,
              chatId,
              file: { mimetype: media.mimetype, filename: item.file_name || "audio.ogg", data: media.data },
              convert: true,
            }),
            signal: AbortSignal.timeout(18_000),
          }
        ).catch(() => null);
        ok = Boolean(res?.ok);
        if (res?.ok) {
          const j = (await res.json().catch(() => null)) as { id?: string | { _serialized?: string } } | null;
          extId = typeof j?.id === "string" ? j.id : j?.id?._serialized || null;
        }
      }
      lastPreview = "[audio]";
    } else if ((item.tipo === "pdf" || item.tipo === "documento") && item.media_url) {
      const fallbackMime = item.tipo === "pdf" ? "application/pdf" : "application/octet-stream";
      const media = await loadMediaAsBase64(admin, tenantId, String(item.media_url), String(item.media_mimetype || fallbackMime));
      if (media) {
        const res = await fetch(
          assertPinnedWahaUrl(`${cfg.baseUrl}/api/sendFile`, cfg.baseUrl).toString(),
          {
            method: "POST",
            headers: wahaHeaders,
            body: JSON.stringify({
              session: sessionName,
              chatId,
              file: {
                mimetype: media.mimetype,
                filename: item.file_name || (item.tipo === "pdf" ? "documento.pdf" : "arquivo"),
                data: media.data,
              },
              ...(text ? { caption: text } : {}),
            }),
            signal: AbortSignal.timeout(18_000),
          }
        ).catch(() => null);
        ok = Boolean(res?.ok);
        if (res?.ok) {
          const j = (await res.json().catch(() => null)) as { id?: string | { _serialized?: string } } | null;
          extId = typeof j?.id === "string" ? j.id : j?.id?._serialized || null;
        }
      }
      lastPreview = item.file_name || (item.tipo === "pdf" ? "[pdf]" : "[documento]");
    }

    if (ok) sentCount += 1;

    const msgTipo = item.tipo === "documento" ? "outro" : item.tipo;

    await admin.from("messages").insert({
      tenant_id: tenantId,
      contact_id: contactId,
      direcao: "out",
      remetente: "humano",
      tipo: msgTipo,
      conteudo: item.tipo === "texto" ? text : text || item.file_name || `[${item.tipo}]`,
      media_url: item.media_url || null,
      media_mimetype: item.media_mimetype || null,
      external_id: extId,
      ack_status: ok ? "sent" : "failed",
      origem_evento: `funil:${funnel.nome}`,
    });
  }

  if (lastPreview) {
    await admin
      .from("contacts")
      .update({ ultima_msg_em: nowIso, ultima_msg_preview: lastPreview.slice(0, 120) })
      .eq("id", contactId)
      .eq("tenant_id", tenantId);
  }

  return NextResponse.json({
    ok: sentCount > 0,
    sentCount,
    totalItems: items.length,
    funnelName: funnel.nome,
  });
}
