"use client";

import React, { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { useI18n } from "@/i18n/provider";

type BlogCategory = "ai" | "engagement" | "cases" | "updates";

interface BlogPost {
  id: string;
  category: BlogCategory;
  title: string;
  excerpt: string;
  body: string;
  author: string;
  initials: string;
  date: string;
  cover: string;
}

export function BlogPageView() {
  const { locale } = useI18n();
  const [selectedCategory, setSelectedCategory] = useState<BlogCategory | "all">("all");
  const [activePost, setActivePost] = useState<BlogPost | null>(null);

  const copy =
    locale === "pt-BR"
      ? {
          titleLine1: "Fique à Frente com Insights de IA &",
          titleLine2: "Tendências de Engajamento Comercial",
          subtitle:
            "Explore as últimas inovações, estratégias e boas práticas em qualificação de leads e atendimento omnichannel com IA.",
          categories: [
            { id: "ai" as BlogCategory, label: "IA & Automação" },
            { id: "engagement" as BlogCategory, label: "Engajamento Comercial" },
            { id: "cases" as BlogCategory, label: "Estudos de Caso" },
            { id: "updates" as BlogCategory, label: "Atualizações do Produto" },
          ],
          showAll: "Ver todos os artigos",
          readMoreCta: "Testar na plataforma",
          posts: [
            {
              id: "1",
              category: "ai" as BlogCategory,
              title: "Como a IA está revolucionando a triagem e o atendimento comercial",
              excerpt:
                "Equipes comerciais modernas respondem em segundos com pontuação automática de intenção e roteamento inteligente.",
              body: "A velocidade no primeiro atendimento define a conversão B2B. Com o FLOWIK CRM, cada mensagem recebida no WhatsApp, Instagram ou formulário é analisada em menos de 5 segundos, recebendo um score de intenção de 0 a 100 e resumo estruturado para o time de vendas.",
              author: "Rafael Mendes",
              initials: "RM",
              date: "Dez 10, 2026",
              cover: "/images/blog-1.png",
            },
            {
              id: "2",
              category: "engagement" as BlogCategory,
              title: "O futuro do relacionamento omnichannel com memória compartilhada",
              excerpt:
                "Unifique WhatsApp, Instagram, SMS e Voz IA sem perder o contexto da conversa.",
              body: "Clientes alternam entre canais naturalmente. A memória unificada do FLOWIK garante que o agente de IA e os vendedores enxerguem exatamente o mesmo histórico, tags e próximo passo recomendado em qualquer ponto de contato.",
              author: "Alice Souza",
              initials: "AS",
              date: "Dez 04, 2026",
              cover: "/images/blog-2.png",
            },
            {
              id: "3",
              category: "engagement" as BlogCategory,
              title: "Como agentes de voz IA elevam a retenção e agendamentos",
              excerpt:
                "Chamadas autônomas 24/7 com transcrição em tempo real direto no card do lead.",
              body: "Integrado com Vapi e Twilio, o módulo de Voz IA qualifica leads fora do horário comercial, transcreve ligações automaticamente e agenda reuniões diretamente no funil da equipe responsável.",
              author: "Lucas Ferreira",
              initials: "LF",
              date: "Nov 28, 2026",
              cover: "/images/blog-3.svg",
            },
            {
              id: "4",
              category: "cases" as BlogCategory,
              title: "Acelerando vendas com integrações n8n, webhooks e CRM",
              excerpt:
                "Conecte fluxos externos ao pipeline com isolamento multi-tenant PostgreSQL RLS.",
              body: "Operações B2B conectam formulários, n8n e gateways de pagamento em minutos via API segura. Cada tenant opera em ambiente isolado por Row Level Security no PostgreSQL.",
              author: "Mariana Rocha",
              initials: "MR",
              date: "Nov 21, 2026",
              cover: "/images/blog-4.png",
            },
            {
              id: "5",
              category: "cases" as BlogCategory,
              title: "O papel da telemetria de funil no crescimento previsível",
              excerpt:
                "Acompanhe taxas de conversão, SLA e consumo de créditos de IA em tempo real.",
              body: "Líderes comerciais precisam de visibilidade clara sem planilhas manuais. O FLOWIK consolida métricas por estágio, origem do lead e alertas de consumo em 70%, 85% e 100%.",
              author: "Rafael Mendes",
              initials: "RM",
              date: "Nov 14, 2026",
              cover: "/images/blog-5.png",
            },
            {
              id: "6",
              category: "updates" as BlogCategory,
              title: "OS Intelligence: seu copiloto comercial direto dentro do CRM",
              excerpt:
                "Peça resumos de funil, follow-ups e próximos passos sem sair da operação.",
              body: "Com o OS Intelligence integrado aos dados do workspace via RLS, sua equipe consulta oportunidades travadas, cria rascunhos de follow-up e prioriza leads quentes em linguagem natural.",
              author: "Alice Souza",
              initials: "AS",
              date: "Nov 05, 2026",
              cover: "/images/blog-6.svg",
            },
          ],
        }
      : locale === "es"
      ? {
          titleLine1: "Mantente al Día con Insights de IA y",
          titleLine2: "Tendencias de Relación con Clientes",
          subtitle:
            "Explora las últimas innovaciones, estrategias y mejores prácticas en calificación de leads y automatización omnicanal.",
          categories: [
            { id: "ai" as BlogCategory, label: "IA & Automatización" },
            { id: "engagement" as BlogCategory, label: "Relación con Clientes" },
            { id: "cases" as BlogCategory, label: "Casos de Estudio" },
            { id: "updates" as BlogCategory, label: "Novedades del Producto" },
          ],
          showAll: "Ver todos los artículos",
          readMoreCta: "Explorar plataforma",
          posts: [
            {
              id: "1",
              category: "ai" as BlogCategory,
              title: "Cómo la IA está revolucionando la atención y calificación comercial",
              excerpt:
                "Equipos comerciales responden en segundos con puntuación automática de intención.",
              body: "La velocidad de respuesta define la conversión B2B. Con FLOWIK CRM, cada mensaje entrante se analiza en menos de 5 segundos con puntaje y próximo paso sugerido.",
              author: "Rafael Mendes",
              initials: "RM",
              date: "Dic 10, 2026",
              cover: "/images/blog-1.png",
            },
            {
              id: "2",
              category: "engagement" as BlogCategory,
              title: "El futuro del CRM omnicanal con memoria compartida de IA",
              excerpt:
                "Unifica WhatsApp, Instagram, SMS y Voz IA sin perder el contexto del comprador.",
              body: "La memoria unificada de FLOWIK asegura que tu agente de IA y tus vendedores compartan exactamente el mismo historial y etiquetas en todo momento.",
              author: "Alice Souza",
              initials: "AS",
              date: "Dic 04, 2026",
              cover: "/images/blog-2.png",
            },
            {
              id: "3",
              category: "engagement" as BlogCategory,
              title: "Cómo los agentes de voz IA mejoran la retención y reservas",
              excerpt:
                "Llamadas autónomas 24/7 con transcripción instantánea dentro del contacto.",
              body: "Conectado a Vapi y Twilio, el módulo de Voz IA califica prospectos fuera de horario y registra resúmenes automáticos en el embudo.",
              author: "Lucas Ferreira",
              initials: "LF",
              date: "Nov 28, 2026",
              cover: "/images/blog-3.svg",
            },
            {
              id: "4",
              category: "cases" as BlogCategory,
              title: "Impulsando ventas con integraciones n8n, webhooks y CRM",
              excerpt:
                "Conecta flujos externos al pipeline con aislamiento PostgreSQL RLS.",
              body: "Equipos B2B conectan formularios y automatizaciones n8n en minutos manteniendo aislamiento estricto por organización mediante Row Level Security.",
              author: "Mariana Rocha",
              initials: "MR",
              date: "Nov 21, 2026",
              cover: "/images/blog-4.png",
            },
            {
              id: "5",
              category: "cases" as BlogCategory,
              title: "El papel de la analítica en tiempo real para escalar ingresos",
              excerpt:
                "Supervisa conversión por etapa, SLA y consumo de créditos IA sin hojas de cálculo.",
              body: "FLOWIK centraliza métricas comerciales en vivo y emite alertas tempranas de consumo al 70%, 85% y 100%.",
              author: "Rafael Mendes",
              initials: "RM",
              date: "Nov 14, 2026",
              cover: "/images/blog-5.png",
            },
            {
              id: "6",
              category: "updates" as BlogCategory,
              title: "OS Intelligence: tu copiloto comercial integrado al CRM",
              excerpt:
                "Consulta oportunidades clave y redacta seguimientos dentro del workspace.",
              body: "OS Intelligence accede de forma segura al contexto de tu organización para resumir negocios, redactar mensajes y priorizar leads calificados.",
              author: "Alice Souza",
              initials: "AS",
              date: "Nov 05, 2026",
              cover: "/images/blog-6.svg",
            },
          ],
        }
      : {
          titleLine1: "Stay Ahead with AI Insights &",
          titleLine2: "Customer Engagement Trends",
          subtitle:
            "Explore the latest innovations, strategies, and best practices in AI-powered customer engagement.",
          categories: [
            { id: "ai" as BlogCategory, label: "AI & Automation" },
            { id: "engagement" as BlogCategory, label: "Customer Engagement" },
            { id: "cases" as BlogCategory, label: "Case Studies" },
            { id: "updates" as BlogCategory, label: "Product Updates" },
          ],
          showAll: "All articles",
          readMoreCta: "Explore platform",
          posts: [
            {
              id: "1",
              category: "ai" as BlogCategory,
              title: "How AI is Revolutionizing Customer Support & Lead Triage",
              excerpt:
                "Modern revenue teams respond in seconds using automated intent scoring and routing.",
              body: "Speed-to-lead defines B2B conversion. With FLOWIK CRM, every inbound message from WhatsApp, Instagram, or web forms is scored from 0 to 100 in under 5 seconds with a structured brief for account executives.",
              author: "Rafael Mendes",
              initials: "RM",
              date: "Dec 10, 2026",
              cover: "/images/blog-1.png",
            },
            {
              id: "2",
              category: "engagement" as BlogCategory,
              title: "The Future of Customer Engagement with Unified AI Memory",
              excerpt:
                "Unite WhatsApp, Instagram, SMS, and AI Voice without losing buyer context.",
              body: "Buyers switch channels fluidly. FLOWIK's shared AI memory ensures every agent and sales rep sees the exact same conversation timeline, tags, and next-step recommendation.",
              author: "Alice Souza",
              initials: "AS",
              date: "Dec 04, 2026",
              cover: "/images/blog-2.png",
            },
            {
              id: "3",
              category: "engagement" as BlogCategory,
              title: "How AI-Powered Voice Agents Improve Retention & Bookings",
              excerpt:
                "Autonomous 24/7 calls with real-time transcripts inside every lead card.",
              body: "Powered by Vapi and Twilio integrations, FLOWIK Voice AI qualifies inbound prospects around the clock, logs structured call summaries, and hands off hot buyers seamlessly.",
              author: "Lucas Ferreira",
              initials: "LF",
              date: "Nov 28, 2026",
              cover: "/images/blog-3.svg",
            },
            {
              id: "4",
              category: "cases" as BlogCategory,
              title: "Boosting Sales with AI-Driven CRM & n8n Integrations",
              excerpt:
                "Connect external workflows directly to your pipeline with PostgreSQL RLS isolation.",
              body: "Revenue teams connect forms, n8n automations, and Stripe webhooks in minutes while enforcing strict tenant data boundaries at the PostgreSQL layer.",
              author: "Mariana Rocha",
              initials: "MR",
              date: "Nov 21, 2026",
              cover: "/images/blog-4.png",
            },
            {
              id: "5",
              category: "cases" as BlogCategory,
              title: "The Role of Predictive Pipeline Analytics in Business Growth",
              excerpt:
                "Track stage conversion velocity, SLA targets, and AI credit usage in real time.",
              body: "Commercial leaders replace manual spreadsheets with live stage metrics, conversion velocity tracking, and proactive usage alerts at 70%, 85%, and 100%.",
              author: "Rafael Mendes",
              initials: "RM",
              date: "Nov 14, 2026",
              cover: "/images/blog-5.png",
            },
            {
              id: "6",
              category: "updates" as BlogCategory,
              title: "OS Intelligence: Your Commercial Co-Pilot Inside the CRM",
              excerpt:
                "Request funnel summaries, stalled deal alerts, and tailored follow-ups.",
              body: "Built natively into the CRM workspace, OS Intelligence queries your isolated tenant records to summarize pipeline health and draft personalized buyer follow-ups.",
              author: "Alice Souza",
              initials: "AS",
              date: "Nov 05, 2026",
              cover: "/images/blog-6.svg",
            },
          ],
        };

  const filteredPosts = useMemo(() => {
    if (selectedCategory === "all") return copy.posts;
    return copy.posts.filter((p) => p.category === selectedCategory);
  }, [copy.posts, selectedCategory]);

  return (
    <div className="bg-[#060609] chemicly-spotlight relative overflow-hidden min-h-[85vh]">
      <div className="absolute inset-0 chemicly-starfield pointer-events-none" />
      <div className="absolute inset-x-0 top-10 h-[340px] chemicly-dot-halo pointer-events-none" />

      <div className="relative mx-auto max-w-6xl px-4 sm:px-6 pt-32 sm:pt-36 pb-24">
        {/* Centered Header */}
        <div className="mx-auto max-w-2xl text-center mb-16">
          <h1 className="text-3xl sm:text-5xl font-semibold tracking-[-0.03em] text-white leading-[1.12]">
            <span className="block">{copy.titleLine1}</span>
            <span className="block">{copy.titleLine2}</span>
          </h1>
          <p className="mt-4 text-sm text-zinc-400 leading-relaxed max-w-lg mx-auto">
            {copy.subtitle}
          </p>
        </div>

        {/* 2-Column Body: Horizontal Pills on Mobile/Tablet + Sidebar Categories on Desktop */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          <aside className="lg:col-span-3 flex lg:flex-col gap-2 lg:gap-1.5 overflow-x-auto pb-2 lg:pb-0">
            {copy.categories.map((cat, idx) => {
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
                {copy.showAll}
              </button>
            )}
          </aside>

          <div className="lg:col-span-9 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-10">
            {filteredPosts.map((post) => (
              <article
                key={post.id}
                onClick={() => setActivePost(post)}
                className="group cursor-pointer space-y-3.5"
              >
                <div className="aspect-[16/10] w-full rounded-xl overflow-hidden border border-white/[0.08] bg-[#0E0E13]">
                  <img
                    src={post.cover}
                    alt={post.title}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                  />
                </div>

                <div className="flex items-center gap-2.5 text-[11px] text-zinc-400">
                  <div className="w-6 h-6 rounded-full bg-[#18181F] border border-white/15 flex items-center justify-center text-[9px] font-semibold text-white shrink-0">
                    {post.initials}
                  </div>
                  <span className="font-medium text-zinc-200">{post.author}</span>
                  <span className="text-zinc-600">•</span>
                  <span className="text-zinc-500">{post.date}</span>
                </div>

                <h2 className="text-base font-semibold text-white leading-snug group-hover:text-[#C4B5FD] transition-colors">
                  {post.title}
                </h2>
              </article>
            ))}
          </div>
        </div>
      </div>

      {/* Article Reader Modal */}
      <AnimatePresence>
        {activePost && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setActivePost(null)}
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="max-w-lg w-full rounded-2xl border border-white/[0.14] bg-[#0E0E13] overflow-hidden shadow-2xl"
            >
              <div className="aspect-[16/9] w-full overflow-hidden bg-[#060609] relative">
                <img
                  src={activePost.cover}
                  alt={activePost.title}
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => setActivePost(null)}
                  aria-label="Close article"
                  className="absolute top-3 right-3 p-1.5 rounded-lg bg-black/60 border border-white/15 text-white hover:bg-black/80 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-6 space-y-4">
                <div className="flex items-center gap-2 text-xs text-zinc-400">
                  <span className="font-medium text-white">{activePost.author}</span>
                  <span>•</span>
                  <span>{activePost.date}</span>
                </div>
                <h3 className="text-xl font-semibold text-white leading-snug">
                  {activePost.title}
                </h3>
                <p className="text-sm text-zinc-300 leading-relaxed">{activePost.body}</p>
                <div className="pt-2 flex justify-end">
                  <Link
                    href="/features"
                    onClick={() => setActivePost(null)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white hover:bg-zinc-200 px-4 py-2 text-xs font-semibold text-[#09090B]"
                  >
                    <span>{copy.readMoreCta}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
