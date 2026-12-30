import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  assertPinnedWahaUrl,
  buildCfAccessHeaders,
  getWahaRuntimeConfig,
} from "@/lib/whatsapp/waha-config";
import { resolveWahaOutboundChatId } from "@/lib/whatsapp/types";
import { verifyCsrfOrigin } from "@/lib/security/session";

const bodySchema = z.object({
  tenant_id: z.string().uuid(),
  contact_id: z.string().uuid(),
  text: z.string().trim().min(1).max(4096),
});

type WahaSessionRow = {
  id: string;
  waha_session_name: string | null;
  session_name: string | null;
  connection_status: string | null;
  status: string | null;
};

async function findLiveWahaSession(params: {
  admin: NonNullable<ReturnType<typeof createSupabaseAdminClient>>;
  cfg: ReturnType<typeof getWahaRuntimeConfig>;
  wahaHeaders: Record<string, string>;
  sessions: WahaSessionRow[];
}): Promise<{ row: WahaSessionRow; sessionName: string } | null> {
  const { admin, cfg, wahaHeaders, sessions } = params;

  const dbConnected = sessions.find(
    (s) =>
      s.connection_status === "connected" ||
      String(s.status || "").toUpperCase() === "WORKING" ||
      String(s.status || "").toUpperCase() === "CONNECTED"
  );
  if (dbConnected) {
    const name = dbConnected.waha_session_name || dbConnected.session_name;
    if (name) return { row: dbConnected, sessionName: name };
  }

  for (const cand of sessions) {
    const name = cand.waha_session_name || cand.session_name;
    if (!name) continue;
    const probeUrl = assertPinnedWahaUrl(
      `${cfg.baseUrl}/api/sessions/${encodeURIComponent(name)}`,
      cfg.baseUrl
    );
    const probe = await fetch(probeUrl.toString(), {
      method: "GET",
      headers: wahaHeaders,
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    }).catch(() => null);

    if (!probe?.ok) continue;
    const json = (await probe.json().catch(() => null)) as {
      status?: string;
      me?: { id?: string };
    } | null;
    const st = String(json?.status || "").toUpperCase();
    if (st === "WORKING" || st === "CONNECTED") {
      // Auto-heal stale DB status
      const rawPhone = String(json?.me?.id || "").split("@")[0].replace(/\D/g, "");
      const last4 = rawPhone.length >= 4 ? rawPhone.slice(-4) : null;
      await admin
        .from("whatsapp_sessions")
        .update({
          status: "WORKING",
          connection_status: "connected",
          ...(last4 ? { phone_last4: last4 } : {}),
          atualizado_em: new Date().toISOString(),
        })
        .eq("id", cand.id);
      return { row: cand, sessionName: name };
    }
  }

  return null;
}

