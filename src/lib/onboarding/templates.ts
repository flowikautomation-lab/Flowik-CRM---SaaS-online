import type {
  OnboardingGoalKey,
  OnboardingSegmentKey,
} from "@config/onboarding";
import type { Locale } from "@/types/saas";

export interface OnboardingSegmentGoalTemplate {
  tone: "consultative" | "friendly" | "executive";
  prompt: string;
  faqs: string;
  skills: Array<{ nome: string; descricao: string }>;
  integracoesConfig: Record<string, { ler?: boolean; enviar?: boolean }>;
  qualificationQuestions: string[];
  funnelStages: Array<{ name: string; color: string }>;
}

interface SegmentProfile {
  labelPt: string;
  labelEn: string;
  labelEs: string;
  tone: "consultative" | "friendly" | "executive";
  contextPt: string;
  contextEn: string;
  contextEs: string;
  faqsPt: string[];
  faqsEn: string[];
  faqsEs: string[];
  questionsPt: string[];
  questionsEn: string[];
  questionsEs: string[];
  stagesPt: string[];
  stagesEn: string[];
  stagesEs: string[];
}

const SEGMENT_PROFILES: Record<OnboardingSegmentKey, SegmentProfile> = {
  saas: {
    labelPt: "SaaS & Tecnologia B2B",
    labelEn: "SaaS & B2B Tech",
    labelEs: "SaaS y Tecnología B2B",
    tone: "consultative",
    contextPt:
      "Atenda decisores e equipes comerciais com linguagem clara, técnica na medida certa e foco em retorno prático, agilidade de implantação e integração.",
    contextEn:
      "Engage decision makers and revenue teams with clear, practical language focused on ROI, fast onboarding, and seamless integrations.",
    contextEs:
      "Atiende a decisores y equipos comerciales con lenguaje claro y enfoque en retorno práctico, rápida implementación e integraciones.",
    faqsPt: [
      "Qual o prazo de implantação? A ativação inicial leva menos de 15 minutos e conectamos seus canais no mesmo dia.",
      "Preciso saber programar? Não, todo o painel e os fluxos visuais funcionam sem código.",
      "Tem período de teste? Sim, você pode testar na prática antes de escalar sua equipe.",
    ],
    faqsEn: [
      "How fast is onboarding? Setup takes under 15 minutes with instant channel connection.",
      "Do I need developers? No, everything works out of the box without code.",
    ],
    faqsEs: [
      "¿Cuánto tarda la implementación? La activación inicial toma menos de 15 minutos.",
      "¿Necesito programadores? No, todo funciona sin código.",
    ],
    questionsPt: [
      "Qual o tamanho atual da sua equipe ou volume mensal de atendimentos?",
      "Qual ferramenta ou planilha vocês usam hoje para gerenciar leads?",
      "Qual prazo ideal para colocar a nova solução em produção?",
      "Você é o responsável pela decisão ou participa com outra área?",
    ],
    questionsEn: [
      "How large is your team or monthly conversation volume?",
      "Which CRM or spreadsheet are you currently using?",
      "What is your ideal go-live timeline?",
    ],
    questionsEs: [
      "¿Cuál es el tamaño actual de tu equipo o volumen mensual de leads?",
      "¿Qué herramienta o planilla utilizan hoy?",
      "¿En qué plazo buscan activar la solución?",
    ],
    stagesPt: ["Novo Lead", "Qualificado por IA", "Demo Agendada", "Proposta Enviada", "Fechado Ganho"],
    stagesEn: ["New Lead", "AI Qualified", "Demo Booked", "Proposal Sent", "Closed Won"],
    stagesEs: ["Nuevo Lead", "Calificado por IA", "Demo Agendada", "Propuesta Enviada", "Cerrado Ganado"],
  },
  ecommerce: {
    labelPt: "E-commerce & Varejo",
    labelEn: "E-commerce & Retail",
    labelEs: "E-commerce y Retail",
    tone: "friendly",
    contextPt:
      "Atenda compradores com simpatia, rapidez e objetividade. Tire dúvidas de produtos, estoque, variações, frete, prazo de entrega e facilite o fechamento do pedido.",
    contextEn:
      "Help shoppers quickly and warmly. Answer product, stock, shipping, and delivery questions to convert conversations into completed orders.",
    contextEs:
      "Atiende a compradores con cercanía y rapidez. Responde dudas de productos, stock, envíos y facilita el cierre del pedido.",
    faqsPt: [
      "Qual o prazo de entrega? Enviamos com código de rastreio logo após a confirmação do pagamento.",
      "Quais formas de pagamento aceitam? Aceitamos Pix com aprovação imediata e cartão de crédito parcelado.",
      "Posso trocar se não servir? Sim, nossa política de troca é simples e sem burocracia.",
    ],
    faqsEn: [
      "How fast is shipping? Orders ship with tracking right after payment confirmation.",
      "Which payment methods are accepted? Cards and instant digital payments.",
    ],
    faqsEs: [
      "¿Cuánto tarda el envío? Despachamos con seguimiento luego de confirmar el pago.",
      "¿Qué medios de pago aceptan? Tarjetas y pagos instantáneos.",
    ],
    questionsPt: [
      "Qual produto ou categoria você está procurando hoje?",
      "Qual a quantidade estimada do seu pedido?",
      "Prefere entrega expressa ou retirada?",
      "Já comprou conosco anteriormente?",
    ],
    questionsEn: [
      "Which product or category are you looking for today?",
      "What quantity do you need?",
      "Do you prefer express delivery or pickup?",
    ],
    questionsEs: [
      "¿Qué producto o categoría buscas hoy?",
      "¿Qué cantidad estimada necesitas?",
      "¿Prefieres envío exprés o retiro?",
    ],
    stagesPt: ["Novo Contato", "Orçamento IA", "Link Enviado", "Pagamento Pendente", "Pedido Confirmado"],
    stagesEn: ["New Contact", "AI Quote", "Link Sent", "Pending Payment", "Order Confirmed"],
    stagesEs: ["Nuevo Contacto", "Cotización IA", "Enlace Enviado", "Pago Pendiente", "Pedido Confirmado"],
  },
  clinic: {
    labelPt: "Clínicas & Saúde",
    labelEn: "Clinics & Healthcare",
    labelEs: "Clínicas y Salud",
    tone: "friendly",
    contextPt:
      "Atenda pacientes com acolhimento, clareza e cuidado. Identifique a especialidade ou procedimento buscado, tire dúvidas básicas de preparo/convênio e nunca forneça diagnósticos médicos.",
    contextEn:
      "Assist patients warmly and clearly. Identify the requested specialty or procedure, answer scheduling/insurance basics, and never give medical diagnoses.",
    contextEs:
      "Atiende a pacientes con calidez y claridad. Identifica la especialidad o procedimiento buscado y nunca brindes diagnósticos médicos.",
    faqsPt: [
      "Atendem convênio ou particular? Atendemos particular com condições facilitadas e avaliamos reembolso/convênios elegíveis na triagem.",
      "Quais horários vocês têm disponíveis? Temos atendimento em turnos da manhã e da tarde mediante agendamento.",
      "Onde fica a clínica? Enviamos o endereço completo e a localização no mapa assim que confirmar seu interesse.",
    ],
    faqsEn: [
      "Do you accept insurance or private visits? We offer private care and help check plan coverage during triage.",
      "What hours are available? Morning and afternoon slots by appointment.",
    ],
    faqsEs: [
      "¿Atienden por obra social o particular? Atendemos de forma particular y verificamos coberturas en la admisión.",
      "¿Qué horarios tienen disponibles? Turnos mañana y tarde con reserva previa.",
    ],
    questionsPt: [
      "Para qual especialidade ou procedimento você busca atendimento?",
      "Você já é paciente ou será sua primeira avaliação?",
      "Qual período prefere para agendamento (manhã ou tarde)?",
      "Atendimento particular ou via convênio?",
    ],
    questionsEn: [
      "Which specialty or procedure are you looking for?",
      "Are you a returning patient or is this your first evaluation?",
      "Do you prefer morning or afternoon appointments?",
    ],
    questionsEs: [
      "¿Para qué especialidad o procedimiento buscas turno?",
      "¿Ya eres paciente o es tu primera evaluación?",
      "¿Prefieres horario de mañana o de tarde?",
    ],
    stagesPt: ["Primeiro Contato", "Triagem IA", "Horário Sugerido", "Consulta Confirmada", "Compareceu"],
    stagesEn: ["First Contact", "AI Triage", "Suggested Slot", "Appointment Booked", "Attended"],
    stagesEs: ["Primer Contacto", "Admisión IA", "Horario Sugerido", "Turno Confirmado", "Asistió"],
  },
  real_estate: {
    labelPt: "Imobiliária & Construtora",
    labelEn: "Real Estate & Construction",
    labelEs: "Inmobiliaria y Constructora",
    tone: "executive",
    contextPt:
      "Atenda interessados em imóveis com postura consultiva e ágil. Mapeie objetivo (moradia ou investimento), bairro, número de quartos, faixa de valor e forma de pagamento.",
    contextEn:
      "Assist property buyers and investors efficiently. Capture intent (living or investment), preferred neighborhood, size, budget, and financing needs.",
    contextEs:
      "Atiende a interesados en propiedades con agilidad. Identifica objetivo (vivienda o inversión), zona, dormitorios y rango de presupuesto.",
    faqsPt: [
      "Vocês aceitam financiamento ou permuta? Sim, analisamos financiamento bancário e propostas com entrada facilitada conforme o imóvel.",
      "Posso agendar uma visita presencial? Sim, confirmamos os melhores horários direto com nosso corretor especialista.",
    ],
    faqsEn: [
      "Do you support mortgage financing? Yes, our team supports bank financing and flexible down payments.",
      "Can I schedule an on-site visit? Yes, we book visits directly with our specialist.",
    ],
    faqsEs: [
      "¿Aceptan financiamiento? Sí, evaluamos crédito hipotecario y planes de pago según la unidad.",
      "¿Puedo agendar una visita? Sí, coordinamos visitas presenciales con un asesor.",
    ],
    questionsPt: [
      "Você procura imóvel para moradia ou investimento?",
      "Qual região ou bairro tem preferência?",
      "Quantos dormitórios e faixa de valor está considerando?",
      "Pretende financiar ou comprar à vista?",
    ],
    questionsEn: [
      "Are you looking to live in the property or invest?",
      "Which neighborhood or area do you prefer?",
      "How many bedrooms and what budget range are you considering?",
    ],
    questionsEs: [
      "¿Buscas propiedad para vivir o invertir?",
      "¿Qué zona o barrio prefieres?",
      "¿Cuántos dormitorios y presupuesto estás considerando?",
    ],
    stagesPt: ["Lead Portal", "Perfil Mapeado IA", "Visita Agendada", "Proposta", "Contrato Assinado"],
    stagesEn: ["Portal Lead", "AI Profiled", "Visit Booked", "Offer Sent", "Contract Signed"],
    stagesEs: ["Lead Portal", "Perfil Mapeado IA", "Visita Agendada", "Propuesta", "Contrato Firmado"],
  },
  agency: {
    labelPt: "Agência & Consultoria",
    labelEn: "Agency & Consulting",
    labelEs: "Agencia y Consultoría",
    tone: "executive",
    contextPt:
      "Atenda empresários e gestores com postura estratégica. Entenda o gargalo atual de vendas/marketing, maturidade da empresa, urgência e direcione para diagnóstico ou proposta.",
    contextEn:
      "Engage founders and executives strategically. Uncover growth bottlenecks, current marketing/sales maturity, timeline, and route to a diagnostic call.",
    contextEs:
      "Atiende a directivos y empresarios con enfoque estratégico. Detecta cuellos de botella, urgencia y encamina a un diagnóstico comercial.",
    faqsPt: [
      "Como funciona o diagnóstico? Fazemos uma análise rápida do seu funil e apresentamos um plano de ação sob medida.",
      "Qual o prazo de entrega dos resultados? Estruturamos as primeiras entregas já nas primeiras semanas de projeto.",
    ],
    faqsEn: [
      "How does the diagnostic work? We review your current funnel and propose a tailored roadmap.",
      "When do deliverables start? Initial setup rolls out within the first weeks.",
    ],
    faqsEs: [
      "¿Cómo funciona el diagnóstico? Analizamos tu embudo actual y presentamos un plan a medida.",
      "¿Cuándo comienzan las entregas? En las primeras semanas del proyecto.",
    ],
    questionsPt: [
      "Qual o principal desafio de marketing ou vendas da empresa hoje?",
      "Qual seu faturamento ou investimento mensal atual em mídia?",
      "Em quanto tempo precisa iniciar o projeto?",
      "Quem mais participa da aprovação da proposta?",
    ],
    questionsEn: [
      "What is your main marketing or sales challenge right now?",
      "What is your current monthly ad spend or revenue stage?",
      "How soon do you need to launch?",
    ],
    questionsEs: [
      "¿Cuál es hoy el principal desafío de marketing o ventas?",
      "¿Cuál es tu inversión mensual actual o etapa de facturación?",
      "¿En qué plazo necesitas iniciar?",
    ],
    stagesPt: ["Novo Briefing", "Qualificado IA", "Reunião Diagnóstico", "Proposta", "Cliente Ativo"],
    stagesEn: ["New Brief", "AI Qualified", "Discovery Call", "Proposal", "Active Client"],
    stagesEs: ["Nuevo Briefing", "Calificado IA", "Reunión Diagnóstico", "Propuesta", "Cliente Activo"],
  },
  education: {
    labelPt: "Educação & Infoprodutos",
    labelEn: "Education & Courses",
    labelEs: "Educación e Infoproductos",
    tone: "friendly",
    contextPt:
      "Atenda alunos e interessados com energia positiva e clareza. Apresente metodologia, carga horária, certificado, formatos (ao vivo ou gravado) e tire dúvidas para concluir a matrícula.",
    contextEn:
      "Help prospective students enthusiastically. Explain curriculum, format, certification, and payment options to drive enrollments.",
    contextEs:
      "Atiende a estudiantes e interesados con claridad y energía. Explica metodología, modalidad, certificado y facilidades de inscripción.",
    faqsPt: [
      "Tem certificado reconhecido? Sim, ao concluir o programa você recebe certificado digital oficial.",
      "O acesso é imediato? Sim, após a confirmação você recebe os dados de acesso diretamente no seu e-mail e WhatsApp.",
    ],
    faqsEn: [
      "Is a certificate included? Yes, graduates receive an official digital certificate.",
      "Do I get instant access? Yes, access credentials arrive right after enrollment.",
    ],
    faqsEs: [
      "¿Incluye certificado? Sí, al finalizar obtienes certificado digital oficial.",
      "¿El acceso es inmediato? Sí, tras confirmar la inscripción recibes el acceso al instante.",
    ],
    questionsPt: [
      "Qual curso ou formação despertou seu interesse?",
      "Qual seu nível atual de experiência na área?",
      "Prefere turma ao vivo ou acesso gravado imediato?",
      "Busca capacitação individual ou para equipe corporativa?",
    ],
    questionsEn: [
      "Which course or program caught your interest?",
      "What is your current experience level?",
      "Do you prefer live cohorts or self-paced access?",
    ],
    questionsEs: [
      "¿Qué curso o formación te interesó?",
      "¿Cuál es tu nivel de experiencia actual?",
      "¿Prefieres clases en vivo o acceso grabado?",
    ],
    stagesPt: ["Interessado", "Dúvidas Respondidas IA", "Condição Apresentada", "Matrícula Iniciada", "Aluno Ativo"],
    stagesEn: ["Interested", "Questions Answered", "Offer Shared", "Checkout Started", "Enrolled"],
    stagesEs: ["Interesado", "Dudas Resueltas IA", "Propuesta Enviada", "Inscripción Iniciada", "Alumno Activo"],
  },
};

