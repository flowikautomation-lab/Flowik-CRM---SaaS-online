import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { readServerEnv } from "@/lib/env";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { verifyCsrfOrigin } from "@/lib/security/session";

const MAX_AUDIO_BYTES = 12 * 1024 * 1024;

async function transcribeWithOpenAi(
  apiKey: string,
  audioBlob: Blob,
  fileName: string
): Promise<string | null> {
  const form = new FormData();
  form.append("file", audioBlob, fileName);
  form.append("model", "whisper-1");
  form.append("language", "pt");
  const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) return null;
  const json = (await res.json()) as { text?: string };
  return json.text?.trim() || null;
}

async function transcribeWithGroq(
  apiKey: string,
  audioBlob: Blob,
  fileName: string
): Promise<string | null> {
  const form = new FormData();
  form.append("file", audioBlob, fileName);
  form.append("model", "whisper-large-v3-turbo");
  form.append("language", "pt");
  const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) return null;
  const json = (await res.json()) as { text?: string };
  return json.text?.trim() || null;
}

async function transcribeWithGemini(
  apiKey: string,
  audioBlob: Blob
): Promise<string | null> {
  const model = (readServerEnv("GEMINI_MODEL") || "gemini-2.0-flash").trim();
  const mimeType = (audioBlob.type || "audio/webm").split(";")[0].trim() || "audio/webm";
  const base64 = Buffer.from(await audioBlob.arrayBuffer()).toString("base64");

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [
              {
                text: "Transcreva fielmente em português do Brasil o que foi falado neste áudio. Retorne APENAS o texto transcrito, sem aspas, sem introduções e sem explicações.",
              },
              { inlineData: { mimeType, data: base64 } },
            ],
          },
        ],
        generationConfig: { temperature: 0, maxOutputTokens: 1024 },
      }),
      signal: AbortSignal.timeout(25000),
    }
  );
  if (!res.ok) return null;
  const json = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  return json.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
}

/**
 * POST /api/assistant/transcribe
 * Transcribes spoken audio to Portuguese text server-side (Whisper/Groq/Gemini).
 * Never persists raw audio — only logs metadata in public.assistant_audio_logs.
 */
export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "CSRF validation failed" }, { status: 403 });
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: "Auth unavailable" }, { status: 503 });
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = await checkRateLimit("ai", `transcribe:${user.id}`);
  if (!rl.allowed) return buildRateLimitResponse(rl, "Muitas transcrições em sequência.");

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "Envie o áudio como multipart/form-data." }, { status: 400 });
  }

  const audio = formData.get("audio");
  const tenantId = String(formData.get("tenant_id") || "").trim();
  const durationRaw = Number(formData.get("duration_seconds") || 0);
  const durationSeconds = Number.isFinite(durationRaw) && durationRaw > 0 ? durationRaw : null;

  if (!tenantId) {
    return NextResponse.json({ error: "tenant_id é obrigatório." }, { status: 400 });
  }
  if (!(audio instanceof Blob) || audio.size === 0) {
    return NextResponse.json({ error: "Arquivo de áudio vazio ou ausente." }, { status: 400 });
  }
  if (audio.size > MAX_AUDIO_BYTES) {
    return NextResponse.json(
      { error: "O áudio excede o limite máximo de 12 MB." },
      { status: 413 }
    );
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  const [{ data: member }, { data: profile }] = await Promise.all([
    admin
      .from("tenant_members")
      .select("user_id, ativo")
      .eq("tenant_id", tenantId)
      .eq("user_id", user.id)
      .maybeSingle(),
    admin.from("profiles").select("is_super_admin").eq("id", user.id).maybeSingle(),
  ]);

  if (!(member && member.ativo !== false) && !profile?.is_super_admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const fileName = audio instanceof File && audio.name ? audio.name : "audio.webm";
  let transcript: string | null = null;
  let provider = "";

  const openaiKey =
    readServerEnv("LLM_OPENAI_API_KEY_PRIMARY") || readServerEnv("OPENAI_API_KEY");
  if (!transcript && openaiKey) {
    transcript = await transcribeWithOpenAi(openaiKey.trim(), audio, fileName).catch(() => null);
    if (transcript) provider = "openai_whisper";
  }

  const groqKey = readServerEnv("GROQ_API_KEY");
  if (!transcript && groqKey) {
    transcript = await transcribeWithGroq(groqKey.trim(), audio, fileName).catch(() => null);
    if (transcript) provider = "groq_whisper";
  }

  const geminiKey =
    readServerEnv("LLM_GOOGLE_API_KEY_PRIMARY") ||
    readServerEnv("GOOGLE_API_KEY") ||
    readServerEnv("GEMINI_API_KEY");
  if (!transcript && geminiKey) {
    transcript = await transcribeWithGemini(geminiKey.trim(), audio).catch(() => null);
    if (transcript) provider = "gemini";
  }

  if (!transcript) {
    return NextResponse.json(
      {
        error:
          "Serviço de transcrição de áudio indisponível no momento. Configure uma chave OpenAI, Groq ou Gemini no servidor.",
      },
      { status: 503 }
    );
  }

  await admin.from("assistant_audio_logs").insert({
    tenant_id: tenantId,
    user_id: user.id,
    provider,
    duration_seconds: durationSeconds,
    transcript_chars: transcript.length,
  });

  return NextResponse.json({
    ok: true,
    text: transcript,
    provider,
  });
}
