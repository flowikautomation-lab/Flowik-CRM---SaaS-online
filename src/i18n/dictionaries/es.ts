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
    badge: "PRESENTANDO SOPORTE PARA MODELOS DE IA",
    headlineLine1: "Deja de perder leads.",
    headlineLine2: "Vende con IA las 24 horas.",
    subheadline:
      "Un CRM automatizado con Agente de IA integrado que atiende, califica leads en segundos, impulsa tus ventas y gestiona la postventa 24/7 en WhatsApp, Instagram y Facebook en un solo panel.",
    primaryCta: "Empezar con 3 días gratis",
    secondaryCta: "Explorar Funcionalidades",
    billingNote: "3 días gratis o compra directa • Activación inmediata",
    previewLabel: "Demostración animada de Flowik CRM",
    previewDisclaimer: "Demostración interactiva del producto",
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
        id: "whatsapp-night",
        label: "Lead 22:00 en WhatsApp",
        leadName: "Mariana Costa",
        company: "Clínicas Bella Vita",
        source: "Meta Ads",
        message:
          "Vi su anuncio en Instagram y perdemos consultas nocturnas. ¿Su IA califica en WhatsApp y agenda en Google Calendar?",
        score: 94,
        intent: "Alta Intención Comercial — Atención 24/7",
        classification: "Caliente • Prioridad 1",
        summary:
          "Decisora con pérdida urgente de leads nocturnos y lista para activar atención automática esta semana.",
        suggestedAction: "Agendar en Google Calendar y enviar resumen al gerente.",
      },
      {
        id: "instagram-live",
        label: "Comentario en Live Instagram",
        leadName: "Rafael Oliveira",
        company: "Distribuidora Norte",
        source: "Instagram Live",
        message:
          "Comentó QUIERO durante el live para conocer el envío automático al Direct y el follow-up de 24h y 48h.",
        score: 86,
        intent: "Interés Activo — Automatización Social",
        classification: "Caliente • Prioridad 2",
        summary:
          "Lead captado en tiempo real por palabra clave con conversación iniciada en el Inbox.",
        suggestedAction: "Enviar enlace de oferta por DM y activar seguimiento 24h/48h.",
      },
      {
        id: "post-sale-followup",
        label: "Postventa y Cotización",
        leadName: "Lucas Ferreira",
        company: "Studio Sol",
        source: "Follow-Up 48h",
        message:
          "Recibí la propuesta hace dos días. ¿Pueden emitir la factura automáticamente tras confirmar?",
        score: 79,
        intent: "Postventa y Cierre — Facturación",
        classification: "Tibio → Caliente",
        summary:
          "Duda resuelta con la base de conocimiento oficial. Lead listo para cerrar.",
        suggestedAction: "Crear recordatorio de cierre y solicitar aprobación humana.",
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
        name: "Google Business Profile",
        tag: "Reseñas y Reputación",
        incoming: "Nueva reseña de 5 estrellas publicada en tu ficha.",
        aiReply: "Respuesta personalizada citando el nombre del cliente y fortaleciendo la confianza.",
        contextNote: "Sincronizado en CRM • Aprobación o automático",
      },
    ],
  },
  platformModules: {
    eyebrow: "ARQUITECTURA INTEGRAL",
    title: "Todo lo que tu operación necesita. En una única plataforma.",
    subtitle:
      "Una plataforma inteligente que conecta atención, ventas, postventa, automatización e inteligencia artificial.",
    modules: [
      {
        id: "omnichannel",
        title: "Inbox Multicanal",
        tagline: "WhatsApp, Instagram, Facebook y E-mail en un solo lugar.",
        items: [
          "WhatsApp (2, 7 o 25 números), Instagram Direct y Facebook Messenger",
          "E-mail con dominio propio (Resend) y resumen diario IA",
          "Historial unificado con audio, imágenes y PDFs",
          "Traspaso fluido de IA a humanos en Activities",
        ],
      },
      {
        id: "ai-agents",
        title: "Agentes de IA 24/7",
        tagline: "Agentes inteligentes que atienden y califican leads.",
        items: [
          "Prompt, FAQ, objeciones, productos, skills y horario propios",
          "Mensajes divididos y tiempo de espera configurable",
          "Clasificación automática (frío, tibio, caliente) y resumen",
          "Agendamiento directo en Google Calendar sin conflictos",
        ],
      },
      {
        id: "lead-management",
        title: "Ofertas & Embudo Neural",
        tagline: "Atribución Meta Ads en tiempo real hasta la venta.",
        items: [
          "Sincronización de campañas activas Meta Ads en 1 clic",
          "Aprovisionamiento automático de Pixel y CAPI",
          "Línea de tiempo neural en vivo con tasas de avance y drop-off",
          "Pipeline Kanban y embudo con reglas para la IA",
        ],
      },
      {
        id: "automation",
        title: "Follow-Up & Automatizaciones",
        tagline: "Postventa activa, redes sociales y recordatorios.",
        items: [
          "Follow-up automático de 24h y 48h con IA",
          "Comentarios, Lives y Nuevos Seguidores (IG y FB)",
          "Recordatorios de reunión y cumpleaños automáticos",
          "Flujos visuales, webhooks y emisión de factura",
        ],
      },
      {
        id: "ai-voice",
        title: "Asistente Flowy AI",
        tagline: "Tu copiloto de IA por texto y voz dentro del CRM.",
        items: [
          "Comandos por voz (transcripción) o texto",
          "Crea flujos y edita agentes bajo tu aprobación",
          "Diagnósticos diarios de leads y cuellos de botella",
          "Cuotas semanales claras con historial guardado",
        ],
      },
      {
        id: "analytics",
        title: "BI Comercial & Seguridad",
        tagline: "ROI real, rendimiento de equipo y aislamiento RLS.",
        items: [
          "Gráficos de horario comercial vs fuera de horario",
          "Cálculo de ROI y desempeño por miembro del equipo",
          "Permisos por rol y enrutamiento de números WhatsApp",
          "Aislamiento multi-tenant PostgreSQL RLS y auditoría",
        ],
      },
    ],
  },
  integrations: {
    eyebrow: "ECOSISTEMA CONECTADO",
    title: "Conectado a las plataformas de canales, agenda y anuncios que ya usas.",
    items: [
      { name: "WhatsApp", role: "WAHA y APIs Externas" },
      { name: "Meta Ads", role: "Instagram, Facebook y Pixel" },
      { name: "Google Calendar", role: "Agenda Inteligente" },
      { name: "Google Sheets", role: "Hojas y Datos" },
      { name: "Google Business", role: "Reseñas con IA" },
      { name: "Resend", role: "E-mail Marketing Propio" },
      { name: "Stripe", role: "Cobros y Suscripciones" },
    ],
  },
};
