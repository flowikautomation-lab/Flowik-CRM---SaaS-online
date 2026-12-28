import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { readServerEnv } from "@/lib/env";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { verifyCsrfOrigin } from "@/lib/security/session";

const NO_STORE = { "Cache-Control": "no-store, private" };

const bodySchema = z.object({
  contactId: z.string().uuid(),
  tenantId: z.string().uuid(),
});

function buildDeterministicSummary(
  contact: { nome?: string | null; empresa?: string | null; tags?: string[] | null; lead_temperature?: string | null; canal?: string | null },
  messages: Array<{ direcao?: string; conteudo?: string | null; tipo?: string | null }>
): string {
  const leadMsgs = messages.filter((m) => m.direcao === "in");
  const totalMsgs = messages.length;
  const lastLeadText = (leadMsgs[leadMsgs.length - 1]?.conteudo || "").trim().slice(0, 120);
  const temp = contact.lead_temperature || "morno";
  const canal = contact.canal || "WhatsApp";
  const hasMedia = messages.some((m) => m.tipo === "audio" || m.tipo === "imagem" || m.tipo === "pdf");
  const parts = [
    `Lead vindo por ${canal} (${totalMsgs} mensagens trocadas, temperatura: ${temp}).`,
    hasMedia ? "Demonstrou engajamento enviando mídia (áudio/imagem/documento)." : "",
    lastLeadText ? `Último ponto levantado: "${lastLeadText}".` : "",
  ];
  return parts.filter(Boolean).join(" ");
}

export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Origem não autorizada." }, { status: 403, headers: NO_STORE });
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

  const rl = await checkRateLimit("ai", `lead-summary:${user.id}`, { limit: 20, windowSeconds: 60 });
  if (!rl.allowed) return buildRateLimitResponse(rl);

  const rawBody = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400, headers: NO_STORE });
  }

  const { contactId, tenantId } = parsed.data;
  const [{ data: member }, { data: profile }] = await Promise.all([
    admin
      .from("tenant_members")
      .select("role, ativo")
      .eq("tenant_id", tenantId)
      .eq("user_id", user.id)
      .maybeSingle(),
    admin.from("profiles").select("is_super_admin").eq("id", user.id).maybeSingle(),
  ]);

  if (!profile?.is_super_admin && (!member || member.ativo === false)) {
    return NextResponse.json({ error: "Sem permissão." }, { status: 403, headers: NO_STORE });
  }

  const [{ data: contact }, { data: messages }] = await Promise.all([
    admin
      .from("contacts")
      .select("id, nome, empresa, tags, notas, lead_temperature, canal, intent_summary")
      .eq("id", contactId)
      .eq("tenant_id", tenantId)
      .maybeSingle(),
    admin
      .from("messages")
      .select("direcao, remetente, tipo, conteudo, enviada_em")
      .eq("contact_id", contactId)
      .eq("tenant_id", tenantId)
      .order("enviada_em", { ascending: false })
      .limit(25),
  ]);

  if (!contact) {
    return NextResponse.json({ error: "Contato não encontrado." }, { status: 404, headers: NO_STORE });
  }

  const orderedMsgs = [...(messages || [])].reverse();
  const transcript = orderedMsgs
    .map((m) => {
      const who = m.direcao === "in" ? "Lead" : m.remetente === "ia" ? "IA" : "Humano";
      const txt = String(m.conteudo || `[${m.tipo || "mensagem"}]`).replace(/\s+/g, " ").trim().slice(0, 260);
      return `${who}: ${txt}`;
    })
    .join("\n");

  let summary = buildDeterministicSummary(contact, orderedMsgs);

  const systemPrompt =
    "Você é um analista comercial sênior. Gere um resumo MUITO curto e objetivo (2 a 3 frases, máximo 320 caracteres) em português do Brasil mapeando o comportamento deste lead: o que ele procura, sinais de compra/objeções e próximo passo recomendado. Sem títulos, sem markdown e sem inventar dados.";
  const userPrompt = [
    `Nome: ${contact.nome || "Não informado"}`,
    `Canal: ${contact.canal || "whatsapp"}`,
    `Temperatura atual: ${contact.lead_temperature || "nao_classificado"}`,
    `Tags: ${(contact.tags || []).join(", ") || "nenhuma"}`,
    `Notas: ${(contact.notas || "").slice(0, 300) || "nenhuma"}`,
    "Conversa recente:",
    transcript || "(sem mensagens ainda)",
  ].join("\n");

  const geminiKey =
    readServerEnv("LLM_GOOGLE_API_KEY_PRIMARY") ||
    readServerEnv("GOOGLE_API_KEY") ||
    readServerEnv("GEMINI_API_KEY");
  const openaiKey =
    readServerEnv("LLM_OPENAI_API_KEY_PRIMARY") || readServerEnv("OPENAI_API_KEY");

  if (geminiKey && orderedMsgs.length > 0) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent?key=${encodeURIComponent(geminiKey.trim())}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: "user", parts: [{ text: userPrompt }] }],
            generationConfig: { temperature: 0.3, maxOutputTokens: 160 },
          }),
          signal: AbortSignal.timeout(8000),
        }
      );
      if (res.ok) {
        const json = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (text) summary = text.slice(0, 420);
      }
    } catch {
      // Fallback to deterministic summary silently
    }
  } else if (openaiKey && orderedMsgs.length > 0) {
    try {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${openaiKey.trim()}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          temperature: 0.3,
          max_tokens: 160,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const text = json.choices?.[0]?.message?.content?.trim();
        if (text) summary = text.slice(0, 420);
      }
    } catch {
      // Fallback to deterministic summary silently
    }
  }

  await admin
    .from("contacts")
    .update({ intent_summary: summary })
    .eq("id", contactId)
    .eq("tenant_id", tenantId);

  return NextResponse.json({ ok: true, summary }, { status: 200, headers: NO_STORE });
}