/**
 * POST /api/inbox/send-text
 * Sends a manual WhatsApp text message directly via the live WAHA server with
 * real-time session probing/auto-heal, persisting `external_id` and pausing AI.
 */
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
  if (!user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Dados inválidos para envio." }, { status: 400 });
  }

  const { tenant_id: tenantId, contact_id: contactId, text } = parsed.data;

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
    return NextResponse.json({ error: "Sem permissão neste workspace." }, { status: 403 });
  }

  const { data: accessLevel } = await admin.rpc("tenant_access", { t: tenantId });
  if (accessLevel === "bloqueado") {
    return NextResponse.json(
      {
        error:
          "Período de teste expirado ou assinatura inativa. Regularize seu plano em Billing para enviar mensagens.",
        code: "subscription_blocked",
      },
      { status: 403 }
    );
  }

  if (accessLevel === "trial") {
    const { count: outboundCount } = await admin
      .from("messages")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", tenantId)
      .eq("direcao", "out");
    if ((outboundCount ?? 0) >= 50) {
      return NextResponse.json(
        {
          error:
            "Limite de 50 mensagens do período de teste atingido. Assine um plano em Configurações > Billing.",
          code: "trial_quota_exceeded",
        },
        { status: 402 }
      );
    }
  }

  const [{ data: contact }, { data: sessions }] = await Promise.all([
    admin
      .from("contacts")
      .select("id, chat_id, telefone, session_id")
      .eq("id", contactId)
      .eq("tenant_id", tenantId)
      .maybeSingle(),
    admin
      .from("whatsapp_sessions")
      .select("id, waha_session_name, session_name, connection_status, status")
      .eq("tenant_id", tenantId)
      .order("atualizado_em", { ascending: false })
      .limit(5),
  ]);

  if (!contact) {
    return NextResponse.json({ error: "Contato não encontrado." }, { status: 404 });
  }

  let cfg: ReturnType<typeof getWahaRuntimeConfig>;
  try {
    cfg = getWahaRuntimeConfig(req.nextUrl.origin);
  } catch {
    return NextResponse.json({ error: "Servidor WAHA mal configurado." }, { status: 503 });
  }

  const wahaHeaders: Record<string, string> = {
    "Content-Type": "application/json",
    ...buildCfAccessHeaders(cfg),
  };
  if (cfg.apiKey) wahaHeaders["X-Api-Key"] = cfg.apiKey;

  const live = await findLiveWahaSession({
    admin,
    cfg,
    wahaHeaders,
    sessions: (sessions || []) as WahaSessionRow[],
  });

  if (!live) {
    return NextResponse.json(
      {
        error: "Nenhuma sessão de WhatsApp conectada no servidor. Reconecte em Integrações > WhatsApp.",
        code: "no_connected_session",
      },
      { status: 409 }
    );
  }

  const targetChatId = resolveWahaOutboundChatId(contact.chat_id, contact.telefone);
  if (!targetChatId) {
    return NextResponse.json(
      { error: "Contato sem telefone válido para envio via WhatsApp." },
      { status: 400 }
    );
  }

  const sendUrl = assertPinnedWahaUrl(`${cfg.baseUrl}/api/sendText`, cfg.baseUrl).toString();
  let sendRes: Response | null = null;
  let lastErrorText = "";

  // Attempt up to 2 times for transient network hiccups
  for (let attempt = 0; attempt < 2; attempt++) {
    sendRes = await fetch(sendUrl, {
      method: "POST",
      headers: wahaHeaders,
      body: JSON.stringify({
        session: live.sessionName,
        chatId: targetChatId,
        text,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
    }).catch(() => null);

    if (sendRes?.ok) break;
    if (sendRes) {
      lastErrorText = await sendRes.text().catch(() => "");
      if (sendRes.status === 400 || sendRes.status === 404 || sendRes.status === 422) break;
    }
    if (attempt === 0) {
      await new Promise((r) => setTimeout(r, 450));
    }
  }

  const nowIso = new Date().toISOString();

  if (!sendRes?.ok) {
    if (sendRes?.status === 404 || sendRes?.status === 422) {
      try {
        await admin.rpc("update_whatsapp_session_status", {
          p_waha_session_name: live.sessionName,
          p_status: "disconnected",
          p_phone_last4: null,
        });
      } catch {
        // non-fatal
      }
    }

    // Try alternate JID format once if GOWS rejected @c.us vs @s.whatsapp.net
    const altChatId = targetChatId.endsWith("@c.us")
      ? contact.chat_id && contact.chat_id.endsWith("@lid")
        ? contact.chat_id
        : null
      : null;

    let altOk = false;
    let altExtId: string | null = null;
    if (altChatId) {
      const altRes = await fetch(sendUrl, {
        method: "POST",
        headers: wahaHeaders,
        body: JSON.stringify({
          session: live.sessionName,
          chatId: altChatId,
          text,
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(12_000),
      }).catch(() => null);
      if (altRes?.ok) {
        const aj = (await altRes.json().catch(() => null)) as {
          id?: string | { _serialized?: string };
        } | null;
        altExtId = typeof aj?.id === "string" ? aj.id : aj?.id?._serialized || null;
        altOk = true;
      }
    }

    if (!altOk) {
      return NextResponse.json(
        {
          error: "Falha ao entregar mensagem no WhatsApp. Verifique se o aparelho está conectado.",
          code: "waha_send_failed",
          statusCode: sendRes?.status ?? 0,
          detail: lastErrorText.slice(0, 140),
        },
        { status: 502 }
      );
    }

    const { data: msg } = await admin
      .from("messages")
      .insert({
        tenant_id: tenantId,
        contact_id: contactId,
        direcao: "out",
        remetente: "humano",
        tipo: "texto",
        conteudo: text,
        external_id: altExtId,
        ack_status: "sent",
        enviada_em: nowIso,
      })
      .select("*")
      .single();

    await admin
      .from("contacts")
      .update({
        ia_pausada: true,
        ultima_msg_em: nowIso,
        ultima_msg_preview: text.slice(0, 120),
      })
      .eq("id", contactId)
      .eq("tenant_id", tenantId);

    return NextResponse.json({ ok: true, message: msg, provider: "waha_lid_fallback" });
  }

  const wahaJson = (await sendRes.json().catch(() => null)) as {
    id?: string | { _serialized?: string };
  } | null;
  const externalId =
    typeof wahaJson?.id === "string" ? wahaJson.id : wahaJson?.id?._serialized || null;

  const { data: msg, error: msgErr } = await admin
    .from("messages")
    .insert({
      tenant_id: tenantId,
      contact_id: contactId,
      direcao: "out",
      remetente: "humano",
      tipo: "texto",
      conteudo: text,
      external_id: externalId,
      ack_status: "sent",
      enviada_em: nowIso,
    })
    .select("*")
    .single();

  if (msgErr) {
    return NextResponse.json({ error: "Mensagem enviada, mas erro ao salvar no histórico." }, { status: 500 });
  }

  await admin
    .from("contacts")
    .update({
      ia_pausada: true,
      ultima_msg_em: nowIso,
      ultima_msg_preview: text.slice(0, 120),
    })
    .eq("id", contactId)
    .eq("tenant_id", tenantId);

  return NextResponse.json({ ok: true, message: msg, provider: "waha" });
}
