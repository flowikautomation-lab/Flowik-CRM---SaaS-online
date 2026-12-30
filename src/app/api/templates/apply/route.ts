import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { verifyCsrfOrigin } from "@/lib/security/session";

const bodySchema = z.object({
  tenantId: z.string().uuid(),
  niche: z.enum(["odonto", "imobiliaria", "estetica", "infoprodutor", "oficina", "advocacia"]),
});

interface NicheTemplate {
  nome: string;
  agentPrompt: string;
  stages: Array<{ nome: string; cor: string }>;
  funnels: Array<{
    nome: string;
    emoji: string;
    cor: string;
    descricao: string;
    ai_trigger_hint: string;
    texts: string[];
  }>;
  followUp24h: string;
  followUp48h: string;
}

const TEMPLATES: Record<z.infer<typeof bodySchema>["niche"], NicheTemplate> = {
  odonto: {
    nome: "Clínica Odontológica",
    agentPrompt:
      "Você é o assistente de atendimento de uma clínica odontológica moderna. Seja acolhedor, objetivo e focado em agendar avaliação presencial. Pergunte qual tratamento o paciente procura (clareamento, implante, aparelho, limpeza ou dor), verifique preferência de turno (manhã/tarde) e ofereça horários disponíveis. Nunca dê diagnóstico médico definitivo.",
    stages: [
      { nome: "Novo paciente", cor: "#3B82F6" },
      { nome: "Em triagem", cor: "#8B5CF6" },
      { nome: "Avaliação agendada", cor: "#F59E0B" },
      { nome: "Orçamento enviado", cor: "#06B6D4" },
      { nome: "Tratamento fechado", cor: "#10B981" },
    ],
    funnels: [
      {
        nome: "Avaliação & Horários",
        emoji: "🦷",
        cor: "#0EA5E9",
        descricao: "Convite acolhedor para avaliação inicial",
        ai_trigger_hint: "quando o lead demonstrar interesse em marcar consulta ou avaliação",
        texts: [
          "Olá {nome}! Nossa avaliação inicial é completa e sem compromisso para planejarmos o melhor cuidado para o seu sorriso.",
          "Prefere vir no período da manhã ou da tarde? Já separo um horário para você!",
        ],
      },
      {
        nome: "Lembrete de Cuidado",
        emoji: "✨",
        cor: "#10B981",
        descricao: "Retorno para quem recebeu orçamento",
        ai_trigger_hint: "quando o paciente já recebeu orçamento e ficou de pensar",
        texts: [
          "Oi {nome}, ficou alguma dúvida sobre o plano de tratamento que conversamos? Temos condições facilitadas de parcelamento para você começar com tranquilidade.",
        ],
      },
    ],
    followUp24h: "Oi {nome}! Passando rapidinho para saber se você quer garantir sua avaliação essa semana. Consigo verificar um horário bom para você!",
    followUp48h: "Olá {nome}, caso ainda tenha interesse no seu tratamento, nossa agenda abriu novos horários. Me avise que reservo o seu!",
  },
  imobiliaria: {
    nome: "Imobiliária & Corretores",
    agentPrompt:
      "Você é um consultor imobiliário ágil e consultivo. Qualifique rapidamente o perfil do lead: objetivo (morar ou investir), bairro desejado, faixa de valor e forma de pagamento (financiamento, à vista ou permuta). Sempre direcione para uma visita presencial ou chamada rápida com o corretor.",
    stages: [
      { nome: "Novo lead", cor: "#3B82F6" },
      { nome: "Qualificação perfil", cor: "#8B5CF6" },
      { nome: "Visita agendada", cor: "#F59E0B" },
      { nome: "Proposta", cor: "#06B6D4" },
      { nome: "Venda fechada", cor: "#10B981" },
    ],
    funnels: [
      {
        nome: "Apresentação & Visita",
        emoji: "🏠",
        cor: "#2563EB",
        descricao: "Sequência inicial para agendar visita",
        ai_trigger_hint: "quando o lead pedir detalhes de um imóvel ou quiser conhecer",
        texts: [
          "Olá {nome}! Tenho opções muito alinhadas com o que você procura.",
          "Para eu separar as melhores unidades (e já verificar disponibilidade de visita), você busca imóvel para morar ou investir?",
        ],
      },
    ],
    followUp24h: "Oi {nome}! Consegui separar 2 opções que acabaram de entrar na carteira e combinam com seu perfil. Quer que eu te mande os detalhes?",
    followUp48h: "{nome}, os imóveis nessa faixa costumam sair rápido. Quer agendar uma visita rápida essa semana sem compromisso?",
  },
  estetica: {
    nome: "Clínica de Estética",
    agentPrompt:
      "Você é consultora de uma clínica de estética premium. Atenda com leveza, empatia e elegância. Identifique a queixa principal (rosto, corpo, harmonização, depilação ou rejuvenescimento), destaque resultados naturais e convide para uma avaliação personalizada com especialista.",
    stages: [
      { nome: "Interessada", cor: "#EC4899" },
      { nome: "Avaliação marcada", cor: "#8B5CF6" },
      { nome: "Protocolo enviado", cor: "#F59E0B" },
      { nome: "Fechou pacote", cor: "#10B981" },
    ],
    funnels: [
      {
        nome: "Convite Avaliação",
        emoji: "✨",
        cor: "#EC4899",
        descricao: "Apresentação do protocolo personalizado",
        ai_trigger_hint: "quando o lead perguntar preço de procedimento ou como funciona",
        texts: [
          "Oi {nome}! Cada pele e objetivo pedem um protocolo sob medida, por isso começamos sempre com uma avaliação personalizada.",
          "Qual área você gostaria de priorizar primeiro para eu já verificar um horário especial?",
        ],
      },
    ],
    followUp24h: "Oi {nome}! Tudo bem? Restaram alguns horários essa semana para avaliação personalizada. Quer que eu reserve um para você?",
    followUp48h: "{nome}, lembrei de você! Caso queira conhecer nossos protocolos e condições especiais do mês, é só me responder aqui.",
  },
  infoprodutor: {
    nome: "Infoprodutor & Lançamento",
    agentPrompt:
      "Você é um closer consultivo de infoproduto/mentoria. Responda rápido, gere clareza sobre a transformação do método, quebre objeções de tempo/garantia/parcelamento e leve o lead para concluir a inscrição no checkout ou agendar uma call estratégica.",
    stages: [
      { nome: "Capturado", cor: "#3B82F6" },
      { nome: "Qualificado", cor: "#8B5CF6" },
      { nome: "Checkout pendente", cor: "#F59E0B" },
      { nome: "Call agendada", cor: "#06B6D4" },
      { nome: "Aluno matriculado", cor: "#10B981" },
    ],
    funnels: [
      {
        nome: "Oferta & Garantia",
        emoji: "🚀",
        cor: "#6366F1",
        descricao: "Resumo da oferta + quebra de objeção",
        ai_trigger_hint: "quando o lead perguntar preço, como funciona a garantia ou link de compra",
        texts: [
          "{nome}, você entra com acesso imediato, suporte completo e garantia incondicional para testar na prática.",
          "Qual é a sua maior dúvida hoje antes de garantir sua vaga?",
        ],
      },
    ],
    followUp24h: "Oi {nome}! Vi que você demonstrou interesse ontem. Conseguiu tirar todas as suas dúvidas ou quer que eu te ajude com a inscrição?",
    followUp48h: "{nome}, passando para avisar que estamos encerrando as condições atuais em breve. Se quiser garantir sua vaga, me chama aqui!",
  },
  oficina: {
    nome: "Oficina Mecânica & Auto",
    agentPrompt:
      "Você é o consultor técnico de uma oficina/estética automotiva confiável. Pergunte modelo/ano do veículo e o problema ou serviço desejado (revisão, freios, ar, estética, funilaria). Passe segurança, transparência no orçamento e agende horário para entrega do veículo.",
    stages: [
      { nome: "Orçamento pedido", cor: "#3B82F6" },
      { nome: "Diagnóstico", cor: "#8B5CF6" },
      { nome: "Orçamento aprovado", cor: "#F59E0B" },
      { nome: "Veículo na loja", cor: "#06B6D4" },
      { nome: "Entregue / Pago", cor: "#10B981" },
    ],
    funnels: [
      {
        nome: "Pré-orçamento",
        emoji: "🚗",
        cor: "#F97316",
        descricao: "Coleta rápida de modelo, ano e serviço",
        ai_trigger_hint: "quando o cliente pedir orçamento sem informar carro ou ano",
        texts: [
          "Olá {nome}! Para te passar um orçamento certinho e rápido, me envia o modelo, ano do veículo e qual serviço ou sintoma você notou.",
        ],
      },
    ],
    followUp24h: "Oi {nome}! Ficou alguma dúvida sobre o orçamento do seu veículo? Conseguimos encaixar seu carro ainda essa semana.",
    followUp48h: "Olá {nome}, quando quiser agendar a revisão ou serviço, é só mandar um ok aqui que separo a vaga no box!",
  },
  advocacia: {
    nome: "Escritório de Advocacia",
    agentPrompt:
      "Você é a triagem inicial de um escritório de advocacia. Seja discreto, empático e profissional. Colete um resumo breve do caso (área: trabalhista, família, cível, previdenciário ou empresarial), identifique urgência/prazo e agende consulta com o advogado especialista. Não prometa resultado de processo.",
    stages: [
      { nome: "Nova consulta", cor: "#3B82F6" },
      { nome: "Triagem jurídica", cor: "#8B5CF6" },
      { nome: "Reunião marcada", cor: "#F59E0B" },
      { nome: "Contrato enviado", cor: "#06B6D4" },
      { nome: "Cliente contratado", cor: "#10B981" },
    ],
    funnels: [
      {
        nome: "Triagem Confidencial",
        emoji: "⚖️",
        cor: "#475569",
        descricao: "Acolhimento sigiloso para agendar consulta",
        ai_trigger_hint: "quando o cliente relatar problema jurídico inicial",
        texts: [
          "Olá {nome}, seu contato é totalmente confidencial.",
          "Para direcionarmos ao advogado especialista certo, pode me resumir brevemente a situação e se há algum prazo ou audiência próxima?",
        ],
      },
    ],
    followUp24h: "Olá {nome}, tudo bem? Caso ainda precise de orientação jurídica sobre o seu caso, temos horários disponíveis para consulta.",
    followUp48h: "{nome}, ficamos à disposição para analisar sua documentação com sigilo total quando você achar melhor.",
  },
};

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
  if (!parsed.success) return NextResponse.json({ error: "Template inválido." }, { status: 400 });

  const { tenantId, niche } = parsed.data;
  const [{ data: member }, { data: profile }] = await Promise.all([
    admin.from("tenant_members").select("role, ativo").eq("tenant_id", tenantId).eq("user_id", user.id).maybeSingle(),
    admin.from("profiles").select("is_super_admin").eq("id", user.id).maybeSingle(),
  ]);
  if (!profile?.is_super_admin && (!member || member.ativo === false)) {
    return NextResponse.json({ error: "Sem permissão." }, { status: 403 });
  }

  const tpl = TEMPLATES[niche];

  // 1. Update tenant segment & AI commercial prompt
  await admin
    .from("tenants")
    .update({ business_segment: tpl.nome, ia_prompt: tpl.agentPrompt, ia_ativa: true })
    .eq("id", tenantId);

  // 2. Update or create default commercial agent
  const { data: existingAgent } = await admin
    .from("ai_agents")
    .select("id")
    .eq("tenant_id", tenantId)
    .order("criado_em", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (existingAgent) {
    await admin
      .from("ai_agents")
      .update({ prompt_sistema: tpl.agentPrompt, ativo: true })
      .eq("id", existingAgent.id)
      .eq("tenant_id", tenantId);
  } else {
    await admin.from("ai_agents").insert({
      tenant_id: tenantId,
      nome: "Atendimento Comercial",
      tipo: "atendimento",
      prompt_sistema: tpl.agentPrompt,
      ativo: true,
    });
  }

  // 3. Ensure pipeline stages exist (append only missing stage names)
  const { data: existingStages } = await admin
    .from("pipeline_stages")
    .select("nome, ordem")
    .eq("tenant_id", tenantId);
  const existingNames = new Set((existingStages || []).map((s) => String(s.nome).toLowerCase()));
  let nextOrdem = (existingStages || []).length;
  for (const st of tpl.stages) {
    if (!existingNames.has(st.nome.toLowerCase())) {
      await admin.from("pipeline_stages").insert({
        tenant_id: tenantId,
        nome: st.nome,
        cor: st.cor,
        ordem: nextOrdem++,
      });
    }
  }

  // 4. Create quick funnels (skip duplicates by name)
  const { data: existingFunnels } = await admin
    .from("quick_funnels")
    .select("nome")
    .eq("tenant_id", tenantId);
  const funnelNames = new Set((existingFunnels || []).map((f) => String(f.nome).toLowerCase()));
  let createdFunnels = 0;

  for (let fi = 0; fi < tpl.funnels.length; fi++) {
    const f = tpl.funnels[fi];
    if (funnelNames.has(f.nome.toLowerCase())) continue;
    const { data: insertedFunnel } = await admin
      .from("quick_funnels")
      .insert({
        tenant_id: tenantId,
        nome: f.nome,
        emoji: f.emoji,
        cor: f.cor,
        descricao: f.descricao,
        ai_enabled: true,
        ai_trigger_hint: f.ai_trigger_hint,
        ordem: fi,
      })
      .select("id")
      .single();

    if (insertedFunnel?.id) {
      createdFunnels += 1;
      for (let ti = 0; ti < f.texts.length; ti++) {
        await admin.from("quick_funnel_items").insert({
          tenant_id: tenantId,
          funnel_id: insertedFunnel.id,
          tipo: "texto",
          conteudo: f.texts[ti],
          delay_ms: 850,
          ordem: ti,
        });
      }
    }
  }

  // 5. Upsert 24h and 48h follow-up rules (best-effort if table matches)
  try {
    const { data: existingRules } = await admin
      .from("follow_up_rules")
      .select("id, delay_hours")
      .eq("tenant_id", tenantId);
    const has24 = (existingRules || []).some((r) => Number(r.delay_hours) === 24);
    const has48 = (existingRules || []).some((r) => Number(r.delay_hours) === 48);
    if (!has24) {
      await admin.from("follow_up_rules").insert({
        tenant_id: tenantId,
        nome: `Follow-up 24h (${tpl.nome})`,
        delay_hours: 24,
        mensagem: tpl.followUp24h,
        ativo: true,
      });
    }
    if (!has48) {
      await admin.from("follow_up_rules").insert({
        tenant_id: tenantId,
        nome: `Follow-up 48h (${tpl.nome})`,
        delay_hours: 48,
        mensagem: tpl.followUp48h,
        ativo: true,
      });
    }
  } catch {
    // Non-fatal if follow_up_rules columns vary
  }

  return NextResponse.json({
    ok: true,
    template: tpl.nome,
    createdFunnels,
  });
}