function getGoalDirective(goal: OnboardingGoalKey, language: Locale): {
  promptBlock: string;
  skills: Array<{ nome: string; descricao: string }>;
  integracoesConfig: Record<string, { ler?: boolean; enviar?: boolean }>;
} {
  if (language === "en") {
    if (goal === "attend") {
      return {
        promptBlock:
          "PRIMARY FOCUS (24/7 FAST RESPONSE): Reply in seconds with short, natural WhatsApp messages, resolve initial questions immediately using the knowledge base/FAQs, and keep the lead engaged at any hour.",
        skills: [
          { nome: "Fast 24/7 First Response", descricao: "Answer incoming WhatsApp leads immediately with short, clear messages." },
          { nome: "Instant FAQ & Catalog Answer", descricao: "Deliver clear answers about services, pricing, and policies." },
        ],
        integracoesConfig: { google_calendar: { ler: false, enviar: false } },
      };
    }
    if (goal === "schedule") {
      return {
        promptBlock:
          "PRIMARY FOCUS (QUALIFY & BOOK MEETINGS): Discover the lead's needs in 2 to 4 concise questions, check available slots, and guide qualified leads to book a meeting or appointment directly.",
        skills: [
          { nome: "Qualify & Score Lead", descricao: "Identify need, urgency, and profile before offering a time slot." },
          { nome: "Book Calendar Meeting", descricao: "Check availability and schedule appointments in Google Calendar." },
        ],
        integracoesConfig: { google_calendar: { ler: true, enviar: true } },
      };
    }
    return {
      promptBlock:
        "PRIMARY FOCUS (QUALIFY & SCORE BEFORE SALES REP): Ask objective qualification questions (need, urgency, volume/budget), score lead temperature (hot/warm/cold), and hand off hot opportunities cleanly to a human closer.",
      skills: [
        { nome: "Qualify & Score Lead", descricao: "Evaluate profile, urgency, and fit before routing to the sales team." },
        { nome: "Human Sales Handoff", descricao: "Summarize intent and transfer hot leads seamlessly to a closer." },
      ],
      integracoesConfig: { google_calendar: { ler: false, enviar: false } },
    };
  }

  if (language === "es") {
    if (goal === "attend") {
      return {
        promptBlock:
          "ENFOQUE PRINCIPAL (RESPUESTA RÁPIDA 24/7): Responde en segundos con mensajes cortos y naturales por WhatsApp, resuelve dudas iniciales con las FAQs y mantén la conversación fluida a cualquier hora.",
        skills: [
          { nome: "Atención Rápida 24/7", descricao: "Responde al instante nuevos mensajes en WhatsApp de forma natural." },
          { nome: "Catálogo y FAQs", descricao: "Aclara dudas de servicios, precios y condiciones rápidamente." },
        ],
        integracoesConfig: { google_calendar: { ler: false, enviar: false } },
      };
    }
    if (goal === "schedule") {
      return {
        promptBlock:
          "ENFOQUE PRINCIPAL (CALIFICAR Y AGENDAR): Haz de 2 a 4 preguntas objetivas para entender al lead, consulta horarios libres y guía al cliente para confirmar día y hora de reunión.",
        skills: [
          { nome: "Calificación de Lead", descricao: "Identifica necesidad y urgencia antes de ofrecer un horario." },
          { nome: "Agendar en Google Calendar", descricao: "Consulta disponibilidad y agenda reuniones automáticamente." },
        ],
        integracoesConfig: { google_calendar: { ler: true, enviar: true } },
      };
    }
    return {
      promptBlock:
        "ENFOQUE PRINCIPAL (CALIFICAR Y PUNTUAR LEADS): Haz preguntas clave de calificación (necesidad, urgencia, presupuesto), puntúa la temperatura del lead y transfiere oportunidades calientes al vendedor con resumen.",
      skills: [
        { nome: "Calificar y Puntuar Lead", descricao: "Evalúa perfil, urgencia y presupuesto antes de pasar al vendedor." },
        { nome: "Pase a Vendedor Humano", descricao: "Genera resumen de intención y transfiere leads calientes." },
      ],
      integracoesConfig: { google_calendar: { ler: false, enviar: false } },
    };
  }

  // pt-BR (default)
  if (goal === "attend") {
    return {
      promptBlock:
        "FOCO PRINCIPAL (RESPOSTA RÁPIDA 24/7 NO WHATSAPP): Responda em poucos segundos com mensagens naturais, curtas e objetivas em formato de WhatsApp. Resolva dúvidas iniciais imediatamente usando a base de conhecimento/FAQs e nunca deixe o cliente esperando.",
      skills: [
        {
          nome: "Atendimento Imediato 24/7",
          descricao: "Responde novos leads no WhatsApp em segundos com linguagem natural e direta.",
        },
        {
          nome: "Resolver Dúvidas e Catálogo",
          descricao: "Apresenta diferenciais, planos/produtos e responde perguntas frequentes na hora.",
        },
      ],
      integracoesConfig: { google_calendar: { ler: false, enviar: false } },
    };
  }
  if (goal === "schedule") {
    return {
      promptBlock:
        "FOCO PRINCIPAL (QUALIFICAR E PREPARAR AGENDAMENTOS): Faça de 2 a 4 perguntas objetivas para entender a necessidade do lead, consulte horários disponíveis e conduza a conversa naturalmente para confirmar dia e horário da reunião ou atendimento.",
      skills: [
        {
          nome: "Qualificação para Agenda",
          descricao: "Identifica especialidade/necessidade e urgência antes de sugerir horário.",
        },
        {
          nome: "Agendar no Google Calendar",
          descricao: "Consulta horários livres e confirma reuniões ou horários direto na agenda.",
        },
      ],
      integracoesConfig: { google_calendar: { ler: true, enviar: true } },
    };
  }
  return {
    promptBlock:
      "FOCO PRINCIPAL (QUALIFICAR E PONTUAR ANTES DO VENDEDOR): Conduza perguntas estratégicas de qualificação (necessidade, prazo, volume/orçamento), classifique a temperatura do lead (Quente, Morno ou Frio) e entregue oportunidades prontas com resumo completo para o vendedor.",
    skills: [
      {
        nome: "Qualificar e Pontuar Lead",
        descricao: "Identifica dor, prazo e orçamento e define temperatura Quente/Morno/Frio.",
      },
      {
        nome: "Passagem para Vendedor",
        descricao: "Transfere leads quentes com resumo completo de intenção para fechamento.",
      },
    ],
    integracoesConfig: { google_calendar: { ler: false, enviar: false } },
  };
}

