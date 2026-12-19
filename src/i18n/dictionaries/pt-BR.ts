import type { Dictionary } from "./en";

export const ptBR: Dictionary = {
  meta: {
    title: "FLOWIK CRM — Qualificação de Leads com IA e Automação Comercial",
    description:
      "Pare de perseguir leads. Comece a fechar de forma mais inteligente. O FLOWIK CRM captura, organiza, qualifica e converte leads com automação inteligente e IA.",
  },
  nav: {
    product: "Produto",
    features: "Funcionalidades",
    aiQualification: "Qualificação IA",
    pricing: "Planos",
    resources: "Recursos",
    login: "Entrar",
    getStarted: "Começar",
    dashboard: "Acessar CRM",
    language: "Idioma",
  },
  hero: {
    badge: "INFRAESTRUTURA INTELIGENTE DE RECEITA FLOWIK",
    headlineLine1: "Pare de perseguir leads.",
    headlineLine2: "Feche negócios com inteligência.",
    subheadline:
      "Um CRM omnichannel com IA que transforma conversas em oportunidades e oportunidades em clientes — compartilhando a mesma inteligência, o mesmo histórico e o mesmo funil em todos os canais.",
    primaryCta: "Começar Agora",
    secondaryCta: "Explorar a Plataforma",
    billingNote: "Planos mensais recorrentes • Provisionamento imediato após o pagamento",
    previewLabel: "Prévia interativa do CRM",
    previewDisclaimer: "Prévia simulada do ambiente",
  },
  problemSolution: {
    eyebrow: "O GARGALO DA OPERAÇÃO COMERCIAL",
    title: "Equipes de vendas não perdem negócios por falta de esforço. Perdem por atrito manual.",
    subtitle:
      "Cada resposta atrasada e cada funil desorganizado desperdiçam receita de alta intenção. O FLOWIK CRM substitui a triagem manual por execução estruturada com IA.",
    problemsTitle: "Sem o FLOWIK CRM",
    solutionsTitle: "Com o FLOWIK CRM",
    items: [
      {
        problem: "Leads perdidos entre caixas de entrada e formulários desconectados",
        solution: "Captura unificada direcionada diretamente para pipelines estruturados",
      },
      {
        problem: "Respostas lentas que esfriam a intenção de compra",
        solution: "Qualificação instantânea com IA e alertas prioritários em segundos",
      },
      {
        problem: "Pipelines desorganizados com etapas pouco claras",
        solution: "Visibilidade etapa por etapa com progressão automatizada de negócios",
      },
      {
        problem: "Qualificação manual consumindo horas do time comercial",
        solution: "Pontuação automática de intenção, classificação e resumos práticos",
      },
      {
        problem: "Follow-ups esquecidos em oportunidades de alto valor",
        solution: "Gatilhos automáticos de follow-up e histórico de atividades",
      },
      {
        problem: "Falta de visibilidade da liderança sobre a saúde do funil",
        solution: "Análises de conversão em tempo real e telemetria de uso de IA",
      },
    ],
  },
  aiQualification: {
    eyebrow: "QUALIFICAÇÃO DE LEADS COM IA",
    title: "Cada lead analisado, pontuado e direcionado antes mesmo da equipe abrir uma aba.",
    subtitle:
      "Selecione um cenário de exemplo abaixo para ver como o FLOWIK CRM avalia a intenção, atribui pontuação e recomenda a próxima ação comercial.",
    simulationBadge: "Demonstração Interativa • Dados Simulados",
    simulationNotice:
      "Esta simulação interativa utiliza cenários fictícios para demonstrar o fluxo de qualificação do FLOWIK CRM.",
    runAnalysis: "Simular Qualificação IA",
    analyzing: "Analisando sinais do lead...",
    scoreLabel: "Pontuação de Qualificação",
    intentLabel: "Intenção Detectada",
    classificationLabel: "Classificação",
    summaryLabel: "Resumo da Qualificação IA",
    actionLabel: "Ação Comercial Sugerida",
    scenarios: [
      {
        id: "enterprise-saas",
        label: "Demo Enterprise Recebida",
        leadName: "Elena Vance",
        company: "Northstar Logistics",
        source: "Formulário do Site",
        message:
          "Temos 45 vendedores nos EUA e América Latina e precisamos de pontuação automática integrada aos nossos formulários neste trimestre.",
        score: 92,
        intent: "Alta Intenção Comercial — Implantação multiusuário",
        classification: "SQL • Prioridade Nível 1",
        summary:
          "Perfil decisor com tamanho de equipe definido (45 vendedores), escopo geográfico claro (EUA/LATAM) e prazo trimestral imediato.",
        suggestedAction: "Atribuir a Executivo Sênior e agendar reunião de arquitetura em até 2 horas.",
      },
      {
        id: "growth-agency",
        label: "Consulta de Time em Expansão",
        leadName: "Mateo Silva",
        company: "Andes Digital",
        source: "Indicação de Parceiro",
        message:
          "Queremos substituir planilhas para nossa equipe outbound de 8 pessoas. Temos interesse em automação e suporte em português e espanhol.",
        score: 78,
        intent: "Avaliação Ativa — Modernização de Fluxo",
        classification: "MQL → SQL • Nível 2",
        summary:
          "Dor operacional clara (substituição de planilhas) e requisito multilíngue alinhado aos recursos do FLOWIK CRM.",
        suggestedAction: "Enviar demonstração bilíngue da plataforma e propor plano Professional.",
      },
      {
        id: "early-research",
        label: "Pesquisa Inicial",
        leadName: "Lucas Ferreira",
        company: "Studio Sol",
        source: "Download de Material",
        message:
          "Apenas pesquisando como funcionam CRMs com IA para um projeto futuro no próximo ano. Ainda sem orçamento aprovado.",
        score: 34,
        intent: "Informativo — Horizonte de longo prazo",
        classification: "Nutrição • Nível 3",
        summary:
          "Contato educacional inicial sem prazo imediato ou orçamento alocado. Baixa probabilidade de conversão no curto prazo.",
        suggestedAction: "Inserir em cadência automática de nutrição; priorizar vendedores para leads quentes.",
      },
    ],
  },
  automation: {
    eyebrow: "AUTOMAÇÃO INTELIGENTE",
    title: "Do contato inicial ao negócio qualificado em um fluxo contínuo.",
    subtitle:
      "Veja como o FLOWIK CRM orquestra captura, qualificação com IA, classificação, entrada no pipeline e follow-up comercial.",
    replay: "Repetir Fluxo",
    nodes: [
      {
        id: "capture",
        title: "Novo Lead",
        subtitle: "Captura web, API e formulários",
        status: "Capturado",
      },
      {
        id: "qualify",
        title: "Qualificação IA",
        subtitle: "Pontuação de intenção e sinais",
        status: "Pontuado",
      },
      {
        id: "classify",
        title: "Classificação",
        subtitle: "Regras de nível e roteamento",
        status: "Classificado",
      },
      {
        id: "pipeline",
        title: "Pipeline CRM",
        subtitle: "Atribuição de negócio e dono",
        status: "No Funil",
      },
      {
        id: "followup",
        title: "Follow-up Comercial",
        subtitle: "Ação sugerida e tarefa",
        status: "Acionado",
      },
    ],
  },
  showcase: {
    eyebrow: "AMBIENTE DO CRM",
    title: "Construído para velocidade, clareza e escala multi-tenant.",
    subtitle:
      "Explore a interface principal que sua equipe desbloqueia imediatamente após a confirmação da assinatura.",
    tabs: {
      overview: "Visão de Leads",
      pipeline: "Funil de Vendas",
      insights: "Insights de IA",
    },
    previewTag: "Prévia de Componentes • Dados de Exemplo",
  },
  features: {
    eyebrow: "CAPACIDADES DA PLATAFORMA",
    title: "Tudo o que é necessário para operar uma máquina de receita disciplinada.",
    subtitle:
      "Desenvolvido com isolamento multi-tenant, controle de acesso por função e execução assistida por IA.",
    cards: [
      {
        title: "Pontuação e Resumos com IA",
        description:
          "Pontue leads automaticamente, identifique intenção de compra e gere resumos objetivos para vendedores.",
      },
      {
        title: "Pipelines Visuais de Negócios",
        description:
          "Acompanhe cada oportunidade por etapas personalizáveis com soma de valores e clareza operacional.",
      },
      {
        title: "Sequências de Follow-up Automatizadas",
        description:
          "Dispare atividades e lembretes comerciais para que nenhum lead valioso esfrie.",
      },
      {
        title: "Segurança Multi-Tenant e RLS",
        description:
          "Isolamento rigoroso por organização aplicado diretamente no PostgreSQL com Row Level Security.",
      },
      {
        title: "Acesso por Funções da Equipe",
        description:
          "Adicione colaboradores com permissões granulares de Proprietário, Administrador e Membro.",
      },
      {
        title: "Ambiente Internacional Multilíngue",
        description:
          "Opere com fluidez entre EUA e América Latina com suporte completo em inglês, espanhol e português.",
      },
    ],
  },
  pricing: {
    eyebrow: "PLANOS DE ASSINATURA",
    title: "Planos mensais previsíveis para equipes comerciais em crescimento.",
    subtitle:
      "Comece com 3 dias grátis. Escolha cobrança Mensal, Anual com 16% off ou 24 meses com 20% off.",
    billingCycle: "/ mês",
    recommendedBadge: "Recomendado",
    pricePendingLabel: "Configuração Pendente",
    pricePendingSub: "Configure o Price ID da Stripe no catálogo",
    ctaSelect: "Começar",
    ctaUnavailable: "Configurar Price ID",
    limitsTitle: "Limites do Plano",
    usersLabel: "Usuários",
    leadsLabel: "Leads / mês",
    aiCreditsLabel: "Créditos IA / mês",
    automationsLabel: "Automações",
    supportLabel: "Suporte",
    included: "Incluído",
    notIncluded: "Somente básico",
    supportLevels: {
      standard: "E-mail padrão",
      priority: "Fila prioritária",
      dedicated: "Onboarding dedicado",
    },
    plans: {
      starter: {
        name: "START",
        description: "Seu primeiro assistente de vendas com IA. Responde seus leads enquanto você dorme.",
        features: [
          "A IA responde cada novo lead no WhatsApp, de dia e de noite",
          "Entende texto, áudios, imagens e PDFs",
          "Nota do lead (quente, morno, frio) e resumo da intenção",
          "Uma caixa de entrada compartilhada para a equipe",
          "Funil de vendas com etapas de arrastar e soltar",
          "Passagem para um humano em um clique, com todo o histórico",
          "Ensine seu negócio à IA com FAQs e documentos",
          "Login com Google e ambiente isolado",
          "Suporte padrão (resposta em até 1 dia útil)",
        ],
      },
      professional: {
        name: "PROFESSIONAL",
        description: "Tudo do Start, mais automação que avança os leads sem você.",
        features: [
          "Tudo do plano Start",
          "Fluxos de qualificação automáticos: a IA pergunta, pontua e encaminha",
          "Vários funis e etapas personalizadas",
          "Regras de horário: IA fora do expediente, sua equipe durante o dia",
          "Assistente de IA do CRM: pergunte \"quem precisa de atenção hoje?\" e receba sugestões para melhorar o funil",
          "Funções e permissões para até 15 pessoas",
          "Relatório semanal de desempenho (leads, tempo de resposta, conversão)",
          "Suporte prioritário (primeira resposta em até 4 horas úteis)",
        ],
      },
      business: {
        name: "BUSINESS",
        description: "Tudo do Professional, para equipes grandes e várias regiões.",
        features: [
          "Tudo do plano Professional",
          "Capacidade de 6.000 leads, 50 usuários e 15.000 créditos de IA por mês",
          "IA multilíngue para operações em várias regiões",
          "Trilha de auditoria: quem fez o quê e quando",
          "Governança avançada de equipe e relatórios personalizados (exportação CSV/JSON)",
          "Onboarding dedicado com um especialista",
          "SLA prioritário (problemas críticos: primeira resposta em 1 hora útil)",
          "Apoio com questionários de segurança e contrato de tratamento de dados (DPA)",
        ],
      },
    },
  },
  faq: {
    eyebrow: "PERGUNTAS FREQUENTES",
    title: "Respostas claras antes de assinar.",
    items: [
      {
        question: "O que é o FLOWIK CRM?",
        answer:
          "O FLOWIK CRM é uma plataforma de gestão de relacionamento com clientes impulsionada por IA da FLOWIK, projetada para capturar, organizar, qualificar e converter leads com automação inteligente.",
      },
      {
        question: "Como funciona a qualificação de leads com IA?",
        answer:
          "Quando um novo lead entra no seu ambiente, o FLOWIK CRM analisa o contexto disponível para atribuir uma pontuação, classificar a intenção, resumir detalhes e sugerir a próxima ação comercial.",
      },
      {
        question: "Como funciona a cobrança?",
        answer:
          "O FLOWIK CRM oferece 3 dias grátis no checkout seguro via Stripe, com cobrança recorrente Anual, Mensal ou de 24 meses em BRL, USD ou EUR após o período de teste.",
      },
      {
        question: "Posso cancelar minha assinatura?",
        answer:
          "Sim. Proprietários e administradores podem cancelar ou gerenciar a assinatura a qualquer momento pelo Portal do Cliente Stripe integrado na página de Cobrança.",
      },
      {
        question: "Os dados da minha empresa estão seguros?",
        answer:
          "Sim. O FLOWIK CRM aplica isolamento estrito por organização usando PostgreSQL Row Level Security (RLS), validação de assinatura no servidor e autenticação Google OAuth via Supabase Auth.",
      },
      {
        question: "Vários colaboradores podem acessar o CRM?",
        answer:
          "Sim. Você pode adicionar membros à sua organização respeitando o limite do seu plano, com perfis de Proprietário, Administrador e Membro.",
      },
      {
        question: "Quais idiomas são suportados?",
        answer:
          "O FLOWIK CRM suporta nativamente inglês, espanhol e português (Brasil) no site comercial, onboarding, painel do CRM, telas de cobrança e notificações transacionais.",
      },
      {
        question: "Como altero minha assinatura?",
        answer:
          "Você pode alterar seu plano, atualizar formas de pagamento e baixar faturas diretamente na página de Cobrança através do Portal do Cliente Stripe.",
      },
    ],
  },
  finalCta: {
    title: "Pronto para transformar cada lead em uma oportunidade estruturada?",
    subtitle:
      "Escolha um plano, autentique-se com sua conta Google e ative sua organização no FLOWIK CRM em minutos.",
    primaryCta: "Escolher Plano",
    secondaryCta: "Entrar",
  },
  footer: {
    tagline: "Qualificação de leads com IA e automação de receita pela FLOWIK.",
    productTitle: "Produto",
    companyTitle: "Empresa",
    legalTitle: "Legal",
    privacy: "Política de Privacidade",
    terms: "Termos de Serviço",
    contact: "Contato",
    companyName: "FLOWIK",
    rights: "Todos os direitos reservados.",
  },
  auth: {
    loginTitle: "Entrar no FLOWIK CRM",
    loginSubtitle: "Acesse o ambiente da sua organização com sua conta Google.",
    registerTitle: "Crie sua conta no FLOWIK CRM",
    registerSubtitle: "Autentique-se com o Google para continuar ao checkout da assinatura.",
    continueWithGoogle: "Continuar com Google",
    selectedPlanBanner: "Plano selecionado:",
    noPlanSelected: "Nenhum plano selecionado ainda. Você poderá escolher após entrar.",
    oauthErrorTitle: "Não foi possível concluir a autenticação",
    oauthErrorBody: "O login com Google foi interrompido ou cancelado. Tente novamente.",
    sessionExpired: "Sua sessão expirou. Faça login novamente.",
    switchToRegister: "Novo no FLOWIK CRM? Criar conta",
    switchToLogin: "Já possui uma conta? Entrar",
    securityNote: "Protegido por Supabase Auth e Google OAuth 2.0",
  },
  onboarding: {
    title: "Configure sua organização no FLOWIK CRM",
    subtitle: "Sua assinatura está ativa. Conclua estas etapas para inicializar seu ambiente.",
    stepLabel: "Etapa",
    ofLabel: "de",
    steps: {
      orgName: {
        title: "Identidade da Organização",
        description: "Informe o nome da empresa ou equipe comercial.",
        fieldLabel: "Nome da Organização",
        placeholder: "ex. Acme Comercial Ltda",
      },
      segment: {
        title: "Segmento de Atuação",
        description: "Selecione a indústria ou modelo comercial principal da equipe.",
        options: [
          "SaaS B2B e Tecnologia",
          "Agência e Serviços Profissionais",
          "Imobiliário e Construção",
          "Serviços Financeiros e Seguros",
          "Saúde e Clínicas",
          "E-commerce e Varejo",
          "Educação e EdTech",
          "Outro",
        ],
      },
      teamSize: {
        title: "Tamanho da Equipe de Vendas",
        description: "Ajude-nos a configurar padrões iniciais de funil e permissões.",
        options: ["1–5 membros", "6–15 membros", "16–50 membros", "51+ membros"],
      },
      crmSetup: {
        title: "Configuração Inicial do CRM",
        description: "Vamos provisionar seu funil de vendas padrão e fluxo de qualificação.",
        pipelineLabel: "Nome do Pipeline Padrão",
        pipelinePlaceholder: "Pipeline Comercial Principal",
      },
    },
    back: "Voltar",
    continue: "Salvar e Continuar",
    finish: "Acessar Ambiente CRM",
    saving: "Provisionando ambiente...",
  },
  app: {
    sidebar: {
      dashboard: "Painel",
      leads: "Leads",
      pipeline: "Pipeline",
      activities: "Atividades",
      billing: "Cobrança",
      settings: "Configurações",
      signOut: "Sair",
    },
    accessGate: {
      checkoutRequiredTitle: "Conclua sua assinatura para liberar o FLOWIK CRM",
      checkoutRequiredBody:
        "Sua conta está autenticada, mas uma assinatura mensal ativa é obrigatória para acessar o CRM.",
      billingRecoveryTitle: "Sua assinatura precisa de atenção",
      billingRecoveryBody:
        "O acesso aos recursos do CRM está pausado devido ao status de cobrança. Atualize seu pagamento ou reative o plano.",
      proceedToCheckout: "Ir para o Stripe Checkout",
      openBillingPortal: "Abrir Portal de Cobrança",
      choosePlan: "Selecionar um Plano",
    },
    dashboard: {
      title: "Visão Geral de Receita",
      subtitle: "Panorama em tempo real de leads, pipeline e uso de qualificação IA da sua organização.",
      totalLeads: "Total de Leads",
      qualifiedLeads: "Leads Qualificados",
      pipelineValue: "Valor no Pipeline",
      aiCreditsUsed: "Créditos IA Usados",
      recentLeads: "Leads Recentes",
      recentActivities: "Atividades Recentes",
      addLead: "Adicionar Lead",
      noLeads: "Nenhum lead cadastrado ainda. Adicione seu primeiro lead para começar.",
      noActivities: "Nenhuma atividade registrada ainda.",
    },
    leads: {
      title: "Leads",
      subtitle: "Capture, qualifique e gerencie oportunidades comerciais recebidas.",
      addLead: "Novo Lead",
      searchPlaceholder: "Buscar leads por nome ou e-mail...",
      columns: {
        name: "Lead",
        source: "Origem",
        status: "Status",
        score: "Pontuação IA",
        created: "Criado em",
      },
      form: {
        name: "Nome Completo",
        email: "E-mail",
        phone: "Telefone",
        source: "Origem do Lead",
        create: "Criar e Pontuar Lead",
        cancel: "Cancelar",
      },
    },
    pipeline: {
      title: "Funil de Vendas",
      subtitle: "Acompanhe negócios entre qualificação, proposta e fechamento.",
      addDeal: "Novo Negócio",
      stages: {
        qualification: "Qualificação",
        discovery: "Descoberta",
        proposal: "Proposta",
        negotiation: "Negociação",
        closed_won: "Fechado Ganho",
      },
    },
    activities: {
      title: "Atividades Comerciais",
      subtitle: "Histórico cronológico de conversas no WhatsApp, e-mails, qualificações IA e follow-ups.",
      logActivity: "Registrar Atividade",
      placeholder: "Descreva o follow-up ou anotação do atendimento...",
    },
    billing: {
      title: "Assinatura e Cobrança",
      subtitle: "Gerencie seu plano mensal do FLOWIK CRM, formas de pagamento e faturas.",
      currentPlan: "Plano Atual",
      status: "Status da Assinatura",
      periodEnd: "Fim do Período Atual",
      managePortal: "Gerenciar no Portal do Cliente Stripe",
      upgradePlan: "Alterar Plano",
      noSubscription: "Nenhuma assinatura ativa encontrada.",
      statuses: {
        pending: "Pagamento Pendente",
        trialing: "Teste Grátis (3 dias)",
        incomplete: "Checkout Incompleto",
        active: "Ativa",
        past_due: "Pagamento em Atraso",
        paused: "Pausada",
        canceled: "Cancelada",
        unpaid: "Não Paga",
        incomplete_expired: "Expirada",
      },
    },
    settings: {
      title: "Configurações da Organização",
      subtitle: "Gerencie dados da empresa, idioma preferido e permissões da equipe.",
      orgName: "Nome da Organização",
      segment: "Segmento de Negócio",
      language: "Idioma Preferido",
      save: "Salvar Alterações",
      saved: "Configurações atualizadas.",
    },
  },
  legal: {
    privacyTitle: "Política de Privacidade",
    termsTitle: "Termos de Serviço",
    lastUpdated: "Última atualização: Dezembro de 2026",
  },
  omnichannel: {
    eyebrow: "ATENDIMENTO OMNICHANNEL COM IA",
    title: "Todos os canais. Uma única memória de IA. Zero contexto perdido.",
    subtitle:
      "WhatsApp, Instagram Direct, Facebook Messenger, SMS, E-mail e Ligações com IA convergem em uma caixa de entrada unificada, com histórico completo e transferência fluida para humanos.",
    sharedContextLabel: "Contexto de IA Compartilhado & Histórico Unificado",
    handoffBadge: "Transferência IA → Humano",
    channels: [
      {
        id: "whatsapp",
        name: "WhatsApp",
        tag: "Comunicação Automatizada",
        incoming: "Olá! Temos 25 vendedores e queremos automatizar a qualificação de leads.",
        aiReply: "Perfeito — registrei sua equipe de 25 pessoas. Gostaria de agendar uma demo técnica hoje?",
        contextNote: "Conectado ao histórico de e-mail • Score: 91/100",
      },
      {
        id: "instagram",
        name: "Instagram Direct",
        tag: "Direct Social",
        incoming: "Vi o conteúdo sobre agentes de voz com IA. Vocês transferem para vendedores?",
        aiReply: "Sim! Nosso agente de voz qualifica a intenção, transcreve a chamada e transfere ao vivo.",
        contextNote: "Origem: Campanha Instagram • Tag: Interesse-Voz-IA",
      },
      {
        id: "messenger",
        name: "Facebook Messenger",
        tag: "Caixa Meta",
        incoming: "O sistema suporta português, espanhol e inglês para times internacionais?",
        aiReply: "Sim, o FLOWIK CRM opera nativamente em português, espanhol e inglês.",
        contextNote: "Direcionado para fila LATAM • MQL → SQL",
      },
      {
        id: "sms",
        name: "SMS",
        tag: "Infraestrutura Twilio",
        incoming: "Confirmando nossa demonstração para às 15h.",
        aiReply: "Confirmado! Enviamos o convite e o resumo de preparação.",
        contextNote: "Consentimento verificado • Registrado na linha do tempo",
      },
      {
        id: "email",
        name: "E-mail",
        tag: "Sincronização Resend",
        incoming: "Retornando sobre os planos para nossa equipe comercial multirregião.",
        aiReply: "Segue o comparativo dos planos Professional e Business para a sua operação.",
        contextNote: "Conversa unificada com histórico do WhatsApp",
      },
      {
        id: "voice",
        name: "Ligações com IA",
        tag: "Agente de Voz Vapi",
        incoming: "Chamada recebida: Dúvida sobre onboarding e webhooks da API.",
        aiReply: "Atendimento por voz natural + transcrição completa, resumo inteligente e transferência.",
        contextNote: "Duração 02:14 • Resumo salvo no perfil do lead",
      },
    ],
  },
  platformModules: {
    eyebrow: "TUDO EM UMA ÚNICA PLATAFORMA",
    title: "Tudo o que sua operação precisa. Em uma única plataforma.",
    subtitle:
      "Uma plataforma inteligente que conecta atendimento, vendas, automação e inteligência artificial.",
    modules: [
      {
        id: "omnichannel",
        title: "Omnichannel",
        tagline: "Todos os canais de comunicação em um único lugar.",
        items: [
          "WhatsApp, Instagram Direct, Facebook Messenger e SMS",
          "E-mail unificado e ligações com IA em um só painel",
          "Histórico centralizado de cada contato",
          "Transferência fluida da IA para atendentes humanos",
        ],
      },
      {
        id: "ai-agents",
        title: "AI Agents",
        tagline: "Agentes inteligentes que atendem e qualificam leads.",
        items: [
          "Qualificação automática e análise de intenção",
          "Respostas inteligentes baseadas no histórico",
          "Resumo automático e distribuição inteligente",
          "Atendimento híbrido entre IA e equipe humana",
        ],
      },
      {
        id: "lead-management",
        title: "Lead Management",
        tagline: "Organize contatos, oportunidades e vendas.",
        items: [
          "Perfil completo do lead com origem e histórico",
          "Pipeline visual de vendas por estágios",
          "Classificação, tags, segmentação e notas internas",
          "Atribuição de responsáveis e status de atendimento",
        ],
      },
      {
        id: "automation",
        title: "Automation",
        tagline: "Automatize tarefas, campanhas e processos comerciais.",
        items: [
          "Campanhas automatizadas por e-mail e SMS",
          "Sequências de follow-up e agendamento de mensagens",
          "Recuperação automática de oportunidades paradas",
          "Integração com n8n, webhooks e APIs externas",
        ],
      },
      {
        id: "ai-voice",
        title: "AI Voice",
        tagline: "Atendimento telefônico inteligente.",
        items: [
          "Agente de voz com IA para chamadas recebidas e realizadas",
          "Transcrição de chamadas e resumo inteligente",
          "Identificação de intenção durante a ligação",
          "Transferência para humanos e histórico completo",
        ],
      },
      {
        id: "analytics",
        title: "Analytics",
        tagline: "Dados, indicadores e controle de consumo.",
        items: [
          "Dashboard em tempo real e relatórios de conversão",
          "Desempenho por canal e dos agentes de IA",
          "Múltiplos usuários com controle de permissões",
          "Alertas de consumo em 70%, 85% e 100% dos limites",
        ],
      },
    ],
  },
  integrations: {
    eyebrow: "ECOSSISTEMA CONECTADO",
    title: "Conectado às principais infraestruturas de comunicação, voz e automação.",
    items: [
      { name: "Twilio", role: "SMS e Telefonia" },
      { name: "Vapi", role: "Agentes de Voz com IA" },
      { name: "Resend", role: "E-mails e Campanhas" },
      { name: "Meta", role: "Instagram e Facebook" },
      { name: "n8n", role: "Automações e Fluxos" },
      { name: "Webhooks & APIs", role: "Integrações Externas" },
      { name: "Supabase", role: "Banco de Dados & Auth" },
    ],
  },
};
