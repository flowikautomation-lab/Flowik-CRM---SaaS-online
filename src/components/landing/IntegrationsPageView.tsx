"use client";

import React, { useMemo, useState } from "react";
import {
  Search,
  MessageSquare,
  PhoneCall,
  Mail,
  Workflow,
  Database,
  CreditCard,
  Webhook,
  Sparkles,
  Bot,
  MessageCircle,
  GitBranch,
  Layers,
  ShieldCheck,
  Calendar,
  ShoppingBag,
} from "lucide-react";
import { useI18n } from "@/i18n/provider";

type CategoryId = "crm" | "marketing" | "project" | "support" | "ecommerce";

interface IntegrationItem {
  name: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface IntegrationGroup {
  id: CategoryId;
  title: string;
  description: string;
  items: IntegrationItem[];
}

const INTEGRATION_GROUPS: IntegrationGroup[] = [
  {
    id: "crm",
    title: "CRM & Sales",
    description:
      "Manage customer relationships seamlessly with AI-powered automation, ensuring better lead tracking and sales conversion.",
    items: [
      {
        name: "WhatsApp WAHA",
        description: "Pair WhatsApp sessions via QR Code with strict multi-tenant isolation and instant Inbox sync.",
        icon: MessageSquare,
      },
      {
        name: "Meta Omnichannel",
        description: "Effortlessly capture Instagram DMs and Messenger threads directly into your CRM lead queue.",
        icon: MessageCircle,
      },
      {
        name: "Twilio SMS & Voice",
        description: "All-in-one programmable SMS follow-ups and outbound voice triggers connected to deal stages.",
        icon: PhoneCall,
      },
    ],
  },
  {
    id: "marketing",
    title: "Marketing & Automation",
    description:
      "Enhance your marketing campaigns with personalized content delivery, webhook triggers, and analytics.",
    items: [
      {
        name: "n8n Workflows",
        description: "Automate inbound capture and multi-step orchestration across external SaaS tools and APIs.",
        icon: Workflow,
      },
      {
        name: "Resend Email",
        description: "Deliver transactional confirmations and automated follow-up cadences straight from the pipeline.",
        icon: Mail,
      },
      {
        name: "Webhooks REST API",
        description: "Connect landing pages, lead forms, and custom backend events in real time with HMAC security.",
        icon: Webhook,
      },
    ],
  },
  {
    id: "project",
    title: "Project Management",
    description:
      "Streamline commercial handoffs and enhance team collaboration with real-time updates and scheduling.",
    items: [
      {
        name: "Agenda & Scheduling",
        description: "Organize demos, set deadlines, and sync qualified calendar appointments in one platform.",
        icon: Calendar,
      },
      {
        name: "Sales Pipelines",
        description: "Use visual Kanban stages, tags, and automated routing to move leads from MQL to Closed Won.",
        icon: GitBranch,
      },
      {
        name: "Product Catalog",
        description: "Attach structured products, pricing tiers, and commercial proposals directly to active deals.",
        icon: Layers,
      },
    ],
  },
  {
    id: "support",
    title: "Customer Support",
    description:
      "Deliver top-notch service with multi-channel AI agents and seamless human handoffs for faster resolution.",
    items: [
      {
        name: "OS Intelligence",
        description: "Commercial LLM co-pilot supporting OpenAI, Gemini, and Anthropic with tool-calling inside CRM.",
        icon: Sparkles,
      },
      {
        name: "Vapi AI Voice",
        description: "Autonomous 24/7 AI voice agents with live transcripts, call summaries, and instant escalation.",
        icon: PhoneCall,
      },
      {
        name: "AI Support Routers",
        description: "Route buyers by keyword, schedule, or intent score with custom workspace knowledge bases.",
        icon: Bot,
      },
    ],
  },
  {
    id: "ecommerce",
    title: "E-Commerce & Billing",
    description:
      "Connect payments, multi-tenant infrastructure, and automated subscription gating with enterprise security.",
    items: [
      {
        name: "Stripe Billing",
        description: "Monthly recurring checkout, self-serve Customer Portal, and idempotent webhook subscription sync.",
        icon: CreditCard,
      },
      {
        name: "Supabase RLS",
        description: "PostgreSQL Row Level Security isolating every workspace, contact, and conversation thread.",
        icon: Database,
      },
      {
        name: "Catalog & Checkout",
        description: "Sync storefronts, payment intents, and subscription status directly into lead profiles.",
        icon: ShoppingBag,
      },
    ],
  },
];

export function IntegrationsPageView() {
  const { locale } = useI18n();
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<CategoryId | "all">("all");

  const title =
    locale === "pt-BR"
      ? "Integrações"
      : locale === "es"
      ? "Integraciones"
      : "Integrations";

  const sidebarCategories: Array<{ id: CategoryId; label: string }> = [
    { id: "crm", label: "CRM & Sales" },
    { id: "marketing", label: "Marketing & Automation" },
    { id: "project", label: "Project Management" },
    { id: "support", label: "Customer Support" },
    { id: "ecommerce", label: "E-Commerce Solutions" },
  ];

  const visibleGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    return INTEGRATION_GROUPS.filter((g) => selectedCategory === "all" || g.id === selectedCategory)
      .map((g) => ({
        ...g,
        items: g.items.filter(
          (item) => !q || `${item.name} ${item.description}`.toLowerCase().includes(q)
        ),
      }))
      .filter((g) => g.items.length > 0);
  }, [search, selectedCategory]);

  return (
    <div className="bg-[#060609] chemicly-spotlight relative overflow-hidden min-h-[85vh]">
      <div className="absolute inset-0 chemicly-starfield pointer-events-none" />

      <div className="relative mx-auto max-w-6xl px-4 sm:px-6 pt-32 sm:pt-36 pb-20">
        {/* Top Row: Title + Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-10 border-b border-white/[0.08]">
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-[-0.03em] text-white">
            {title}
          </h1>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search..."
              className="w-full rounded-lg border border-white/[0.10] bg-[#141419] pl-9 pr-3.5 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-[#8B5CF6] focus:outline-none"
            />
          </div>
        </div>

        {/* Body: Responsive Horizontal Category Bar on Mobile/Tablet + Left Sidebar on Desktop */}
        <div className="pt-8 lg:pt-12 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
          <aside className="lg:col-span-3 flex lg:flex-col gap-2 lg:gap-1.5 overflow-x-auto pb-2 lg:pb-0">
            {sidebarCategories.map((cat, idx) => {
              const isActive =
                selectedCategory === cat.id || (selectedCategory === "all" && idx === 0);
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() =>
                    setSelectedCategory((prev) => (prev === cat.id ? "all" : cat.id))
                  }
                  className={`shrink-0 whitespace-nowrap lg:w-full text-left px-3 lg:px-2 py-1.5 rounded-full lg:rounded-none border lg:border-0 text-xs transition-colors cursor-pointer ${
                    isActive
                      ? "text-white font-semibold border-white/25 bg-white/[0.07] lg:bg-transparent"
                      : "text-zinc-400 border-white/[0.08] hover:text-zinc-200"
                  }`}
                >
                  {isActive ? `— ${cat.label}` : cat.label}
                </button>
              );
            })}
            {selectedCategory !== "all" && (
              <button
                type="button"
                onClick={() => setSelectedCategory("all")}
                className="shrink-0 whitespace-nowrap lg:mt-2 px-3 lg:px-2 py-1.5 text-[11px] text-[#C4B5FD] hover:underline cursor-pointer"
              >
                Show all categories
              </button>
            )}
          </aside>

          <div className="lg:col-span-9 space-y-14">
            {visibleGroups.length === 0 ? (
              <div className="rounded-xl border border-white/[0.08] bg-[#0E0E13] p-8 text-center text-xs text-zinc-400">
                <ShieldCheck className="w-5 h-5 mx-auto mb-2 text-zinc-500" />
                No integrations found matching &ldquo;{search}&rdquo;.
              </div>
            ) : (
              visibleGroups.map((group) => (
                <section key={group.id} className="space-y-5">
                  <div>
                    <h2 className="text-base font-semibold text-white">{group.title}</h2>
                    <p className="mt-1 text-xs text-zinc-400">{group.description}</p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      return (
                        <div
                          key={item.name}
                          className="rounded-xl border border-white/[0.08] bg-[#0E0E13] hover:border-white/[0.16] p-5 space-y-3 transition-colors"
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-7 h-7 rounded-md bg-white text-[#09090B] flex items-center justify-center shrink-0">
                              <Icon className="w-3.5 h-3.5" />
                            </div>
                            <h3 className="text-sm font-semibold text-white leading-tight">
                              {item.name}
                            </h3>
                          </div>
                          <p className="text-xs text-zinc-400 leading-relaxed line-clamp-3">
                            {item.description}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
