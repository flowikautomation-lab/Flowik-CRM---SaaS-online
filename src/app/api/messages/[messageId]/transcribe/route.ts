import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { readServerEnv } from "@/lib/env";
import {
  assertPinnedWahaUrl,
  buildCfAccessHeaders,
  getWahaRuntimeConfig,
} from "@/lib/whatsapp/waha-config";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { verifyCsrfOrigin } from "@/lib/security/session";

const NO_STORE = { "Cache-Control": "no-store, private" };

function isValidUuid(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

function guessAudioMime(explicit: string | null | undefined, mediaUrl: string): string {
  const clean = (explicit || "").split(";")[0].trim().toLowerCase();
  if (clean && clean.startsWith("audio/")) return clean;
  const pathPart = mediaUrl.split("?")[0].split("#")[0].toLowerCase();
  if (pathPart.endsWith(".mp3")) return "audio/mpeg";
  if (pathPart.endsWith(".m4a")) return "audio/mp4";
  if (pathPart.endsWith(".wav")) return "audio/wav";
  if (pathPart.endsWith(".webm")) return "audio/webm";
  if (pathPart.endsWith(".aac")) return "audio/aac";
  return "audio/ogg";
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ messageId: string }> }
) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Origem não autorizada." }, { status: 403, headers: NO_STORE });
  }

  const { messageId } = await context.params;
  if (!messageId || !isValidUuid(messageId)) {
    return NextResponse.json({ error: "Mensagem inválida." }, { status: 400, headers: NO_STORE });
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

  const rl = await checkRateLimit("ai", `transcribe:${user.id}`, { limit: 25, windowSeconds: 60 });
  if (!rl.allowed) return buildRateLimitResponse(rl);

  const { data: msg } = await admin
    .from("messages")
    .select("id, tenant_id, tipo, media_url, media_mimetype, transcricao, resumo_audio")
    .eq("id", messageId)
    .maybeSingle();

  if (!msg || msg.tipo !== "audio" || !msg.media_url) {
    return NextResponse.json({ error: "Áudio não encontrado." }, { status: 404, headers: NO_STORE });
  }

  const [{ data: member }, { data: profile }] = await Promise.all([
    admin
      .from("tenant_members")
      .select("role, ativo")
      .eq("tenant_id", msg.tenant_id)
      .eq("user_id", user.id)
      .maybeSingle(),
    admin.from("profiles").select("is_super_admin").eq("id", user.id).maybeSingle(),
  ]);

  if (!profile?.is_super_admin && (!member || member.ativo === false)) {
    return NextResponse.json({ error: "Sem permissão." }, { status: 403, headers: NO_STORE });
  }

  // Return cached transcription instantly if already stored
  if (msg.transcricao) {
    return NextResponse.json(
      {
        ok: true,
        cached: true,
        transcricao: msg.transcricao,
        resumo_audio: msg.resumo_audio || null,
      },
      { headers: NO_STORE }
    );
  }

  // Load audio bytes (private Supabase Storage or pinned WAHA host)
  let bytes: ArrayBuffer | null = null;
  let mimeType = guessAudioMime(msg.media_mimetype, msg.media_url);

  try {
    if (msg.media_url.startsWith("storage://inbox-media/")) {
      const objectPath = msg.media_url.slice("storage://inbox-media/".length);
      if (!objectPath.startsWith(`${msg.tenant_id}/`) || objectPath.includes("..")) {
        return NextResponse.json({ error: "Caminho inválido." }, { status: 403, headers: NO_STORE });
      }
      const { data: blob, error: dlErr } = await admin.storage
        .from("inbox-media")
        .download(objectPath);
      if (dlErr || !blob) {
        return NextResponse.json(
          { error: "Arquivo de áudio não disponível no armazenamento." },
          { status: 404, headers: NO_STORE }
        );
      }
      bytes = await blob.arrayBuffer();
      if (blob.type && blob.type.startsWith("audio/")) mimeType = blob.type.split(";")[0].trim();
    } else {
      const config = getWahaRuntimeConfig();
      const targetUrl = assertPinnedWahaUrl(msg.media_url, config.baseUrl);
      const headers: Record<string, string> = { ...buildCfAccessHeaders(config) };
      if (config.apiKey) headers["X-Api-Key"] = config.apiKey;
      const upstream = await fetch(targetUrl, {
        headers,
        signal: AbortSignal.timeout(15_000),
      });
      if (!upstream.ok) {
        return NextResponse.json(
          { error: "Não foi possível baixar o áudio para transcrever." },
          { status: 502, headers: NO_STORE }
        );
      }
      bytes = await upstream.arrayBuffer();
      const ct = upstream.headers.get("content-type");
      if (ct && ct.startsWith("audio/")) mimeType = ct.split(";")[0].trim();
    }
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Falha ao ler áudio." },
      { status: 502, headers: NO_STORE }
    );
  }

  if (!bytes || bytes.byteLength === 0) {
    return NextResponse.json({ error: "Áudio vazio." }, { status: 422, headers: NO_STORE });
  }
  if (bytes.byteLength > 12 * 1024 * 1024) {
    return NextResponse.json(
      { error: "Áudio excede o limite de 12 MB para transcrição." },
      { status: 413, headers: NO_STORE }
    );
  }

  const geminiKey =
    readServerEnv("LLM_GOOGLE_API_KEY_PRIMARY") ||
    readServerEnv("GOOGLE_API_KEY") ||
    readServerEnv("GEMINI_API_KEY");
  const groqKey = readServerEnv("GROQ_API_KEY") || readServerEnv("LLM_GROQ_API_KEY");

  // If LLM keys aren't configured in Cloudflare Workers runtime, delegate to Supabase Edge Function
  if (!geminiKey && !groqKey) {
    const supabaseUrl = (
      readServerEnv("NEXT_PUBLIC_SUPABASE_URL") ||
      readServerEnv("SUPABASE_URL") ||
      ""
    ).replace(/\/+$/, "");
    const serviceRoleKey = readServerEnv("SUPABASE_SERVICE_ROLE_KEY") || "";
    const bridgeSecret =
      readServerEnv("N8N_BRIDGE_SECRET") || readServerEnv("N8N_WEBHOOK_SECRET") || "";

    if (supabaseUrl && (serviceRoleKey || bridgeSecret)) {
      try {
        const headers: Record<string, string> = { "Content-Type": "application/json" };
        if (serviceRoleKey) headers["Authorization"] = `Bearer ${serviceRoleKey}`;
        if (bridgeSecret) {
          headers["x-flowik-bridge-secret"] = bridgeSecret;
          headers["senha"] = bridgeSecret;
        }
        const bridgeRes = await fetch(`${supabaseUrl}/functions/v1/n8n-crm-bridge`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            action: "transcribe_audio",
            messageId: msg.id,
            tenantId: msg.tenant_id,
          }),
          signal: AbortSignal.timeout(25_000),
        });
        const bridgeJson = (await bridgeRes.json().catch(() => ({}))) as {
          ok?: boolean;
          transcricao?: string;
          resumo_audio?: string | null;
          error?: string;
        };
        if (bridgeRes.ok && bridgeJson.ok && bridgeJson.transcricao) {
          return NextResponse.json(
            {
              ok: true,
              cached: false,
              transcricao: bridgeJson.transcricao,
              resumo_audio: bridgeJson.resumo_audio || null,
            },
            { headers: NO_STORE }
          );
        }
      } catch {
        // Fall through to clean 503 response below
      }
    }

    return NextResponse.json(
      { error: "Serviço de transcrição indisponível no momento." },
      { status: 503, headers: NO_STORE }
    );
  }

  let transcricao = "";
  let resumo = "";

  // Fast path: Groq Whisper (ultra-fast ~0.6s) when configured
  if (groqKey) {
    try {
      const ext = mimeType.includes("mp4") || mimeType.includes("m4a")
        ? "m4a"
        : mimeType.includes("mpeg") || mimeType.includes("mp3")
          ? "mp3"
          : mimeType.includes("wav")
            ? "wav"
            : mimeType.includes("webm")
              ? "webm"
              : "ogg";
      const form = new FormData();
      form.append("file", new Blob([bytes], { type: mimeType }), `audio.${ext}`);
      form.append("model", "whisper-large-v3-turbo");
      form.append("language", "pt");
      form.append("response_format", "json");
      const gRes = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
        method: "POST",
        headers: { Authorization: `Bearer ${groqKey.trim()}` },
        body: form,
        signal: AbortSignal.timeout(15_000),
      });
      if (gRes.ok) {
        const gJson = (await gRes.json()) as { text?: string };
        transcricao = String(gJson.text || "").trim();
        resumo = transcricao.slice(0, 140);
      }
    } catch {
      // Fallback to Gemini below
    }
  }

  if (!transcricao && geminiKey) {
    const base64Audio = Buffer.from(bytes).toString("base64");
    const prompt = [
      "Transcreva fielmente este áudio em português do Brasil.",
      "Em seguida, crie um resumo executivo de APENAS 1 linha (máximo 140 caracteres) destacando a intenção principal do remetente.",
      'Responda SOMENTE em JSON válido no formato: {"transcricao":"...","resumo":"..."}',
    ].join("\n");

    const models = ["gemini-2.5-flash", "gemini-flash-lite-latest", "gemini-3.5-flash-lite"];

    for (const model of models) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey.trim())}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [
                {
                  role: "user",
                  parts: [
                    { text: prompt },
                    { inline_data: { mime_type: mimeType, data: base64Audio } },
                  ],
                },
              ],
              generationConfig: {
                temperature: 0.1,
                maxOutputTokens: 1024,
                responseMimeType: "application/json",
              },
            }),
            signal: AbortSignal.timeout(20_000),
          }
        );
        if (!res.ok) continue;
        const json = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
        if (!rawText) continue;
        try {
          const parsed = JSON.parse(rawText) as { transcricao?: string; resumo?: string };
          transcricao = String(parsed.transcricao || "").trim();
          resumo = String(parsed.resumo || "").trim().slice(0, 180);
        } catch {
          transcricao = rawText;
          resumo = rawText.slice(0, 140);
        }
        if (transcricao) break;
      } catch {
        continue;
      }
    }
  }

  if (!transcricao) {
    return NextResponse.json(
      { error: "Não foi possível transcrever o áudio agora. Tente novamente." },
      { status: 502, headers: NO_STORE }
    );
  }

  const nowIso = new Date().toISOString();
  await admin
    .from("messages")
    .update({
      transcricao,
      resumo_audio: resumo || null,
      transcricao_em: nowIso,
    })
    .eq("id", msg.id)
    .eq("tenant_id", msg.tenant_id);

  return NextResponse.json(
    {
      ok: true,
      cached: false,
      transcricao,
      resumo_audio: resumo || null,
    },
    { headers: NO_STORE }
  );
}