export function buildSegmentGoalAgentTemplate(params: {
  segment: OnboardingSegmentKey;
  goal: OnboardingGoalKey;
  language: Locale;
  organizationName?: string;
  annualRevenue?: string;
  businessAddress?: string;
  googleMapsUrl?: string;
}): OnboardingSegmentGoalTemplate {
  const profile = SEGMENT_PROFILES[params.segment] || SEGMENT_PROFILES.saas;
  const goalCfg = getGoalDirective(params.goal, params.language);
  const company = (params.organizationName || "nossa empresa").trim();

  const segLabel =
    params.language === "en"
      ? profile.labelEn
      : params.language === "es"
        ? profile.labelEs
        : profile.labelPt;
  const segContext =
    params.language === "en"
      ? profile.contextEn
      : params.language === "es"
        ? profile.contextEs
        : profile.contextPt;

  const locationLine =
    params.businessAddress || params.googleMapsUrl
      ? params.language === "en"
        ? `Location: ${[params.businessAddress, params.googleMapsUrl].filter(Boolean).join(" | ")}`
        : params.language === "es"
          ? `Ubicación: ${[params.businessAddress, params.googleMapsUrl].filter(Boolean).join(" | ")}`
          : `Endereço / Localização: ${[params.businessAddress, params.googleMapsUrl].filter(Boolean).join(" | ")}`
      : "";

  const headerLine =
    params.language === "en"
      ? `You are the commercial AI assistant for ${company} (${segLabel}).`
      : params.language === "es"
        ? `Eres el asistente comercial con IA de ${company} (${segLabel}).`
        : `Você é o assistente comercial inteligente da ${company} no segmento de ${segLabel}.`;

  const prompt = [headerLine, segContext, goalCfg.promptBlock, locationLine]
    .filter(Boolean)
    .join("\n\n");

  const faqsList =
    params.language === "en"
      ? profile.faqsEn
      : params.language === "es"
        ? profile.faqsEs
        : profile.faqsPt;

  const questions =
    params.language === "en"
      ? profile.questionsEn
      : params.language === "es"
        ? profile.questionsEs
        : profile.questionsPt;

  const stageNames =
    params.language === "en"
      ? profile.stagesEn
      : params.language === "es"
        ? profile.stagesEs
        : profile.stagesPt;

  const stagePalette = ["#3B82F6", "#8B5CF6", "#F59E0B", "#06B6D4", "#10B981"];

  return {
    tone: profile.tone,
    prompt,
    faqs: faqsList.join("\n"),
    skills: goalCfg.skills,
    integracoesConfig: goalCfg.integracoesConfig,
    qualificationQuestions: questions.slice(0, 4),
    funnelStages: stageNames.map((name, idx) => ({
      name,
      color: stagePalette[idx] || "#2563EB",
    })),
  };
}
