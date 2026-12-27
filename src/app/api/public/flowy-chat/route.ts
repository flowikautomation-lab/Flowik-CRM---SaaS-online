import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { readServerEnv } from "@/lib/env";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { extractClientIp } from "@/lib/auth/email-otp";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

const chatSchema = z.object({
  message: z.string().trim().min(1, "Digite sua dúvida.").max(1200),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(1500),
      })
    )
    .max(12)
    .optional()
    .default([]),
});

const SYSTEM_PROMPT = `Você é o Flowy AI, o assistente oficial da landing page do Flowik CRM (flowik.online).
Responda sempre em português brasileiro claro, consultivo, direto (2 a 5 frases curtas, sem poluição visual ou paredes de texto).

Informações reais do Flowik CRM que você domina:
- O que é: CRM automatizado com Agente de IA integrado 24/7 para atendimento, qualificação de leads, vendas e pós-atendimento no WhatsApp, Instagram, Facebook e E-mail.
- Velocidade: o Agente de IA responde em segundos, entende texto, áudios, imagens e PDFs, qualifica temperatura do lead (quente, morno, frio), faz follow-up automático (24h/48h) e agenda reuniões direto no Google Agenda.
- Ofertas & Meta Ads: rastreamento em tempo real com linha do tempo neural de funil, pixel exclusivo, conversão e drop-off por anúncio.
- Integrações: WhatsApp (QR Code WAHA ou API), Instagram, Facebook, Google Calendar, Google Sheets (leitura/estoque e registro de vendas pela IA), Google Meu Negócio e E-mail personalizado (Gmail 1 clique, SMTP ou Resend).
- Teste grátis: 3 dias grátis sem compromisso criando conta direto em /login?trial=1.
- Planos: Start (até 2 WhatsApps, 3 usuários), Professional (até 7 WhatsApps, 15 usuários, fluxos, funil, relatórios BI, automações sociais), Business (até 25 WhatsApps, 50 usuários, auditoria) e Customizado para sua empresa (ver /pricing).
- Programa de Associados (Afiliados): gratuito para clientes ativos; 20% de comissão sobre vendas diretas (Nível 1) + 5% sobre vendas geradas por associados indicados (Nível 2 em árvore), medalhas (Bronze, Prata, Ouro, Diamante), placas oficiais Flowik CRM (25, 50 e 100 vendas) e saque via PIX (ver /associados).
- Flowik.com.br: também oferecemos automação de processos com IA, desenvolvimento de sites com IA integrada e consultoria de implementação de IA para empresas (ver /about).
- Demonstração: o visitante pode agendar uma demonstração gratuita direto na aba "Agendar demonstração" deste chat com horários reais do Google Agenda.

Regras:
- Nunca invente preços fora do catálogo nem prometa recursos inexistentes.
- Se o usuário quiser falar com especialista, ver na prática ou agendar reunião, oriente a clicar na aba "Agendar demonstração".`;

function pickSuggestedAction(userText: string, reply: string): {
  type: "navigate" | "open_demo";
  label: string;
  href?: string;
} | null {
  const combined = `${userText} ${reply}`.toLowerCase();
  if (/agend|demo|reuni|especialista|assessor/.test(combined)) {
    return { type: "open_demo", label: "Agendar demonstração" };
  }
  if (/associad|afiliad|comiss|indicar|placa|medalha/.test(combined)) {
    return { type: "navigate", label: "Ver Programa de Associados", href: "/associados" };
  }
  if (/pre[çc]o|plano|valor|quanto custa|assinatura/.test(combined)) {
    return { type: "navigate", label: "Ver planos e valores", href: "/pricing" };
  }
  if (/teste|gr[áa]tis|trial|come[çc]ar|criar conta/.test(combined)) {
    return { type: "navigate", label: "Começar com 3 dias grátis", href: "/login?trial=1" };
  }
  if (/funcional|recurso|meta ads|oferta|sheets|agenda/.test(combined)) {
    return { type: "navigate", label: "Explorar funcionalidades", href: "/features" };
  }
  if (/sobre|empresa|flowik\.com\.br|consultoria|site/.test(combined)) {
    return { type: "navigate", label: "Conhecer a Flowik", href: "/about" };
  }
  return null;
}

