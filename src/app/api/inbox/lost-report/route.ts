import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { readServerEnv } from "@/lib/env";
import { verifyCsrfOrigin } from "@/lib/security/session";

const bodySchema = z.object({
  tenantId: z.string().uuid(),
  contactId: z.string().uuid(),
});

export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Origem não autorizada." }, { status: 403 });
  }
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) return NextResponse.json({ error: "Serviço indisponível." }, { status: 503 });

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  const { tenantId, contactId } = parsed.data;

  const [{ data: member }, { data: profile }] = await Promise.all([
    admin.from("tenant_members").select("ativo").eq("tenant_id", tenantId).eq("user_id", user.id).maybeSingle(),
    admin.from("profiles").select("is_super_admin").eq("id", user.id).maybeSingle(),
  ]);
  if (!profile?.is_super_admin && (!member || member.ativo === false)) {
    return NextResponse.json({ error: "Sem permissão." }, { status: 403 });
  }

  const [{ data: contact }, { data: messages }] = await Promise.all([
    admin
      .from("contacts")
      .select("id, nome, empresa, canal, tags, notas, valor_estimado, lead_temperature")
      .eq("id", contactId)
      .eq("tenant_id", tenantId)
      .maybeSingle(),
    admin
      .from("messages")
      .select("direcao, remetente, tipo, conteudo, criada_em:criado_em")
      .eq("contact_id", contactId)
      .eq("tenant_id", tenantId)
      .order("criado_em", { ascending: false })
      .limit(35),
  ]);

  if (!contact) return NextResponse.json({ error: "Contato não encontrado." }, { status: 404 });

  const ordered = [...(messages || [])].reverse();
  const transcript = ordered
    .map((m) => {
      const who = m.direcao === "in" ? "Lead" : m.remetente === "ia" ? "IA" : "Atendente";
      return `${who}: ${String(m.conteudo || `[${m.tipo}]`).replace(/\s+/g, " ").trim().slice(0, 260)}`;
    })
    .join("\n");

  let report = [
    `Motivo provável da perda: falta de engajamento recente ou objeção não resolvida nas ${ordered.length} mensagens trocadas.`,
    "Pontos a melhorar na próxima abordagem: responder mais rápido, confirmar objeção de preço/prazo antes da proposta e agendar um próximo passo objetivo com data.",
  ].join("\n\n");

  const geminiKey =
    readServerEnv("LLM_GOOGLE_API_KEY_PRIMARY") ||
    readServerEnv("GOOGLE_API_KEY") ||
    readServerEnv("GEMINI_API_KEY");
  if (geminiKey && transcript) {
    const prompt = [
      "Você é um diretor comercial analisando um lead PERDIDO.",
      "Escreva um relatório objetivo em português do Brasil (sem markdown, máximo 5 frases) com exatamente 3 tópicos:",
      "1) Por que foi perdido (evidência da conversa).",
      "2) Objeção ou falha de condução detectada.",
      "3) O que melhorar na próxima abordagem (ação prática).",
    ].join("\n");
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(geminiKey.trim())}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: prompt }] },
            contents: [{ role: "user", parts: [{ text: transcript }] }],
            generationConfig: { temperature: 0.25, maxOutputTokens: 450 },
          }),
          signal: AbortSignal.timeout(12_000),
        }
      );
      if (res.ok) {
        const json = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const txt = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (txt) report = txt;
      }
    } catch {
      // keep deterministic fallback
    }
  }

  const nowIso = new Date().toISOString();
  await admin
    .from("contacts")
    .update({ relatorio_perda: report, relatorio_perda_em: nowIso })
    .eq("id", contactId)
    .eq("tenant_id", tenantId);

  return NextResponse.json({ ok: true, report, generatedAt: nowIso });
}
