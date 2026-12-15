export const onboardingPtBR = {
  meta: {
    brand: "FLOWIK CRM",
    title: "Guia de início",
    subtitle: "Vamos colocar seu atendimento no ar em poucos minutos.",
    readOnlyBanner:
      "Modo visualização: apenas Owners ou Admins podem alterar configurações e concluir missões.",
  },
  controls: {
    soundOn: "Som ligado",
    soundOff: "Som desligado (mudo)",
    reduceMotionOn: "Animações reduzidas",
    reduceMotionOff: "Reduzir animações",
    skipAnimation: "Pular animação",
    skipStep: "Pular esta etapa",
    continue: "Continuar",
    activate: "Ativar e entrar no ar",
    saving: "Verificando no servidor...",
    backToCrm: "Ir para o CRM",
    backToSettings: "Configurações",
    retry: "Tentar novamente",
  },
  gamification: {
    xpLabel: "XP",
    levelPrefix: "Nível",
    streakLabel: "Sequência do teste",
    streakDays: "dia(s)",
    founderGoal: "Conclua para liberar modelos de funil premium e o selo Fundador.",
    founderUnlocked: "Selo Fundador desbloqueado + modelos de funil premium ativos!",
    levels: {
      explorer: "Explorador",
      connector: "Conector",
      strategist: "Estrategista",
      closer: "Fechador",
    },
    badgesTitle: "Conquistas da missão",
    badgeUnlockedToast: "Conquista desbloqueada!",
    stepCompletedToast: "Etapa verificada!",
    badges: {
      first_contact: {
        title: "Primeiro Contato",
        description: "WhatsApp conectado e verificado no servidor.",
      },
      ai_trained: {
        title: "IA Treinada",
        description: "Base de conhecimento e tom de voz indexados.",
      },
      funnel_built: {
        title: "Funil Montado",
        description: "Etapas de vendas ordenadas para atendimento.",
      },
      team_gathered: {
        title: "Equipe Reunida",
        description: "Convite ou equipe configurada no workspace.",
      },
      live_founder: {
        title: "No Ar · Fundador",
        description: "Operação comercial ativada com proteção LGPD/RGPD.",
      },
    },
  },
  timeline: {
    heading: "Sua jornada",
    progressLabel: "etapas concluídas",
    bonusTag: "Bônus do plano",
    statuses: {
      locked: "Bloqueada",
      current: "Em andamento",
      completed: "Concluída",
      skipped: "Pulada",
    },
  },
  flo: {
    name: "Flo",
    role: "Assistente de ativação",
    toggleTip: "Dica do Flo",
    tips: {
      welcome:
        "Escolha seu objetivo principal e segmento. Eu ajusto os modelos de qualificação e funil para você em segundos.",
      whatsapp:
        "Escaneie o QR code e deixe o resto com a gente. Use um número dedicado e só responda leads que iniciarem contato.",
      knowledge:
        "Quanto mais claros seus PDFs e FAQs, mais certeira fica a primeira resposta da sua IA no WhatsApp.",
      qualification:
        "De 3 a 5 perguntas diretas bastam para separar curiosos de compradores prontos no funil.",
      funnel:
        "Organize as etapas na ordem exata do seu processo comercial. Você pode arrastar ou usar os botões.",
      team: "Convide quem vai assumir as oportunidades quentes quando a IA fizer a passagem com 1 clique.",
      sandbox:
        "Sua IA já está pronta. Vamos testar? Envie mensagens como se fosse um cliente real para ver a nota ao vivo.",
      launch:
        "Revise o aviso de transparência como IA e o horário comercial. Um clique e sua equipe vende 24/7.",
      bonus_flows:
        "Como você está no plano elegível, seus fluxos automáticos podem pontuar e mover leads sozinhos.",
      bonus_hours:
        "Defina em quais horários a IA atua sozinha e quando direciona direto para sua equipe.",
    },
  },
  steps: {
    welcome: {
      navTitle: "Boas-vindas",
      title: "Boas-vindas à FLOWIK",
      subtitle: "Vamos colocar seu atendimento no ar em poucos minutos.",
      goalLabel: "Qual é seu foco principal agora?",
      goals: {
        attend: "Responder rápido 24/7 no WhatsApp",
        qualify: "Qualificar e pontuar leads antes do vendedor",
        schedule: "Qualificar e preparar agendamentos",
      },
      segmentLabel: "Segmento do negócio",
      segments: {
        saas: "SaaS & Tecnologia B2B",
        ecommerce: "E-commerce & Varejo",
        clinic: "Clínicas & Saúde",
        real_estate: "Imobiliária & Construtora",
        agency: "Agência & Consultoria",
        education: "Educação & Infoprodutos",
      },
      timezoneLabel: "Fuso horário da operação",
      languageLabel: "Idioma preferido",
      primaryAction: "Salvar perfil e avançar",
    },
    whatsapp: {
      navTitle: "Conectar WhatsApp",
      title: "Conecte seu WhatsApp",
      subtitle: "Escaneie o QR code e deixe o resto com a gente.",
      statusLabels: {
        STOPPED: "Aguardando inicialização",
        STARTING: "Iniciando sessão segura...",
        SCAN_QR_CODE: "Pronto para escanear",
        WORKING: "Conectado e verificado no servidor",
        FAILED: "Falha na sessão — tente gerar novo QR",
      },
      riskTitle: "Transparência sobre a conexão via QR (WAHA)",
      riskBody:
        "Esta conexão usa o protocolo WhatsApp Web (não oficial). Para evitar bloqueios do WhatsApp, utilize um número dedicado à operação e atenda apenas conversas iniciadas pelo próprio cliente.",
      riskCheckbox:
        "Estou ciente de que é uma conexão via QR code, utilizarei número dedicado e apenas para conversas iniciadas pelo cliente.",
      officialApiLink: "Prefiro a API oficial",
      officialApiNotice:
        "A integração com Meta Cloud API oficial está disponível sob solicitação de configuração comercial no suporte.",
      generateQrButton: "Gerar QR code seguro",
      verifyButton: "Verificar conexão no servidor",
      troubleshootTitle: "Não conectou? Veja 3 checagens rápidas",
      troubleshootItems: [
        "No WhatsApp do celular, abra Aparelhos Conectados > Conectar aparelho.",
        "Garanta que o aparelho tenha conexão estável na primeira sincronização.",
        "Se preferir conectar depois, você pode pular esta etapa e ativar em Configurações.",
      ],
      notConnectedError:
        "O servidor ainda não confirmou status WORKING na sua sessão WhatsApp. Escaneie o QR ou pule esta etapa por enquanto.",
    },
    knowledge: {
      navTitle: "Ensinar a IA",
      title: "Ensine a IA sobre seu negócio",
      subtitle: "Envie PDFs e FAQs para o Orbe de Conhecimento absorver seu contexto.",
      orbLabel: "Orbe de Conhecimento",
      orbEmpty: "Aguardando documentos ou FAQs",
      orbReady: "Conhecimento indexado",
      descriptionLabel: "O que sua empresa vende e qual seu diferencial?",
      descriptionPlaceholder:
        "Ex.: Vendemos CRM com IA para equipes B2B fecharem mais leads pelo WhatsApp com resposta imediata.",
      toneLabel: "Tom de voz da IA",
      tones: {
        consultative: "Consultivo e direto",
        friendly: "Acolhedor e próximo",
        executive: "Executivo e objetivo",
      },
      faqLabel: "Perguntas frequentes rápidas (opcional, uma por linha)",
      faqPlaceholder:
        "Qual o prazo de implantação? — Ativação em menos de 10 minutos.\nTem teste grátis? — Sim, 3 dias grátis com até 50 leads.",
      uploadLabel: "Enviar documento PDF (máx. 5 MB, validado no servidor)",
      uploadButton: "Enviar PDF para o Orbe",
      uploadSuccess: "PDF validado e absorvido pelo Orbe!",
      docsCountLabel: "fontes indexadas",
      primaryAction: "Salvar base e treinar IA",
    },
    qualification: {
      navTitle: "Qualificação",
      title: "Defina como a IA qualifica seus leads",
      subtitle: "Escolha de 3 a 5 perguntas e veja ao vivo o cálculo de nota e resumo.",
      questionsHint: "Selecionadas",
      addCustomPlaceholder: "Adicionar pergunta personalizada (ex.: Qual seu orçamento mensal?)",
      addCustomButton: "Adicionar",
      previewTitle: "Prévia ao vivo do cartão de qualificação",
      scores: {
        hot: "Quente · 92 pts",
        warm: "Morno · 64 pts",
        cold: "Frio · 28 pts",
      },
      previewSummary:
        "Resumo de intenção: Lead interessado em implantação imediata com equipe ativa e orçamento compatível.",
      primaryAction: "Confirmar perguntas de qualificação",
    },
    funnel: {
      navTitle: "Montar funil",
      title: "Monte seu funil de vendas",
      subtitle: "Arraste ou use os botões para ordenar as etapas por onde cada lead avança.",
      funnelNameLabel: "Nome do funil principal",
      moveUp: "Subir",
      moveDown: "Descer",
      removeStage: "Remover",
      addStagePlaceholder: "Nova etapa personalizada (Professional+)",
      addStageButton: "Adicionar etapa",
      multiFunnelLockedTitle: "Múltiplos funis e etapas personalizadas",
      multiFunnelLockedBody:
        "No plano Start você opera com 1 funil enxuto e eficaz. No plano Professional ou Business você cria vários funis e etapas ilimitadas.",
      upgradeDiscreteLink: "Conhecer planos superiores",
      primaryAction: "Salvar funil no servidor",
    },
    team: {
      navTitle: "Equipe",
      title: "Convide sua equipe comercial",
      subtitle: "Veja suas vagas disponíveis e convide quem assume os leads qualificados.",
      seatsLabel: "Vagas ocupadas no plano",
      emailPlaceholder: "colega@empresa.com",
      roleLabel: "Perfil de acesso",
      roles: {
        member: "Membro",
        agent: "Agente",
        manager: "Gestor",
        admin: "Administrador",
      },
      inviteButton: "Adicionar convite",
      rbacStartNotice:
        "No plano Start os convites entram como Membro. Funções granulares (Admin, Gestor, Agente, Visualizador) ficam no Professional+.",
      primaryAction: "Salvar equipe e avançar",
    },
    sandbox: {
      navTitle: "Testar IA",
      title: "Sua IA já está pronta. Vamos testar?",
      subtitle: "Converse no simulador sandbox para ver a IA responder e pontuar o lead ao vivo.",
      budgetLabel: "Mensagens sandbox restantes",
      inputPlaceholder: "Simule um cliente (ex.: Olá, quero orçamento para 10 vendedores esta semana)",
      sendButton: "Enviar teste",
      liveScoreTitle: "Qualificação ao vivo",
      minInteractionsHint:
        "Envie ao menos 1 mensagem para concluir a etapa ou avance após validar a resposta.",
      primaryAction: "Aprovar IA e ir para ativação",
    },
    launch: {
      navTitle: "Entrar no ar",
      title: "Tudo pronto para entrar no ar",
      subtitle: "Confirme os cuidados finais de privacidade e operação antes de ligar a chave.",
      checkAiDisclosure:
        "Ativar identificação automática como IA na primeira mensagem (LGPD, RGPD e CCPA)",
      checkHumanHandoff:
        "Habilitar passagem para atendimento humano em 1 clique com histórico completo",
      checkBusinessHours:
        "Confirmar regras de atendimento 24/7 e horário de operação do workspace",
      celebrationTitle: "Parabéns! Seu Flowik CRM está No Ar!",
      celebrationSubtitle:
        "Você desbloqueou o Selo Fundador e os modelos de funil premium do seu segmento.",
      primaryAction: "Ativar e entrar no ar",
    },
    bonus_flows: {
      navTitle: "Bônus · Fluxos",
      title: "Bônus Professional: Fluxos automáticos",
      subtitle: "Ative o roteamento automático quando a pontuação do lead atingir Quente.",
      toggleLabel: "Mover automaticamente leads Quentes para etapa de Oportunidade",
      primaryAction: "Ativar fluxo automático",
    },
    bonus_hours: {
      navTitle: "Bônus · Horários",
      title: "Bônus Professional: Regras de horário",
      subtitle: "Configure o comportamento fora do expediente da sua equipe.",
      toggleLabel: "IA assume 100% fora do horário comercial (18h às 09h e fins de semana)",
      primaryAction: "Salvar regra de horário",
    },
  },
  segmentQuestions: {
    saas: [
      "Qual o tamanho atual da sua equipe ou volume mensal de atendimentos?",
      "Qual ferramenta ou planilha vocês usam hoje para gerenciar leads?",
      "Qual prazo ideal para colocar a nova solução em produção?",
      "Você é o responsável pela decisão ou participa com outra área?",
      "Qual orçamento mensal previsto para automação comercial?",
    ],
    ecommerce: [
      "Qual produto ou categoria você está procurando hoje?",
      "Qual a quantidade estimada do seu pedido?",
      "Prefere entrega expressa ou retirada?",
      "Já comprou conosco anteriormente?",
      "Deseja falar com um consultor para condição especial?",
    ],
    clinic: [
      "Para qual especialidade ou procedimento você busca atendimento?",
      "Você já é paciente ou será sua primeira avaliação?",
      "Qual período prefere para agendamento (manhã ou tarde)?",
      "Atendimento particular ou via convênio?",
      "Gostaria de confirmar disponibilidade para esta semana?",
    ],
    real_estate: [
      "Você procura imóvel para moradia ou investimento?",
      "Qual região ou bairro tem preferência?",
      "Quantos dormitórios e faixa de valor está considerando?",
      "Pretende financiar ou comprar à vista?",
      "Quando gostaria de agendar uma visita?",
    ],
    agency: [
      "Qual o principal desafio de marketing ou vendas da empresa hoje?",
      "Qual seu faturamento ou investimento mensal atual em mídia?",
      "Em quanto tempo precisa iniciar o projeto?",
      "Quem mais participa da aprovação da proposta?",
      "Prefere receber um diagnóstico rápido antes da reunião?",
    ],
    education: [
      "Qual curso ou formação despertou seu interesse?",
      "Qual seu nível atual de experiência na área?",
      "Prefere turma ao vivo ou acesso gravado imediato?",
      "Busca capacitação individual ou para equipe corporativa?",
      "Quando pretende iniciar seus estudos?",
    ],
  },
  segmentFunnelStages: {
    saas: ["Novo Lead", "Qualificado por IA", "Demo Agendada", "Proposta Enviada", "Fechado Ganho"],
    ecommerce: ["Novo Contato", "Orçamento IA", "Link Enviado", "Pagamento Pendente", "Pedido Confirmado"],
    clinic: ["Primeiro Contato", "Triagem IA", "Horário Sugerido", "Consulta Confirmada", "Compareceu"],
    real_estate: ["Lead Portal", "Perfil Mapeado IA", "Visita Agendada", "Proposta", "Contrato Assinado"],
    agency: ["Novo Briefing", "Qualificado IA", "Reunião Diagnóstico", "Proposta", "Cliente Ativo"],
    education: ["Interessado", "Dúvidas Respondidas IA", "Condição Apresentada", "Matrícula Iniciada", "Aluno Ativo"],
  },
  settingsGuide: {
    cardTitle: "Guia de início",
    cardSubtitle: "Retome o onboarding guiado ou revise etapas, XP e conquistas do workspace.",
    resumeButton: "Abrir Guia de início",
    restartReviewButton: "Revisar passos no Onboarding",
    completedBadge: "Concluído · Selo Fundador",
    inProgressBadge: "Em andamento",
    motionCardTitle: "Preferências visuais e desempenho",
    motionCardBody:
      "Reduza animações intensas e efeitos de shader em dispositivos mais simples.",
    reduceMotionLabel: "Reduzir animações no aplicativo",
  },
  quality: {
    label: "Qualidade 3D",
    auto: "Automática",
    high: "Alta · 3D + Bloom",
    medium: "Média · 3D leve",
    low: "Baixa · 2D econômico",
    noWebglNotice: "WebGL indisponível ou animações reduzidas — modo 2D ativo com fluidez total.",
  },
  sceneA11y: {
    flo: "Mascote 3D Flo em estado reativo auxiliando a etapa atual do onboarding.",
    orb: "Orbe de conhecimento tridimensional representando documentos e FAQs indexados pela IA.",
    leadOrbit: "Cartão 3D de CRM com leads orbitando conforme critérios de qualificação.",
    funnel: "Blocos 3D empilhados em funil representando as etapas comerciais configuradas.",
    chatBubbles: "Balões de conversa 3D ilustrando simulação ao vivo entre cliente e IA.",
    celebration: "Selo Fundador 3D comemorativo com partículas luminosas de ativação concluída.",
    skipToStage: "Pular para o conteúdo da etapa",
  },
  abVariants: {
    action_focused: {
      welcomeSubtitle: "Ative seu atendimento automático no WhatsApp em menos de 10 minutos.",
    },
  },
  analyticsPanel: {
    title: "Funil de Ativação & Analytics do Onboarding",
    subtitle: "Conversão por etapa, tempo médio, variantes A/B, Web Vitals e marco de 1º lead real.",
    startedLabel: "Iniciados",
    completedLabel: "Concluídos",
    whatsappLabel: "WhatsApp conectado",
    firstLeadLabel: "1º Lead real qualificado",
    completionRateLabel: "Taxa de conclusão",
    avgTimeLabel: "Tempo médio (s)",
    vitalsTitle: "Web Vitals em /onboarding",
    experimentsTitle: "Comparativo A/B (Copy)",
    stepColumn: "Etapa",
    viewedColumn: "Visualizações",
    completedColumn: "Conclusões",
    skippedColumn: "Puladas",
    dropOffColumn: "Abandonos",
    openPanelCta: "Ver funil de onboarding",
  },
} ;

type WidenStrings<T> = T extends string
  ? string
  : T extends readonly (infer U)[]
    ? WidenStrings<U>[]
    : T extends object
      ? { [K in keyof T]: WidenStrings<T[K]> }
      : T;

export type OnboardingCopy = WidenStrings<typeof onboardingPtBR>;
