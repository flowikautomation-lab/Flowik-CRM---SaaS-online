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
  if (!supabase || !admin) {
    return NextResponse.json({ error: "Serviço indisponível." }, { status: 503 });
  }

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

  const [{ data: contact }, { data: messages }, { data: products }] = await Promise.all([
    admin
      .from("contacts")
      .select("id, nome, empresa, lead_temperature, notas, valor_estimado")
      .eq("id", contactId)
      .eq("tenant_id", tenantId)
      .maybeSingle(),
    admin
      .from("messages")
      .select("direcao, remetente, tipo, conteudo")
      .eq("contact_id", contactId)
      .eq("tenant_id", tenantId)
      .order("criado_em", { ascending: false })
      .limit(18),
    admin
      .from("products")
      .select("nome, preco, descricao")
      .eq("tenant_id", tenantId)
      .eq("ativo", true)
      .limit(8),
  ]);

  if (!contact) return NextResponse.json({ error: "Contato não encontrado." }, { status: 404 });

  const firstName = String(contact.nome || "").trim().split(/\s+/)[0] || "tudo bem";
  const ordered = [...(messages || [])].reverse();
  const transcript = ordered
    .map((m) => {
      const who = m.direcao === "in" ? "Lead" : m.remetente === "ia" ? "IA" : "Vendedor";
      return `${who}: ${String(m.conteudo || `[${m.tipo}]`).replace(/\s+/g, " ").trim().slice(0, 220)}`;
    })
    .join("\n");

  const catalogText = (products || [])
    .map((p) => `- ${p.nome}${p.preco ? ` (R$ ${p.preco})` : ""}: ${String(p.descricao || "").slice(0, 80)}`)
    .join("\n");

  let suggestions: Array<{ label: string; text: string }> = [
    {
      label: "Direta",
      text: `${firstName}, para te ajudar da melhor forma, qual é a sua principal dúvida hoje para avançarmos?`,
    },
    {
      label: "Consultiva",
      text: `Entendi seu ponto, ${firstName}! Me conta rapidinho qual resultado você busca primeiro para eu te indicar a opção ideal.`,
    },
    {
      label: "Fechamento",
      text: `${firstName}, tenho dois horários livres amanhã para fecharmos os detalhes em 15 minutos. Prefere manhã ou tarde?`,
    },
  ];

  const geminiKey =
    readServerEnv("LLM_GOOGLE_API_KEY_PRIMARY") ||
    readServerEnv("GOOGLE_API_KEY") ||
    readServerEnv("GEMINI_API_KEY");

  if (geminiKey && transcript) {
    const sysPrompt = [
      "Você é o Copiloto do Vendedor de um CRM comercial brasileiro.",
      "Gere exatamente 3 sugestões curtas e naturais de próxima mensagem para WhatsApp (prontas para copiar/enviar).",
      'Responda SOMENTE em JSON válido no formato: {"suggestions":[{"label":"Direta","text":"..."},{"label":"Consultiva","text":"..."},{"label":"Fechamento","text":"..."}]}',
      "Sem markdown, sem explicações extras, sem travessões.",
    ].join("\n");

    const userPrompt = [
      `Lead: ${contact.nome || "Cliente"} | Empresa: ${contact.empresa || "não informada"} | Temperatura: ${contact.lead_temperature || "não classificado"}`,
      catalogText ? `Produtos/Serviços disponíveis:\n${catalogText}` : "",
      `Últimas mensagens:\n${transcript}`,
    ]
      .filter(Boolean)
      .join("\n\n");

    for (const model of ["gemini-3.5-flash-lite", "gemini-flash-lite-latest"]) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiKey.trim())}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: sysPrompt }] },
              contents: [{ role: "user", parts: [{ text: userPrompt }] }],
              generationConfig: {
                temperature: 0.45,
                maxOutputTokens: 500,
                responseMimeType: "application/json",
              },
            }),
            signal: AbortSignal.timeout(10_000),
          }
        );
        if (!res.ok) continue;
        const json = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (!rawText) continue;
        const parsedJson = JSON.parse(rawText) as {
          suggestions?: Array<{ label?: string; text?: string }>;
        };
        const valid = (parsedJson.suggestions || [])
          .filter((s) => s.label && s.text)
          .slice(0, 3)
          .map((s) => ({ label: String(s.label).trim(), text: String(s.text).trim() }));
        if (valid.length > 0) {
          suggestions = valid;
          break;
        }
      } catch {
        // try fallback model or keep deterministic suggestions
      }
    }
  }

  return NextResponse.json({ ok: true, suggestions });
}
