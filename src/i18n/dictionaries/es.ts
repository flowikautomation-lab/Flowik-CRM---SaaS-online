import type { Dictionary } from "./en";

export const es: Dictionary = {
  meta: {
    title: "FLOWIK CRM — Calificación de Leads con IA y Automatización Comercial",
    description:
      "Deja de perseguir leads. Empieza a cerrar de forma más inteligente. FLOWIK CRM captura, organiza, califica y convierte leads con automatización inteligente e IA.",
  },
  nav: {
    product: "Producto",
    features: "Funcionalidades",
    aiQualification: "Calificación IA",
    pricing: "Precios",
    resources: "Recursos",
    login: "Iniciar sesión",
    getStarted: "Comenzar",
    dashboard: "Ir al CRM",
    language: "Idioma",
  },
  hero: {
    badge: "INFRAESTRUCTURA INTELIGENTE DE INGRESOS FLOWIK",
    headlineLine1: "Deja de perseguir leads.",
    headlineLine2: "Empieza a cerrar mejor.",
    subheadline:
      "Un CRM omnicanal con IA que convierte conversaciones en clientes — compartiendo la misma inteligencia, el mismo historial y el mismo proceso comercial en cada canal.",
    primaryCta: "Comenzar",
    secondaryCta: "Explorar la Plataforma",
    billingNote: "Planes mensuales recurrentes • Activación inmediata tras el pago",
    previewLabel: "Vista previa interactiva del CRM",
    previewDisclaimer: "Vista previa simulada",
  },
  problemSolution: {
    eyebrow: "EL CUELLO DE BOTELLA COMERCIAL",
    title: "Los equipos de ventas no pierden negocios por falta de esfuerzo. Los pierden por fricción manual.",
    subtitle:
      "Cada respuesta tardía y cada pipeline desorganizado desperdician ingresos de alta intención. FLOWIK CRM reemplaza el triaje manual con ejecución estructurada por IA.",
    problemsTitle: "Sin FLOWIK CRM",
    solutionsTitle: "Con FLOWIK CRM",
    items: [
      {
        problem: "Leads perdidos entre bandejas de entrada y formularios desconectados",
        solution: "Captura unificada dirigida automáticamente a pipelines estructurados",
      },
      {
        problem: "Respuestas lentas que enfrían la intención del comprador",
        solution: "Calificación instantánea con IA y alertas de prioridad en segundos",
      },
      {
        problem: "Pipelines desorganizados con etapas poco claras",
        solution: "Visibilidad etapa por etapa con avance automatizado de negocios",
      },
      {
        problem: "Calificación manual que consume horas del equipo comercial",
        solution: "Puntuación automática de intención, clasificación y resúmenes ejecutivos",
      },
      {
        problem: "Seguimientos olvidados en oportunidades de alto valor",
        solution: "Disparadores automáticos de seguimiento y registro de actividades",
      },
      {
        problem: "Falta de visibilidad directiva sobre la salud del pipeline",
        solution: "Analítica de conversión en tiempo real y telemetría de uso de IA",
      },
    ],
  },
  aiQualification: {
    eyebrow: "CALIFICACIÓN DE LEADS CON IA",
    title: "Cada lead entrante analizado, puntuado y enrutado antes de que tu equipo abra una pestaña.",
    subtitle:
      "Selecciona un escenario de ejemplo abajo para ver cómo FLOWIK CRM evalúa la intención, asigna una puntuación y recomienda la siguiente acción comercial.",
    simulationBadge: "Demostración Interactiva • Datos Simulados",
    simulationNotice:
      "Esta simulación interactiva utiliza escenarios de ejemplo para demostrar el flujo de calificación de FLOWIK CRM.",
    runAnalysis: "Simular Calificación IA",
    analyzing: "Analizando señales del lead...",
    scoreLabel: "Puntuación de Calificación",
    intentLabel: "Intención Detectada",
    classificationLabel: "Clasificación",
    summaryLabel: "Resumen de Calificación IA",
    actionLabel: "Acción Comercial Sugerida",
    scenarios: [
      {
        id: "enterprise-saas",
        label: "Demo Enterprise Entrante",
        leadName: "Elena Vance",
        company: "Northstar Logistics",
        source: "Formulario Web",
        message:
          "Tenemos 45 ejecutivos comerciales en EE. UU. y LATAM y necesitamos puntuación automática integrada a nuestros formularios este trimestre.",
        score: 92,
        intent: "Alta Intención Comercial — Despliegue multiusuario",
        classification: "SQL • Prioridad Nivel 1",
        summary:
          "Perfil decisor con tamaño de equipo claro (45 ejecutivos), alcance geográfico definido (EE. UU./LATAM) y plazo trimestral inmediato.",
        suggestedAction: "Asignar a Ejecutivo Senior y agendar llamada de arquitectura en menos de 2 horas.",
      },
      {
        id: "growth-agency",
        label: "Consulta Equipo en Crecimiento",
        leadName: "Mateo Silva",
        company: "Andes Digital",
        source: "Referido de Partner",
        message:
          "Buscamos reemplazar hojas de cálculo para nuestro equipo outbound de 8 personas. Nos interesa automatización y soporte en español y portugués.",
        score: 78,
        intent: "Evaluación Activa — Modernización de Flujo",
        classification: "MQL → SQL • Nivel 2",
        summary:
          "Dolor operativo claro (reemplazo de hojas de cálculo) y requisito multilingüe alineado con FLOWIK CRM.",
        suggestedAction: "Enviar recorrido bilingüe de la plataforma y proponer plan Professional.",
      },
      {
        id: "early-research",
        label: "Investigación Temprana",
        leadName: "Lucas Ferreira",
        company: "Studio Sol",
        source: "Descarga de Recurso",
        message:
          "Solo explorando cómo funcionan los CRM con IA para un proyecto futuro el próximo año. Aún sin presupuesto activo.",
        score: 34,
        intent: "Informativo — Horizonte a largo plazo",
        classification: "Nutrición • Nivel 3",
        summary:
          "Consulta educativa inicial sin plazo inmediato ni presupuesto asignado. Baja probabilidad de conversión a corto plazo.",
        suggestedAction: "Incluir en secuencia automática de nutrición; priorizar capacidad para leads de mayor intención.",
      },
    ],
  },
  automation: {
    eyebrow: "AUTOMATIZACIÓN INTELIGENTE",
    title: "De consulta entrante a oportunidad calificada en un flujo continuo.",
    subtitle:
      "Observa cómo FLOWIK CRM orquesta la captura, calificación con IA, clasificación, asignación al pipeline y seguimiento comercial.",
    replay: "Repetir Flujo",
    nodes: [
      {
        id: "capture",
        title: "Nuevo Lead",
        subtitle: "Captura web, API y formularios",
        status: "Capturado",
      },
      {
        id: "qualify",
        title: "Calificación IA",
        subtitle: "Puntuación de intención y señales",
        status: "Puntuado",
      },
      {
        id: "classify",
        title: "Clasificación",
        subtitle: "Reglas de nivel y enrutamiento",
        status: "Clasificado",
      },
      {
        id: "pipeline",
        title: "Pipeline CRM",
        subtitle: "Asignación de negocio y responsable",
        status: "En Pipeline",
      },
      {
        id: "followup",
        title: "Seguimiento Comercial",
        subtitle: "Acción sugerida y tarea",
        status: "Activado",
      },
    ],
  },
  showcase: {
    eyebrow: "ESPACIO DE TRABAJO CRM",
    title: "Diseñado para velocidad, claridad y escala multi-tenant.",
    subtitle:
      "Explora la interfaz principal que tu equipo desbloquea inmediatamente tras activar la suscripción.",
    tabs: {
      overview: "Resumen de Leads",
      pipeline: "Pipeline de Ventas",
      insights: "Insights de IA",
    },
    previewTag: "Vista Previa de Componentes • Datos de Muestra",
  },
  features: {
    eyebrow: "CAPACIDADES DE LA PLATAFORMA",
    title: "Todo lo necesario para operar un motor de ingresos disciplinado.",
    subtitle:
      "Construido desde la base con aislamiento multi-tenant, acceso por roles y ejecución asistida por IA.",
    cards: [
      {
        title: "Puntuación y Resúmenes con IA",
        description:
          "Califica leads automáticamente, detecta intención de compra y genera resúmenes claros para tu equipo.",
      },
      {
        title: "Pipelines Visuales de Negocios",
        description:
          "Controla cada oportunidad por etapas personalizables con suma de valores y claridad operativa.",
      },
      {
        title: "Secuencias de Seguimiento Automatizadas",
        description:
          "Dispara actividades y recordatorios comerciales para que ningún lead valioso se enfríe.",
      },
      {
        title: "Seguridad Multi-Tenant y RLS",
        description:
          "Aislamiento estricto por organización garantizado en PostgreSQL mediante Row Level Security.",
      },
      {
        title: "Acceso por Roles de Equipo",
        description:
          "Invita colaboradores con permisos granulares de Propietario, Administrador y Miembro.",
      },
      {
        title: "Espacio Internacional Multilingüe",
        description:
          "Opera sin fricciones entre EE. UU. y Latinoamérica con soporte completo en inglés, español y portugués.",
      },
    ],
  },
  pricing: {
    eyebrow: "PLANES DE SUSCRIPCIÓN",
    title: "Planes mensuales predecibles para equipos comerciales en crecimiento.",
    subtitle:
      "Empieza con 3 días gratis. Elige facturación Mensual, Anual con 16% dto o 24 meses con 20% dto.",
    billingCycle: "/ mes",
    recommendedBadge: "Recomendado",
    pricePendingLabel: "Configuración Pendiente",
    pricePendingSub: "Configura el Price ID de Stripe en el catálogo",
    ctaSelect: "Comenzar",
    ctaUnavailable: "Configurar Price ID",
    limitsTitle: "Límites del Plan",
    usersLabel: "Usuarios",
    leadsLabel: "Leads / mes",
    aiCreditsLabel: "Créditos IA / mes",
    automationsLabel: "Automatizaciones",
    supportLabel: "Soporte",
    included: "Incluido",
    notIncluded: "Solo básico",
    supportLevels: {
      standard: "Correo estándar",
      priority: "Cola prioritaria",
      dedicated: "Onboarding dedicado",
    },
    plans: {
      starter: {
        name: "START",
        description: "Tu primer asistente de ventas con IA. Responde a tus leads mientras duermes.",
        features: [
          "La IA responde cada nuevo lead en WhatsApp, día y noche",
          "Entiende texto, notas de voz, imágenes y PDFs",
          "Puntuación del lead (caliente, tibio, frío) y resumen de intención",
          "Una bandeja de entrada compartida para todo el equipo",
          "Embudo de ventas con etapas de arrastrar y soltar",
          "Traspaso a un humano en un clic, con todo el historial",
          "Enseña tu negocio a la IA con FAQs y documentos",
          "Inicio de sesión con Google y espacio de trabajo aislado",
          "Soporte estándar (respuesta en hasta 1 día hábil)",
        ],
      },
      professional: {
        name: "PROFESSIONAL",
        description: "Todo lo de Start, más automatización que hace avanzar tus leads sin ti.",
        features: [
          "Todo lo del plan Start",
          "Flujos automáticos de calificación: la IA pregunta, puntúa y deriva",
          "Múltiples embudos y etapas personalizadas",
          "Reglas de horario: IA fuera de horario, tu equipo durante el día",
          "Asistente de IA del CRM: pregunta \"¿quién necesita atención hoy?\" y recibe sugerencias para mejorar tu embudo",
          "Roles y permisos para hasta 15 compañeros",
          "Reporte semanal de rendimiento (leads, tiempo de respuesta, conversión)",
          "Soporte prioritario (primera respuesta en 4 horas hábiles)",
        ],
      },
      business: {
        name: "BUSINESS",
        description: "Todo lo de Professional, diseñado para equipos grandes y múltiples regiones.",
        features: [
          "Todo lo del plan Professional",
          "Capacidad para 6.000 leads, 50 usuarios y 15.000 créditos de IA al mes",
          "IA multilingüe para operaciones en varias regiones",
          "Registro de auditoría: quién hizo qué y cuándo",
          "Gobernanza avanzada de equipo y reportes personalizados (exportación CSV/JSON)",
          "Onboarding dedicado con un especialista",
          "SLA prioritario (incidentes críticos: primera respuesta en 1 hora hábil)",
          "Apoyo con cuestionarios de seguridad y acuerdos de tratamiento de datos (DPA)",
        ],
      },
    },
  },
  faq: {
    eyebrow: "PREGUNTAS FRECUENTES",
    title: "Respuestas claras antes de suscribirte.",
    items: [
      {
        question: "¿Qué es FLOWIK CRM?",
        answer:
          "FLOWIK CRM es una plataforma de gestión de relaciones con clientes impulsada por IA de FLOWIK, diseñada para capturar, organizar, calificar y convertir leads mediante automatización inteligente.",
      },
      {
        question: "¿Cómo funciona la calificación de leads con IA?",
        answer:
          "Cuando un nuevo lead ingresa a tu organización, FLOWIK CRM analiza el contexto disponible para asignar una puntuación, clasificar la intención, resumir los datos clave y sugerir la siguiente acción comercial.",
      },
      {
        question: "¿Cómo funciona la facturación?",
        answer:
          "FLOWIK CRM incluye 3 días gratis mediante Stripe Checkout, seguidos de facturación recurrente Anual, Mensual o de 24 meses en EUR, USD o BRL.",
      },
      {
        question: "¿Puedo cancelar mi suscripción?",
        answer:
          "Sí. Los propietarios y administradores de facturación pueden cancelar o gestionar su suscripción en cualquier momento desde el Portal de Cliente de Stripe integrado en la sección de Facturación.",
      },
      {
        question: "¿Están seguros los datos de mi empresa?",
        answer:
          "Sí. FLOWIK CRM aplica aislamiento estricto por organización mediante PostgreSQL Row Level Security (RLS), validación de suscripción en servidor y autenticación Google OAuth con Supabase Auth.",
      },
      {
        question: "¿Pueden acceder varios empleados al CRM?",
        answer:
          "Sí. Puedes agregar miembros a tu organización según el límite de usuarios de tu plan, con roles de Propietario, Administrador y Miembro.",
      },
      {
        question: "¿Qué idiomas están soportados?",
        answer:
          "FLOWIK CRM soporta de forma nativa inglés, español y portugués (Brasil) en el sitio web, onboarding, panel CRM, facturación y notificaciones transaccionales.",
      },
      {
        question: "¿Cómo cambio mi suscripción?",
        answer:
          "Puedes actualizar tu plan, cambiar métodos de pago y descargar facturas directamente desde la página de Facturación a través del Portal de Cliente de Stripe.",
      },
    ],
  },
  finalCta: {
    title: "¿Listo para convertir cada lead en una oportunidad estructurada?",
    subtitle:
      "Elige un plan, autentícate con tu cuenta de Google y activa tu organización en FLOWIK CRM en minutos.",
    primaryCta: "Elegir Plan",
    secondaryCta: "Iniciar Sesión",
  },
  footer: {
    tagline: "Calificación de leads con IA y automatización de ingresos por FLOWIK.",
    productTitle: "Producto",
    companyTitle: "Empresa",
    legalTitle: "Legal",
    privacy: "Política de Privacidad",
    terms: "Términos de Servicio",
    contact: "Contacto",
    companyName: "FLOWIK",
    rights: "Todos los derechos reservados.",
  },
  auth: {
    loginTitle: "Inicia sesión en FLOWIK CRM",
    loginSubtitle: "Accede al espacio de trabajo de tu organización con tu cuenta de Google.",
    registerTitle: "Crea tu cuenta en FLOWIK CRM",
    registerSubtitle: "Autentícate con Google para continuar al pago de tu suscripción.",
    continueWithGoogle: "Continuar con Google",
    selectedPlanBanner: "Plan seleccionado:",
    noPlanSelected: "Aún no has seleccionado un plan. Podrás elegirlo después de iniciar sesión.",
    oauthErrorTitle: "No se pudo completar la autenticación",
    oauthErrorBody: "El inicio de sesión con Google fue interrumpido o cancelado. Inténtalo nuevamente.",
    sessionExpired: "Tu sesión ha expirado. Por favor inicia sesión de nuevo.",
    switchToRegister: "¿Nuevo en FLOWIK CRM? Crea una cuenta",
    switchToLogin: "¿Ya tienes una cuenta? Inicia sesión",
    securityNote: "Protegido por Supabase Auth y Google OAuth 2.0",
  },
  onboarding: {
    title: "Configura tu organización en FLOWIK CRM",
    subtitle: "Tu suscripción está activa. Completa estos pasos para inicializar tu espacio.",
    stepLabel: "Paso",
    ofLabel: "de",
    steps: {
      orgName: {
        title: "Identidad de la Organización",
        description: "Nombra la empresa o equipo comercial que estás configurando.",
        fieldLabel: "Nombre de la Organización",
        placeholder: "ej. Acme Comercial S.A.",
      },
      segment: {
        title: "Segmento de Negocio",
        description: "Selecciona la industria o modelo comercial principal de tu equipo.",
        options: [
          "SaaS B2B y Tecnología",
          "Agencia y Servicios Profesionales",
          "Bienes Raíces y Construcción",
          "Servicios Financieros y Seguros",
          "Salud y Clínicas",
          "E-commerce y Retail",
          "Educación y EdTech",
          "Otro",
        ],
      },
      teamSize: {
        title: "Tamaño del Equipo Comercial",
        description: "Ayúdanos a configurar valores iniciales de pipeline y roles.",
        options: ["1–5 miembros", "6–15 miembros", "16–50 miembros", "51+ miembros"],
      },
      crmSetup: {
        title: "Configuración Inicial del CRM",
        description: "Aprovisionaremos tu pipeline principal y flujo de calificación.",
        pipelineLabel: "Nombre del Pipeline Principal",
        pipelinePlaceholder: "Pipeline Comercial Principal",
      },
    },
    back: "Atrás",
    continue: "Guardar y Continuar",
    finish: "Abrir Espacio CRM",
    saving: "Aprovisionando espacio...",
  },
  app: {
    sidebar: {
      dashboard: "Panel",
      leads: "Leads",
      pipeline: "Pipeline",
      activities: "Actividades",
      billing: "Facturación",
      settings: "Configuración",
      signOut: "Cerrar Sesión",
    },
    accessGate: {
      checkoutRequiredTitle: "Completa tu suscripción para desbloquear FLOWIK CRM",
      checkoutRequiredBody:
        "Tu cuenta está autenticada, pero se requiere una suscripción mensual activa para acceder al CRM.",
      billingRecoveryTitle: "Tu suscripción requiere atención",
      billingRecoveryBody:
        "El acceso al CRM está pausado debido al estado de facturación. Actualiza tu método de pago o reactiva tu plan.",
      proceedToCheckout: "Ir a Stripe Checkout",
      openBillingPortal: "Abrir Portal de Facturación",
      choosePlan: "Seleccionar un Plan",
    },
    dashboard: {
      title: "Resumen Comercial",
      subtitle: "Vista en tiempo real de leads, pipeline y uso de calificación IA de tu organización.",
      totalLeads: "Total de Leads",
      qualifiedLeads: "Leads Calificados",
      pipelineValue: "Valor en Pipeline",
      aiCreditsUsed: "Créditos IA Usados",
      recentLeads: "Leads Recientes",
      recentActivities: "Actividades Recientes",
      addLead: "Agregar Lead",
      noLeads: "Aún no hay leads registrados. Agrega tu primer lead para comenzar.",
      noActivities: "Aún no hay actividades registradas.",
    },
    leads: {
      title: "Leads",
      subtitle: "Captura, califica y gestiona oportunidades comerciales entrantes.",
      addLead: "Nuevo Lead",
      searchPlaceholder: "Buscar leads por nombre o correo...",
      columns: {
        name: "Lead",
        source: "Origen",
        status: "Estado",
        score: "Puntaje IA",
        created: "Creado",
      },
      form: {
        name: "Nombre Completo",
        email: "Correo Electrónico",
        phone: "Teléfono",
        source: "Origen del Lead",
        create: "Crear y Calificar Lead",
        cancel: "Cancelar",
      },
    },
    pipeline: {
      title: "Pipeline de Ventas",
      subtitle: "Da seguimiento a negocios por etapa de calificación, propuesta y cierre.",
      addDeal: "Nuevo Negocio",
      stages: {
        qualification: "Calificación",
        discovery: "Descubrimiento",
        proposal: "Propuesta",
        negotiation: "Negociación",
        closed_won: "Cerrado Ganado",
      },
    },
    activities: {
      title: "Actividades Comerciales",
      subtitle: "Registro cronológico de conversaciones por WhatsApp, correos, calificaciones IA y seguimientos.",
      logActivity: "Registrar Actividad",
      placeholder: "Describe el seguimiento o nota de la conversación...",
    },
    billing: {
      title: "Suscripción y Facturación",
      subtitle: "Gestiona tu plan mensual de FLOWIK CRM, métodos de pago y facturas.",
      currentPlan: "Plan Actual",
      status: "Estado de Suscripción",
      periodEnd: "Fin del Período Actual",
      managePortal: "Gestionar en Stripe Customer Portal",
      upgradePlan: "Cambiar Plan",
      noSubscription: "No se encontró una suscripción activa.",
      statuses: {
        pending: "Pago Pendiente",
        trialing: "Prueba Gratis (3 días)",
        incomplete: "Checkout Incompleto",
        active: "Activa",
        past_due: "Pago Vencido",
        paused: "Pausada",
        canceled: "Cancelada",
        unpaid: "Impaga",
        incomplete_expired: "Expirada",
      },
    },
    settings: {
      title: "Configuración de Organización",
      subtitle: "Administra datos del espacio, preferencia de idioma y roles de equipo.",
      orgName: "Nombre de la Organización",
      segment: "Segmento de Negocio",
      language: "Idioma Preferido",
      save: "Guardar Cambios",
      saved: "Configuración actualizada.",
    },
  },
  legal: {
    privacyTitle: "Política de Privacidad",
    termsTitle: "Términos de Servicio",
    lastUpdated: "Última actualización: Diciembre 2026",
  },
  omnichannel: {
    eyebrow: "NÚCLEO OMNICANAL CON IA",
    title: "Cada canal. Una sola memoria de IA. Cero contexto perdido.",
    subtitle:
      "WhatsApp, Instagram Direct, Facebook Messenger, SMS, E-mail y Llamadas con IA convergen en una bandeja unificada con historial completo y transferencia fluida a humanos.",
    sharedContextLabel: "Contexto IA Compartido e Historial Unificado",
    handoffBadge: "Transferencia IA → Humano",
    channels: [
      {
        id: "whatsapp",
        name: "WhatsApp",
        tag: "Mensajería Automatizada",
        incoming: "¡Hola! Tenemos 25 vendedores y queremos automatizar la calificación de leads.",
        aiReply: "Perfecto — registré tu equipo de 25 personas. ¿Agendamos una demo técnica hoy?",
        contextNote: "Vinculado a hilo previo de correo • Score: 91/100",
      },
      {
        id: "instagram",
        name: "Instagram Direct",
        tag: "DM Social",
        incoming: "Vi su reel sobre agentes de voz con IA. ¿Transfieren llamadas a ejecutivos?",
        aiReply: "¡Sí! Nuestro agente de voz califica la intención, transcribe la llamada y transfiere en vivo.",
        contextNote: "Origen: Campaña Instagram • Tag: Interés-Voz-IA",
      },
      {
        id: "messenger",
        name: "Facebook Messenger",
        tag: "Bandeja Meta",
        incoming: "¿Soportan español y portugués para equipos en LATAM?",
        aiReply: "Sí, FLOWIK CRM soporta inglés, español y portugués de forma nativa.",
        contextNote: "Asignado a cola LATAM • MQL → SQL",
      },
      {
        id: "sms",
        name: "SMS",
        tag: "Infraestructura Twilio",
        incoming: "Confirmando nuestra demo para las 15:00.",
        aiReply: "¡Confirmado! Enviamos la invitación y el resumen de preparación.",
        contextNote: "Opt-in verificado • Actividad registrada",
      },
      {
        id: "email",
        name: "E-mail",
        tag: "Sincronización Resend",
        incoming: "Seguimiento sobre planes para nuestro equipo comercial multirregión.",
        aiReply: "Comparto el detalle de los planes Professional y Business para tu equipo.",
        contextNote: "Hilo unificado con historial de WhatsApp",
      },
      {
        id: "voice",
        name: "Llamadas con IA",
        tag: "Agente de Voz Vapi",
        incoming: "Llamada entrante: Consulta sobre onboarding y webhooks de API.",
        aiReply: "Respuesta por voz natural + transcripción completa, resumen e intención.",
        contextNote: "Duración 02:14 • Resumen guardado en el perfil",
      },
    ],
  },
  platformModules: {
    eyebrow: "ARQUITECTURA INTEGRAL",
    title: "Todo lo que tu operación necesita. En una única plataforma.",
    subtitle:
      "Una plataforma inteligente que conecta atención omnicanal, ventas, automatización e inteligencia artificial.",
    modules: [
      {
        id: "omnichannel",
        title: "Omnicanal",
        tagline: "Todos los canales de comunicación en un solo lugar.",
        items: [
          "WhatsApp, Instagram Direct, Facebook Messenger y SMS",
          "Gestión unificada de e-mail y llamadas con IA",
          "Historial centralizado de cada contacto",
          "Transferencia fluida de IA a equipo humano",
        ],
      },
      {
        id: "ai-agents",
        title: "Agentes de IA",
        tagline: "Agentes inteligentes que atienden y califican leads.",
        items: [
          "Calificación automática y análisis de intención",
          "Respuestas contextualizadas con historial completo",
          "Resumen automático y distribución inteligente",
          "Atención híbrida entre IA y equipo comercial",
        ],
      },
      {
        id: "lead-management",
        title: "Gestión de Leads",
        tagline: "Organiza contactos, oportunidades y ventas.",
        items: [
          "Perfil completo del lead con origen y atribución",
          "Pipeline visual de ventas por etapas",
          "Clasificación, etiquetas, segmentación y notas internas",
          "Asignación de responsables y estado de atención",
        ],
      },
      {
        id: "automation",
        title: "Automatización",
        tagline: "Automatiza tareas, campañas y seguimientos.",
        items: [
          "Campañas automatizadas por e-mail y SMS con consentimiento",
          "Secuencias de follow-up y programación de mensajes",
          "Recuperación automática de oportunidades estancadas",
          "Integración con n8n, webhooks y APIs externas",
        ],
      },
      {
        id: "ai-voice",
        title: "Voz con IA",
        tagline: "Atención telefónica inteligente entrante y saliente.",
        items: [
          "Agente de voz con IA para llamadas recibidas y realizadas",
          "Transcripción completa y resumen inteligente",
          "Detección de intención en tiempo real",
          "Transferencia a humanos e historial de llamadas",
        ],
      },
      {
        id: "analytics",
        title: "Analítica y Control",
        tagline: "Datos, indicadores y control de consumo en tiempo real.",
        items: [
          "Dashboard en vivo y reportes de conversión",
          "Desempeño por canal y por agente de IA",
          "Múltiples usuarios con control de permisos",
          "Alertas de consumo al 70%, 85% y 100% del plan",
        ],
      },
    ],
  },
  integrations: {
    eyebrow: "ECOSISTEMA CONECTADO",
    title: "Construido sobre infraestructura probada de comunicación, voz e IA.",
    items: [
      { name: "Twilio", role: "SMS y Telefonía" },
      { name: "Vapi", role: "Agentes de Voz IA" },
      { name: "Resend", role: "E-mails y Campañas" },
      { name: "Meta", role: "Instagram y Facebook" },
      { name: "n8n", role: "Automatizaciones" },
      { name: "Webhooks y APIs", role: "Conexiones Externas" },
      { name: "Supabase", role: "Datos y Auth RLS" },
    ],
  },
};
