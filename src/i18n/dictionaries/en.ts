export const en = {
  meta: {
    title: "FLOWIK CRM — AI-Powered Lead Qualification & Sales Automation",
    description:
      "Stop chasing leads. Start closing smarter. FLOWIK CRM captures, organizes, qualifies, and converts leads with intelligent automation and AI.",
  },
  nav: {
    product: "Product",
    features: "Features",
    aiQualification: "AI Qualification",
    pricing: "Pricing",
    resources: "Resources",
    login: "Login",
    getStarted: "Get Started",
    dashboard: "Go to CRM",
    language: "Language",
  },
  hero: {
    badge: "INTRODUCING AI MODEL SUPPORT",
    headlineLine1: "Stop losing leads.",
    headlineLine2: "Sell with AI 24 hours a day.",
    subheadline:
      "An automated CRM with an integrated AI Agent that replies, qualifies leads in seconds, closes deals, and automates post-sale follow-up 24/7 across WhatsApp, Instagram, and Facebook in one workspace.",
    primaryCta: "Start with 3 days free",
    secondaryCta: "Explore Features",
    billingNote: "3 days free or subscribe immediately • Instant provisioning",
    previewLabel: "Animated Flowik CRM product showcase",
    previewDisclaimer: "Interactive product showcase",
  },
  problemSolution: {
    eyebrow: "THE REVENUE BOTTLENECK",
    title: "Modern sales teams don't lose deals from lack of effort. They lose them to manual friction.",
    subtitle:
      "Every delayed response and unorganized pipeline leaks high-intent revenue. FLOWIK CRM replaces manual triage with structured AI execution.",
    problemsTitle: "Without FLOWIK CRM",
    solutionsTitle: "With FLOWIK CRM",
    items: [
      {
        problem: "Lost leads across disconnected inboxes and forms",
        solution: "Unified lead capture routed directly into structured pipelines",
      },
      {
        problem: "Slow response times that cool down buyer intent",
        solution: "Instant AI qualification and priority alerts in seconds",
      },
      {
        problem: "Disorganized pipelines with unclear deal stages",
        solution: "Stage-by-stage visibility with automated deal progression",
      },
      {
        problem: "Manual qualification burning hours of rep time",
        solution: "Automated intent scoring, classification, and next-step briefs",
      },
      {
        problem: "Missed follow-ups on high-value opportunities",
        solution: "Automated follow-up triggers and activity tracking",
      },
      {
        problem: "Lack of leadership visibility into pipeline health",
        solution: "Real-time conversion analytics and AI usage telemetry",
      },
    ],
  },
  aiQualification: {
    eyebrow: "AI LEAD QUALIFICATION",
    title: "Every incoming lead analyzed, scored, and routed before your team opens a tab.",
    subtitle:
      "Select a sample inbound scenario below to see how FLOWIK CRM evaluates intent, assigns a qualification score, and recommends the next sales action.",
    simulationBadge: "Interactive Demonstration • Simulated Data",
    simulationNotice:
      "This interactive simulation uses sample lead scenarios to demonstrate FLOWIK CRM's qualification workflow.",
    runAnalysis: "Simulate AI Qualification",
    analyzing: "Analyzing lead signals...",
    scoreLabel: "Qualification Score",
    intentLabel: "Detected Intent",
    classificationLabel: "Classification",
    summaryLabel: "AI Qualification Summary",
    actionLabel: "Suggested Sales Action",
    scenarios: [
      {
        id: "whatsapp-night",
        label: "10 PM WhatsApp Lead",
        leadName: "Mariana Costa",
        company: "Bella Vita Clinics",
        source: "Meta Ads",
        message:
          "Saw your Instagram ad and we lose too many evening messages. Does your AI qualify on WhatsApp and book on Google Calendar?",
        score: 94,
        intent: "High Commercial Intent — 24/7 Support",
        classification: "Hot • Priority 1",
        summary:
          "Decision-maker with urgent after-hours lead drop-off, ready to activate automated support this week.",
        suggestedAction: "Book slot on Google Calendar and send summary to the team manager.",
      },
      {
        id: "instagram-live",
        label: "Instagram Live Comment",
        leadName: "Rafael Oliveira",
        company: "North Distribution",
        source: "Instagram Live",
        message:
          "Commented INFO during the live stream to learn how automatic DM replies and 24h/48h follow-ups work.",
        score: 86,
        intent: "Active Interest — Social Automation",
        classification: "Hot • Priority 2",
        summary:
          "Lead captured in real time by live keyword trigger with thread opened inside the unified Inbox.",
        suggestedAction: "Send offer link via Direct and start the 24h/48h follow-up sequence.",
      },
      {
        id: "post-sale-followup",
        label: "Post-Sale & Quote",
        leadName: "Lucas Ferreira",
        company: "Studio Sol",
        source: "48h Follow-Up",
        message:
          "Got your proposal two days ago! Can the CRM emit and send invoices automatically after approval?",
        score: 79,
        intent: "Post-Sale & Close — Invoice Automation",
        classification: "Warm → Hot",
        summary:
          "Question resolved using the agent's official knowledge base. Lead ready for final step.",
        suggestedAction: "Create closing reminder and request owner approval.",
      },
    ],
  },
  automation: {
    eyebrow: "INTELLIGENT AUTOMATION",
    title: "From raw inquiry to qualified deal in one continuous flow.",
    subtitle:
      "Watch how FLOWIK CRM orchestrates capture, AI qualification, classification, pipeline placement, and sales follow-up.",
    replay: "Replay Flow",
    nodes: [
      {
        id: "capture",
        title: "New Lead",
        subtitle: "Web, API & inbound capture",
        status: "Captured",
      },
      {
        id: "qualify",
        title: "AI Qualification",
        subtitle: "Intent & signal scoring",
        status: "Scored",
      },
      {
        id: "classify",
        title: "Lead Classification",
        subtitle: "Tiering & routing rules",
        status: "Classified",
      },
      {
        id: "pipeline",
        title: "CRM Pipeline",
        subtitle: "Deal & owner assignment",
        status: "Staged",
      },
      {
        id: "followup",
        title: "Sales Follow-up",
        subtitle: "Suggested action & task",
        status: "Triggered",
      },
    ],
  },
  showcase: {
    eyebrow: "CRM WORKSPACE",
    title: "Built for speed, clarity, and multi-tenant scale.",
    subtitle:
      "Explore the core interface your team unlocks immediately after subscription activation.",
    tabs: {
      overview: "Lead Overview",
      pipeline: "Sales Pipeline",
      insights: "AI Insights",
    },
    previewTag: "Live Component Preview • Sample Data",
  },
  features: {
    eyebrow: "PLATFORM CAPABILITIES",
    title: "Everything required to run a disciplined revenue engine.",
    subtitle:
      "Engineered from the ground up with multi-tenant isolation, role-based access, and AI-assisted execution.",
    cards: [
      {
        title: "AI Lead Scoring & Briefs",
        description:
          "Automatically score incoming leads, extract buying intent, and generate concise summaries for sales reps.",
      },
      {
        title: "Visual Deal Pipelines",
        description:
          "Track every opportunity across customizable stages with instant value aggregation and status clarity.",
      },
      {
        title: "Automated Follow-Up Sequences",
        description:
          "Trigger structured sales activities and reminders so high-intent leads never go cold.",
      },
      {
        title: "Multi-Tenant Security & RLS",
        description:
          "Strict organization-level data isolation enforced at the PostgreSQL Row Level Security layer.",
      },
      {
        title: "Role-Based Team Access",
        description:
          "Invite team members with granular Owner, Admin, and Member permissions tailored to your organization.",
      },
      {
        title: "Multilingual International Workspace",
        description:
          "Operate seamlessly across US and Latin American teams with full English, Spanish, and Portuguese support.",
      },
    ],
  },
  pricing: {
    eyebrow: "SUBSCRIPTION PLANS",
    title: "Predictable monthly plans built for growing revenue teams.",
    subtitle:
      "Start with 3 days free. Choose Monthly, Annual with 16% off, or 24-month with 20% off.",
    billingCycle: "/ month",
    recommendedBadge: "Recommended",
    pricePendingLabel: "Custom / Pending Configuration",
    pricePendingSub: "Configure Stripe Price ID in catalog",
    ctaSelect: "Get Started",
    ctaUnavailable: "Configure Price ID",
    limitsTitle: "Plan Limits",
    usersLabel: "Team members",
    leadsLabel: "Leads / month",
    aiCreditsLabel: "AI credits / mo",
    automationsLabel: "Automations",
    supportLabel: "Support",
    included: "Included",
    notIncluded: "Core only",
    supportLevels: {
      standard: "Standard email",
      priority: "Priority queue",
      dedicated: "Dedicated onboarding",
    },
    plans: {
      starter: {
        name: "START",
        description: "Your first AI sales assistant. It answers leads while you sleep.",
        features: [
          "AI answers every new lead on WhatsApp, day and night",
          "Understands text, voice notes, images and PDFs",
          "Lead score (hot, warm, cold) and intent summary",
          "One shared inbox for the whole team",
          "Sales pipeline with drag-and-drop stages",
          "One-click handoff to a human, with full chat history",
          "Teach the AI your business with FAQs and documents",
          "Google sign-in and an isolated workspace",
          "Standard support (reply within 1 business day)",
        ],
      },
      professional: {
        name: "PROFESSIONAL",
        description: "Everything in Start, plus automation that moves leads forward without you.",
        features: [
          "Everything in Start",
          "Automated qualification flows: the AI asks, scores and routes",
          "Multiple pipelines and custom stages",
          "Business-hours rules: AI after hours, your team by day",
          "AI Assistant for your CRM: ask \"who needs attention today?\" and get suggestions to improve your funnel",
          "Roles and permissions for up to 15 teammates",
          "Weekly performance report (leads, response time, conversion)",
          "Priority support (first response within 4 business hours)",
        ],
      },
      business: {
        name: "BUSINESS",
        description: "Everything in Professional, built for large teams and multiple regions.",
        features: [
          "Everything in Professional",
          "Capacity for 6,000 leads, 50 seats and 15,000 AI credits per month",
          "Multilingual AI for multi-region operations",
          "Audit trail: who did what, and when",
          "Advanced team governance and custom reports (CSV/JSON export)",
          "Dedicated onboarding with a specialist",
          "Priority SLA (critical issues: first response within 1 business hour)",
          "Help with security questionnaires and data processing agreements (DPA)",
        ],
      },
    },
  },
  faq: {
    eyebrow: "FREQUENTLY ASKED QUESTIONS",
    title: "Clear answers before you subscribe.",
    items: [
      {
        question: "What is FLOWIK CRM?",
        answer:
          "FLOWIK CRM is an AI-powered customer relationship management platform by FLOWIK, designed to help businesses capture, organize, qualify, and convert leads with intelligent automation.",
      },
      {
        question: "How does AI lead qualification work?",
        answer:
          "When a new lead enters your workspace, FLOWIK CRM analyzes available context and signals to assign a qualification score, classify intent, summarize key details, and suggest the next best sales action.",
      },
      {
        question: "How does billing work?",
        answer:
          "FLOWIK CRM includes a 3-day free trial via Stripe Checkout, followed by automatic Annual, Monthly, or 24-month recurring billing in USD, EUR, or BRL.",
      },
      {
        question: "Can I cancel my subscription?",
        answer:
          "Yes. Organization owners and billing admins can cancel or manage their subscription at any time through the integrated Stripe Customer Portal inside the Billing section.",
      },
      {
        question: "Is my business data secure?",
        answer:
          "Yes. FLOWIK CRM enforces multi-tenant organization isolation using PostgreSQL Row Level Security (RLS), server-side subscription verification, and Google OAuth authentication via Supabase Auth.",
      },
      {
        question: "Can multiple employees access the CRM?",
        answer:
          "Yes. You can add team members to your organization up to your plan's user limit, with Owner, Admin, and Member roles.",
      },
      {
        question: "Which languages are supported?",
        answer:
          "FLOWIK CRM natively supports English, Spanish, and Portuguese (Brazil) across the marketing site, onboarding, CRM dashboard, billing screens, and transactional notifications.",
      },
      {
        question: "How do I change my subscription?",
        answer:
          "You can upgrade, update payment methods, view invoices, and manage your plan directly from the Billing page via the Stripe Customer Portal.",
      },
    ],
  },
  finalCta: {
    title: "Ready to turn every inbound lead into a structured opportunity?",
    subtitle:
      "Select a plan, authenticate with your Google account, and launch your FLOWIK CRM organization in minutes.",
    primaryCta: "Choose Your Plan",
    secondaryCta: "Sign In",
  },
  footer: {
    tagline: "AI-powered lead qualification and revenue automation by FLOWIK.",
    productTitle: "Product",
    companyTitle: "Company",
    legalTitle: "Legal",
    privacy: "Privacy Policy",
    terms: "Terms of Service",
    contact: "Contact",
    companyName: "FLOWIK",
    rights: "All rights reserved.",
  },
  auth: {
    loginTitle: "Sign in to FLOWIK CRM",
    loginSubtitle: "Access your organization workspace with your Google account.",
    registerTitle: "Create your FLOWIK CRM account",
    registerSubtitle: "Authenticate with Google to continue to subscription checkout.",
    continueWithGoogle: "Continue with Google",
    selectedPlanBanner: "Selected plan:",
    noPlanSelected: "No plan selected yet. You can choose a plan after signing in.",
    oauthErrorTitle: "Authentication could not be completed",
    oauthErrorBody: "The Google sign-in flow was interrupted or canceled. Please try again.",
    sessionExpired: "Your session has expired. Please sign in again.",
    switchToRegister: "New to FLOWIK CRM? Create an account",
    switchToLogin: "Already have an account? Sign in",
    securityNote: "Secured by Supabase Auth & Google OAuth 2.0",
  },
  onboarding: {
    title: "Set up your FLOWIK CRM organization",
    subtitle: "Your subscription is active. Complete these steps to initialize your workspace.",
    stepLabel: "Step",
    ofLabel: "of",
    steps: {
      orgName: {
        title: "Organization Identity",
        description: "Name the company or team workspace you are setting up.",
        fieldLabel: "Organization Name",
        placeholder: "e.g. Acme Revenue Corp",
      },
      segment: {
        title: "Business Segment",
        description: "Select the primary industry or commercial model of your team.",
        options: [
          "B2B SaaS & Technology",
          "Agency & Professional Services",
          "Real Estate & Construction",
          "Financial & Insurance Services",
          "Healthcare & Clinics",
          "E-commerce & Retail",
          "Education & EdTech",
          "Other",
        ],
      },
      teamSize: {
        title: "Sales Team Size",
        description: "Help us configure initial pipeline and role defaults.",
        options: ["1–5 members", "6–15 members", "16–50 members", "51+ members"],
      },
      crmSetup: {
        title: "Initial CRM Configuration",
        description: "We will provision your default sales pipeline and qualification workflow.",
        pipelineLabel: "Default Pipeline Name",
        pipelinePlaceholder: "Main Sales Pipeline",
      },
    },
    back: "Back",
    continue: "Save & Continue",
    finish: "Launch CRM Workspace",
    saving: "Provisioning workspace...",
  },
  app: {
    sidebar: {
      dashboard: "Dashboard",
      leads: "Leads",
      pipeline: "Pipeline",
      activities: "Activities",
      billing: "Billing",
      settings: "Settings",
      signOut: "Sign Out",
    },
    accessGate: {
      checkoutRequiredTitle: "Complete your subscription to unlock FLOWIK CRM",
      checkoutRequiredBody:
        "Your account is authenticated, but an active monthly subscription is required before accessing the CRM workspace.",
      billingRecoveryTitle: "Your subscription requires attention",
      billingRecoveryBody:
        "Access to CRM features is currently paused due to billing status. Update your payment method or reactivate your plan to restore access.",
      proceedToCheckout: "Proceed to Stripe Checkout",
      openBillingPortal: "Open Billing Portal",
      choosePlan: "Select a Plan",
    },
    dashboard: {
      title: "Revenue Overview",
      subtitle: "Real-time snapshot of your organization's leads, pipeline, and AI qualification usage.",
      totalLeads: "Total Leads",
      qualifiedLeads: "Qualified Leads",
      pipelineValue: "Pipeline Value",
      aiCreditsUsed: "AI Credits Used",
      recentLeads: "Recent Leads",
      recentActivities: "Recent Activities",
      addLead: "Add Lead",
      noLeads: "No leads captured yet. Add your first lead to start qualifying.",
      noActivities: "No activities logged yet.",
    },
    leads: {
      title: "Leads",
      subtitle: "Capture, qualify, and manage incoming commercial opportunities.",
      addLead: "New Lead",
      searchPlaceholder: "Search leads by name or email...",
      columns: {
        name: "Lead",
        source: "Source",
        status: "Status",
        score: "AI Score",
        created: "Created",
      },
      form: {
        name: "Full Name",
        email: "Email Address",
        phone: "Phone",
        source: "Lead Source",
        create: "Create & Score Lead",
        cancel: "Cancel",
      },
    },
    pipeline: {
      title: "Sales Pipeline",
      subtitle: "Track deals across qualification, proposal, and closing stages.",
      addDeal: "New Deal",
      stages: {
        qualification: "Qualification",
        discovery: "Discovery",
        proposal: "Proposal",
        negotiation: "Negotiation",
        closed_won: "Closed Won",
      },
    },
    activities: {
      title: "Sales Activities",
      subtitle: "Chronological log of WhatsApp conversations, emails, AI qualifications, and follow-ups.",
      logActivity: "Log Activity",
      placeholder: "Describe the follow-up or conversation note...",
    },
    billing: {
      title: "Subscription & Billing",
      subtitle: "Manage your monthly FLOWIK CRM plan, payment methods, and invoices.",
      currentPlan: "Current Plan",
      status: "Subscription Status",
      periodEnd: "Current Period Ends",
      managePortal: "Manage in Stripe Customer Portal",
      upgradePlan: "Change Plan",
      noSubscription: "No active subscription found.",
      statuses: {
        pending: "Pending Payment",
        trialing: "3-Day Free Trial",
        incomplete: "Incomplete Checkout",
        active: "Active",
        past_due: "Past Due",
        paused: "Paused",
        canceled: "Canceled",
        unpaid: "Unpaid",
        incomplete_expired: "Expired",
      },
    },
    settings: {
      title: "Organization Settings",
      subtitle: "Manage workspace details, language preference, and team roles.",
      orgName: "Organization Name",
      segment: "Business Segment",
      language: "Preferred Language",
      save: "Save Changes",
      saved: "Settings updated.",
    },
  },
  legal: {
    privacyTitle: "Privacy Policy",
    termsTitle: "Terms of Service",
    lastUpdated: "Last updated: December 2026",
  },
  omnichannel: {
    eyebrow: "AI OMNICHANNEL CORE",
    title: "Every channel. One shared AI memory. Zero lost context.",
    subtitle:
      "WhatsApp, Instagram Direct, Facebook Messenger, Email, and Google Business Profile all feed into one unified inbox, complete contact history, and seamless human handoff.",
    sharedContextLabel: "Shared AI Context & Unified History",
    handoffBadge: "Hybrid AI → Human Handoff",
    channels: [
      {
        id: "whatsapp",
        name: "WhatsApp",
        tag: "Automated Messaging",
        incoming: "Hi! We have 25 sales reps and need to automate our lead qualification.",
        aiReply: "Got it — I've noted your 25-seat team. Would you like a tailored architecture walkthrough today?",
        contextNote: "Matched prior email thread • Score updated to 91/100",
      },
      {
        id: "instagram",
        name: "Instagram Direct",
        tag: "Social DM",
        incoming: "Saw your live on Instagram. Does your AI answer comments and send the offer link via DM?",
        aiReply: "Yes! Our AI detects your keyword in comments or lives, sends the Direct automatically, and syncs inside the Inbox.",
        contextNote: "Linked to Instagram campaign • Tagged: AI-Voice-Interest",
      },
      {
        id: "messenger",
        name: "Facebook Messenger",
        tag: "Meta Inbox",
        incoming: "Do you support Portuguese and Spanish for LATAM teams?",
        aiReply: "Yes, FLOWIK CRM natively supports English, Spanish, and Portuguese across workspaces and AI agents.",
        contextNote: "Assigned to LATAM Queue • MQL → SQL",
      },
      {
        id: "sms",
        name: "SMS",
        tag: "Twilio Carrier",
        incoming: "Confirming our demo slot for 3 PM EST.",
        aiReply: "Confirmed! Your calendar invite and prep summary have been sent.",
        contextNote: "Opt-in verified • Activity logged to timeline",
      },
      {
        id: "email",
        name: "E-mail",
        tag: "Resend Sync",
        incoming: "Following up on pricing for our multi-region commercial team.",
        aiReply: "Sharing our Professional and Business plan breakdown along with your team seat summary.",
        contextNote: "Thread unified with WhatsApp history",
      },
      {
        id: "voice",
        name: "Google Business Profile",
        tag: "Reviews & Reputation",
        incoming: "New 5-star review posted on your business listing.",
        aiReply: "Personalized reply published citing the reviewer's name and building trust.",
        contextNote: "Synced in CRM • Manual approval or automatic",
      },
    ],
  },
  platformModules: {
    eyebrow: "ALL-IN-ONE ARCHITECTURE",
    title: "Everything your operation needs. In one intelligent platform.",
    subtitle:
      "A unified operating system connecting support, sales, post-sale, automation, and real-time analytics.",
    modules: [
      {
        id: "omnichannel",
        title: "Multichannel Inbox",
        tagline: "WhatsApp, Instagram, Facebook & Email in one place.",
        items: [
          "WhatsApp (2, 7 or 25 numbers), Instagram Direct & Facebook Messenger",
          "Custom-domain email (Resend) with AI daily digest",
          "Unified history with audio, images & PDFs",
          "Smooth AI-to-human handoff inside Activities",
        ],
      },
      {
        id: "ai-agents",
        title: "24/7 AI Agents",
        tagline: "Intelligent agents that answer and qualify leads.",
        items: [
          "Custom prompt, FAQ, objections, products, skills & hours",
          "Configurable split messages and response delay",
          "Automatic scoring (cold, warm, hot) and summaries",
          "Conflict-free Google Calendar booking",
        ],
      },
      {
        id: "lead-management",
        title: "Offers & Neural Funnel",
        tagline: "Real-time Meta Ads attribution through closed sale.",
        items: [
          "1-click active Meta Ads campaign sync",
          "Automatic Pixel & CAPI provisioning",
          "Live neural timeline with advance & drop-off metrics",
          "Kanban pipeline and AI funnel rules",
        ],
      },
      {
        id: "automation",
        title: "Follow-Up & Automations",
        tagline: "Active post-sale, social triggers & reminders.",
        items: [
          "Automatic 24h and 48h AI follow-up",
          "Comments, Lives & New Followers (IG & FB)",
          "Meeting reminders & birthday outreach",
          "Visual flows, webhooks & configurable invoicing",
        ],
      },
      {
        id: "ai-voice",
        title: "Flowy AI Copilot",
        tagline: "Voice and text AI assistant inside your CRM.",
        items: [
          "Voice recording transcription or text commands",
          "Builds flows and updates agents with your approval",
          "Daily diagnostics on leads and funnel bottlenecks",
          "Clear weekly plan quotas with saved history",
        ],
      },
      {
        id: "analytics",
        title: "Commercial BI & Security",
        tagline: "Real ROI, team performance & RLS isolation.",
        items: [
          "Business hours vs after-hours demand charts",
          "ROI tracking & per-member team performance",
          "Role permissions & WhatsApp number routing",
          "Strict PostgreSQL RLS isolation & audit trail",
        ],
      },
    ],
  },
  integrations: {
    eyebrow: "CONNECTED INFRASTRUCTURE",
    title: "Connected to the channels, calendars, and ads platforms you already use.",
    items: [
      { name: "WhatsApp", role: "WAHA & External APIs" },
      { name: "Meta Ads", role: "Instagram, Facebook & Pixel" },
      { name: "Google Calendar", role: "Smart Scheduling" },
      { name: "Google Sheets", role: "Live Tables & Data" },
      { name: "Google Business", role: "AI Review Replies" },
      { name: "Resend", role: "Custom Email Marketing" },
      { name: "Stripe", role: "Billing & Subscriptions" },
    ],
  },
} as const;

type DeepWiden<T> = T extends string
  ? string
  : T extends number
  ? number
  : T extends boolean
  ? boolean
  : T extends readonly (infer U)[]
  ? readonly DeepWiden<U>[]
  : T extends object
  ? { readonly [K in keyof T]: DeepWiden<T[K]> }
  : T;

export type Dictionary = DeepWiden<typeof en>;