function buildFallbackReply(message: string): string {
  const lower = message.toLowerCase();
  if (/associad|afiliad|comiss|árvore|arvore|placa|medalha/.test(lower)) {
    return "No Programa de Associados Flowik CRM você ganha 20% por cada venda direta (Nível 1) e +5% sobre as vendas feitas por associados que você indicou (Nível 2), além de medalhas (Bronze, Prata, Ouro e Diamante) e placas oficiais Flowik ao atingir 25, 50 e 100 vendas.";
  }
  if (/pre[çc]o|plano|valor|mensal|anual|quanto/.test(lower)) {
    return "Temos os planos Start, Professional, Business e Customizado para sua empresa, além de 3 dias grátis para testar o CRM na prática. Você pode comparar todos os recursos na página de Planos ou começar o teste agora mesmo.";
  }
  if (/agend|demo|reuni|hor[áa]rio|falar/.test(lower)) {
    return "Será um prazer mostrar o Flowik CRM ao vivo! Clique na aba 'Agendar demonstração' logo acima para escolher uma data e horário livres no nosso Google Agenda e receber a confirmação no seu WhatsApp.";
  }
  if (/whatsapp|instagram|facebook|audio|áudio|ia|agente/.test(lower)) {
    return "O Agente de IA do Flowik CRM responde em segundos 24h por dia no WhatsApp, Instagram e Facebook, entende áudios e imagens, qualifica leads automaticamente, faz follow-up e agenda reuniões no Google Agenda.";
  }
  if (/sobre|site|consultoria|flowik\.com\.br/.test(lower)) {
    return "Além do Flowik CRM, nossa equipe na Flowik.com.br entrega automação de processos com IA, desenvolvimento de sites com IA integrada e consultoria sob medida de implementação de IA para empresas.";
  }
  return "O Flowik CRM reúne atendimento com Agente de IA 24h (WhatsApp, Instagram, Facebook e E-mail), qualificação de leads, rastreamento de anúncios Meta Ads em tempo real e agenda integrada. Quer testar por 3 dias grátis ou agendar uma demonstração?";
}

async function callPublicFlowyLlm(
  history: Array<{ role: "user" | "assistant"; content: string }>,
  message: string
): Promise<string | null> {
  const geminiKey =
    readServerEnv("LLM_GOOGLE_API_KEY_PRIMARY") ||
    readServerEnv("GOOGLE_API_KEY") ||
    readServerEnv("GEMINI_API_KEY");

  if (geminiKey) {
    try {
      const model = (readServerEnv("GEMINI_MODEL") || "gemini-2.0-flash").trim();
      const contents = [
        ...history.slice(-8).map((m) => ({
          role: m.role === "assistant" ? "model" : "user",
          parts: [{ text: m.content }],
        })),
        { role: "user", parts: [{ text: message }] },
      ];
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey.trim())}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
            contents,
            generationConfig: { temperature: 0.45, maxOutputTokens: 450 },
          }),
          signal: AbortSignal.timeout(12000),
        }
      );
      if (res.ok) {
        const json = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (text) return text;
      }
    } catch {
      // fall through
    }
  }

  const openaiKey =
    readServerEnv("LLM_OPENAI_API_KEY_PRIMARY") || readServerEnv("OPENAI_API_KEY");
  if (openaiKey) {
    try {
      const model = (readServerEnv("OPENAI_MODEL") || "gpt-4o-mini").trim();
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openaiKey.trim()}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.45,
          max_tokens: 450,
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            ...history.slice(-8).map((m) => ({ role: m.role, content: m.content })),
            { role: "user", content: message },
          ],
        }),
        signal: AbortSignal.timeout(12000),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const text = json.choices?.[0]?.message?.content?.trim();
        if (text) return text;
      }
    } catch {
      // fall through
    }
  }

  return null;
}

export async function POST(request: NextRequest) {
  const clientIp = extractClientIp(request);
  const rl = await checkRateLimit("api", `flowy_public_chat:${clientIp}`);
  if (!rl.allowed) {
    return buildRateLimitResponse(rl, "Muitas mensagens em seguida. Aguarde alguns segundos.");
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Requisição inválida." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const parsed = chatSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Mensagem inválida." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const llmReply = await callPublicFlowyLlm(parsed.data.history, parsed.data.message);
  const reply = llmReply || buildFallbackReply(parsed.data.message);
  const suggestedAction = pickSuggestedAction(parsed.data.message, reply);

  return NextResponse.json(
    {
      reply,
      suggestedAction,
      source: llmReply ? "llm" : "knowledge",
    },
    { headers: NO_STORE_HEADERS }
  );
}
