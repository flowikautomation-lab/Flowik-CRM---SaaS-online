"use client";

import React from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  BarChart3,
  Bot,
  Calendar,
  CheckCircle2,
  FileText,
  Mail,
  MessageSquare,
  Repeat,
  Share2,
  ShieldCheck,
  Sparkles,
  Target,
  Timer,
  TrendingUp,
  Users,
  Zap,
} from "lucide-react";
import { useI18n } from "@/i18n/provider";
import { FlowikIntegrationsShowcase } from "./FlowikIntegrationsShowcase";

interface FeatureBlock {
  eyebrow: string;
  title: string;
  subtitle: string;
  image: string;
  imageAlt: string;
  metricBadge: string;
  items: Array<{ icon: React.ComponentType<{ className?: string }>; label: string }>;
}

export function FeaturesPageView() {
  const { locale } = useI18n();
  const prefersReducedMotion = useReducedMotion();

  const copy =
    locale === "pt-BR"
      ? {
          eyebrow: "FUNCIONALIDADES REAIS DO FLOWIK CRM",
          heroTitle: "Tudo para atender rápido, qualificar leads e escalar vendas com IA",
          heroSub:
            "Conheça cada módulo que já roda dentro do Flowik CRM, sem promessas genéricas, com métricas claras e automação real em WhatsApp, Instagram, Facebook e E-mail.",
          heroPrimaryCta: "Começar com 3 dias grátis",
          heroSecondaryCta: "Ver planos e limites",
          pillars: [
            { icon: Zap, title: "< 5 segundos", desc: "Tempo médio de resposta e qualificação de leads 24h." },
            { icon: MessageSquare, title: "4 canais reais", desc: "WhatsApp, Instagram, Facebook e E-mail unificados." },
            { icon: ShieldCheck, title: "100% RLS isolado", desc: "Dados de cada empresa totalmente protegidos por tenant." },
            { icon: Sparkles, title: "Flowy AI nativo", desc: "Copiloto por texto e voz que age sob sua aprovação." },
          ],
          blocks: [
            {
              eyebrow: "01 · ATENDIMENTO & AGENTES 24/7",
              title: "Inbox Multicanal com Agentes de IA que atendem como sua equipe",
              subtitle:
                "Conecte 2, 7 ou até 25 números de WhatsApp via QR Code (WAHA) junto ao Instagram e Facebook. Cada agente carrega a identidade da sua empresa.",
              image: "/images/features/multichannel-ai-hub.png",
              imageAlt: "Hub Omnichannel com IA conectando WhatsApp, Instagram, Facebook e E-mail",
              metricBadge: "Atendimento 24h · < 5s",
              items: [
                { icon: MessageSquare, label: "Entende texto, áudio, fotos e PDFs em tempo real" },
                { icon: Bot, label: "Base de conhecimento: Empresa, FAQ, Objeções, Produtos e Skills" },
                { icon: Timer, label: "Mensagens picadas e tempo de espera configuráveis por agente" },
                { icon: ShieldCheck, label: "Transbordo inteligente (Activities) com alerta e som no navegador" },
              ],
            },
            {
              eyebrow: "02 · VENDAS & META ADS EM TEMPO REAL",
              title: "Ofertas e Linha do Tempo Neural conectadas ao seu Meta Ads",
              subtitle:
                "Sincronize campanhas ativas com 1 clique, provisione Pixel e API de Conversões (CAPI) automaticamente e veja onde cada visitante avança ou abandona.",
              image: "/images/features/neural-offers-funnel.png",
              imageAlt: "Funil Neural em tempo real conectando anúncios Meta Ads até a venda",
              metricBadge: "Tempo real via WebSockets",
              items: [
                { icon: Target, label: "Rastreamento completo de UTMs, ad_id, campaign_id e fbclid" },
                { icon: Sparkles, label: "Nós interativos com visitantes ao vivo em cada etapa" },
                { icon: TrendingUp, label: "Editor no-code drag-and-drop para múltiplas ofertas e funis" },
                { icon: CheckCircle2, label: "Painel de enriquecimento com público-alvo e criativo do anúncio" },
              ],
            },
            {
              eyebrow: "03 · AUTOMAÇÕES SOCIAIS & E-MAIL MARKETING",
              title: "Transforme comentários, lives e e-mails em oportunidades reais",
              subtitle:
                "Automatize Instagram, Facebook, Google Meu Negócio e seu domínio próprio de e-mail com Resend sem depender de ferramentas soltas.",
              image: "/images/laptop-mockup.png",
              imageAlt: "Interface do Flowik CRM exibindo automações sociais e e-mail",
              metricBadge: "Social + E-mail + Google",
              items: [
                { icon: Share2, label: "Palavra-chave em comentários e lives (IG e FB) → Direct automático" },
                { icon: Users, label: "Automação de boas-vindas para novos seguidores configurável" },
                { icon: Mail, label: "E-mail com domínio próprio (SPF/DKIM/DMARC) e resumo diário por IA" },
                { icon: CheckCircle2, label: "Google Meu Negócio com resposta personalizada às avaliações" },
              ],
            },
            {
              eyebrow: "04 · PÓS-ATENDIMENTO, BI & EQUIPE",
              title: "Follow-Up 24h/48h, Agenda, Nota Fiscal e ROI Comercial",
              subtitle:
                "Acompanhe o desempenho de cada vendedor, automatize o retorno de propostas e meça o retorno financeiro real do Flowik CRM na sua empresa.",
              image: "/images/features/bi-roi-dashboard.png",
              imageAlt: "Painel de Business Intelligence e ROI comercial do Flowik CRM",
              metricBadge: "BI Comercial & ROI real",
              items: [
                { icon: Repeat, label: "Follow-up automático de 24h e 48h com IA + Lembretes e Aniversariantes" },
                { icon: Calendar, label: "Google Calendar sem conflitos + lembrete automático de reuniões" },
                { icon: FileText, label: "Emissão e envio configurável de nota fiscal sob aprovação" },
                { icon: BarChart3, label: "BI com horário comercial vs fora do expediente e cálculo de ROI" },
              ],
            },
          ] as FeatureBlock[],
          matrixTitle: "Resumo mensurável por módulo",
          matrixSub: "Tudo o que já vem integrado e pronto para operar com múltiplos usuários e segurança.",
          matrixHeaders: ["Módulo", "O que entrega", "Impacto esperado", "Disponível em"],
          matrixRows: [
            ["Inbox & WAHA", "WhatsApp (2/7/25 números), IG, FB e áudio", "Resposta em < 5s 24h", "Start+"],
            ["Agentes de IA", "Prompt, FAQ, objeções, produtos, skills e horário", "Qualificação sem fila", "Start+"],
            ["Ofertas & Meta Ads", "Sincronização ativa + Pixel/CAPI + funil neural", "Visibilidade ao vivo", "Start+"],
            ["Automações Sociais", "Comentários, Lives e Novos Seguidores (IG/FB)", "Captura automática", "Professional+"],
            ["E-mail Marketing", "Domínio próprio Resend + Caixa IA + Resumo diário", "Canal próprio ativo", "Professional+"],
            ["Follow-Up 24h/48h", "Reengajamento automático + Lembretes + Nota Fiscal", "Menos vendas paradas", "Professional+"],
            ["BI & Governança", "Performance por membro, ROI e trilha de auditoria", "Escala com controle", "Business"],
          ],
          impactTitle: "Impacto real nas empresas que automatizam com Flowik",
          impactItems: [
            { value: "21x", label: "Mais chance de qualificar leads respondendo em segundos" },
            { value: "24/7", label: "Atendimento fora do expediente, noites e finais de semana" },
            { value: "2 / 7 / 25", label: "Números de WhatsApp roteados por equipe no CRM" },
            { value: "3 / 15 / 50", label: "Usuários com permissões e métricas individuais" },
          ],
        }
      : locale === "es"
      ? {
          eyebrow: "FUNCIONALIDADES REALES DE FLOWIK CRM",
          heroTitle: "Todo para atender rápido, calificar leads y escalar ventas con IA",
          heroSub:
            "Descubre cada módulo que ya opera en Flowik CRM, con métricas claras y automatización real en WhatsApp, Instagram, Facebook y E-mail.",
          heroPrimaryCta: "Empezar con 3 días gratis",
          heroSecondaryCta: "Ver planes y límites",
          pillars: [
            { icon: Zap, title: "< 5 segundos", desc: "Tiempo medio de respuesta y calificación 24/7." },
            { icon: MessageSquare, title: "4 canales reales", desc: "WhatsApp, Instagram, Facebook y E-mail unificados." },
            { icon: ShieldCheck, title: "100% RLS aislado", desc: "Datos protegidos estrictamente por organización." },
            { icon: Sparkles, title: "Flowy AI nativo", desc: "Copiloto por voz y texto bajo tu aprobación." },
          ],
          blocks: [
            {
              eyebrow: "01 · ATENCIÓN Y AGENTES 24/7",
              title: "Inbox Multicanal con Agentes de IA que atienden como tu equipo",
              subtitle:
                "Conecta 2, 7 o hasta 25 números de WhatsApp junto con Instagram y Facebook en un único painel.",
              image: "/images/features/multichannel-ai-hub.png",
              imageAlt: "Hub omnicanal conectando WhatsApp, Instagram, Facebook y E-mail",
              metricBadge: "Atención 24/7 · < 5s",
              items: [
                { icon: MessageSquare, label: "Entiende texto, audio, imágenes y PDFs en vivo" },
                { icon: Bot, label: "Base de conocimiento: Empresa, FAQ, Objeciones, Productos y Skills" },
                { icon: Timer, label: "Mensajes divididos y tiempo de espera configurable" },
                { icon: ShieldCheck, label: "Traspaso inteligente (Activities) con alerta sonora" },
              ],
            },
            {
              eyebrow: "02 · VENTAS Y META ADS EN VIVO",
              title: "Ofertas y Línea de Tiempo Neural conectadas a Meta Ads",
              subtitle:
                "Sincroniza campañas activas en 1 clic, aprovisiona Pixel y CAPI automáticamente y observa cada etapa en tiempo real.",
              image: "/images/features/neural-offers-funnel.png",
              imageAlt: "Embudo neural en tiempo real de Meta Ads",
              metricBadge: "Tiempo real con WebSockets",
              items: [
                { icon: Target, label: "Atribución completa de UTMs, ad_id, campaign_id y fbclid" },
                { icon: Sparkles, label: "Nodos interactivos con visitantes en vivo por etapa" },
                { icon: TrendingUp, label: "Editor visual drag-and-drop para múltiples embudos" },
                { icon: CheckCircle2, label: "Panel con perfil de público objetivo y creativo" },
              ],
            },
            {
              eyebrow: "03 · AUTOMATIZACIONES SOCIALES Y E-MAIL",
              title: "Convierte comentarios, lives y correos en oportunidades",
              subtitle:
                "Automatiza Instagram, Facebook, Google Business Profile y tu dominio propio con Resend.",
              image: "/images/laptop-mockup.png",
              imageAlt: "Interfaz de Flowik CRM",
              metricBadge: "Social + E-mail + Google",
              items: [
                { icon: Share2, label: "Palabras clave en comentarios y lives (IG y FB) → Direct" },
                { icon: Users, label: "Bienvenida automática para nuevos seguidores" },
                { icon: Mail, label: "Dominio propio Resend y resumen diario por IA" },
                { icon: CheckCircle2, label: "Respuestas personalizadas a reseñas de Google" },
              ],
            },
            {
              eyebrow: "04 · POSTVENTA, BI Y EQUIPO",
              title: "Follow-Up 24h/48h, Agenda, Facturación y ROI Comercial",
              subtitle:
                "Mide el rendimiento por asesor, automatiza seguimientos y calcula el retorno de Flowik CRM.",
              image: "/images/features/bi-roi-dashboard.png",
              imageAlt: "Panel de BI y ROI comercial",
              metricBadge: "BI Comercial y ROI",
              items: [
                { icon: Repeat, label: "Follow-up automático 24h y 48h + Recordatorios" },
                { icon: Calendar, label: "Google Calendar sin conflictos con avisos automáticos" },
                { icon: FileText, label: "Emisión configurable de factura bajo aprobación" },
                { icon: BarChart3, label: "BI horario comercial vs nocturno y cálculo de ROI" },
              ],
            },
          ] as FeatureBlock[],
          matrixTitle: "Resumen medible por módulo",
          matrixSub: "Todo integrado y listo para escalar con múltiples usuarios.",
          matrixHeaders: ["Módulo", "Qué incluye", "Impacto", "Plan"],
          matrixRows: [
            ["Inbox & WAHA", "WhatsApp (2/7/25), IG, FB y audio", "Respuesta < 5s 24/7", "Start+"],
            ["Agentes IA", "Prompt, FAQ, objeciones, productos y horario", "Calificación continua", "Start+"],
            ["Ofertas Meta Ads", "Sync activo + Pixel/CAPI + embudo neural", "Visibilidad en vivo", "Start+"],
            ["Social Auto", "Comentarios, Lives y Nuevos Seguidores", "Captura automática", "Professional+"],
            ["E-mail Marketing", "Dominio Resend + Inbox IA + Resumen diario", "Canal propio activo", "Professional+"],
            ["Follow-Up 24h/48h", "Reactivación IA + Recordatorios + Factura", "Menos ventas frías", "Professional+"],
            ["BI & Gobernanza", "Métricas por miembro, ROI y auditoría", "Escala segura", "Business"],
          ],
          impactTitle: "Impacto real en empresas que automatizan con Flowik",
          impactItems: [
            { value: "21x", label: "Más chance de calificar leads en segundos" },
            { value: "24/7", label: "Cobertura nocturna y de fines de semana" },
            { value: "2 / 7 / 25", label: "Números de WhatsApp enrutados por equipo" },
            { value: "3 / 15 / 50", label: "Usuarios con permisos y métricas" },
          ],
        }
      : {
          eyebrow: "REAL FLOWIK CRM CAPABILITIES",
          heroTitle: "Everything to reply fast, qualify leads, and scale sales with AI",
          heroSub:
            "Explore every real module running inside Flowik CRM, with measurable outcomes across WhatsApp, Instagram, Facebook, and Email.",
          heroPrimaryCta: "Start with 3 days free",
          heroSecondaryCta: "View plans & limits",
          pillars: [
            { icon: Zap, title: "< 5 seconds", desc: "Average reply and lead qualification time 24/7." },
            { icon: MessageSquare, title: "4 real channels", desc: "WhatsApp, Instagram, Facebook & Email unified." },
            { icon: ShieldCheck, title: "100% RLS isolated", desc: "Strict tenant isolation enforced in PostgreSQL." },
            { icon: Sparkles, title: "Native Flowy AI", desc: "Voice & text copilot gated by your approval." },
          ],
          blocks: [
            {
              eyebrow: "01 · SUPPORT & 24/7 AI AGENTS",
              title: "Multichannel Inbox with AI Agents tuned to your business",
              subtitle:
                "Connect 2, 7, or up to 25 WhatsApp numbers via QR Code (WAHA) alongside Instagram and Facebook.",
              image: "/images/features/multichannel-ai-hub.png",
              imageAlt: "Omnichannel AI hub connecting WhatsApp, Instagram, Facebook and Email",
              metricBadge: "24/7 Support · < 5s",
              items: [
                { icon: MessageSquare, label: "Understands text, voice notes, photos & PDFs live" },
                { icon: Bot, label: "Knowledge base: Company, FAQ, Objections, Products & Skills" },
                { icon: Timer, label: "Configurable split messages & response delay" },
                { icon: ShieldCheck, label: "Smart human handoff (Activities) with sound alerts" },
              ],
            },
            {
              eyebrow: "02 · SALES & REAL-TIME META ADS",
              title: "Offers & Neural Timeline connected directly to Meta Ads",
              subtitle:
                "Sync active campaigns in 1 click, auto-provision Pixel & CAPI, and track visitors moving live.",
              image: "/images/features/neural-offers-funnel.png",
              imageAlt: "Real-time Meta Ads neural funnel timeline",
              metricBadge: "Real-time WebSockets",
              items: [
                { icon: Target, label: "Full UTM, ad_id, campaign_id & fbclid attribution" },
                { icon: Sparkles, label: "Interactive nodes showing live visitors per stage" },
                { icon: TrendingUp, label: "No-code drag-and-drop builder for multiple funnels" },
                { icon: CheckCircle2, label: "Ad enrichment drawer with targeting & creative insights" },
              ],
            },
            {
              eyebrow: "03 · SOCIAL AUTOMATIONS & EMAIL",
              title: "Turn comments, live streams, and emails into real pipeline",
              subtitle:
                "Automate Instagram, Facebook, Google Business Profile, and custom-domain Resend email from one workspace.",
              image: "/images/laptop-mockup.png",
              imageAlt: "Flowik CRM workspace preview",
              metricBadge: "Social + Email + Google",
              items: [
                { icon: Share2, label: "Comment & Live keyword triggers (IG & FB) → auto DM" },
                { icon: Users, label: "Configurable welcome DMs for new followers" },
                { icon: Mail, label: "Custom-domain Resend email + AI daily inbox digest" },
                { icon: CheckCircle2, label: "Personalized Google Business review replies" },
              ],
            },
            {
              eyebrow: "04 · POST-SALE, BI & TEAM",
              title: "24h/48h Follow-Up, Calendar, Invoicing & Commercial ROI",
              subtitle:
                "Track member performance, automate proposal follow-ups, and measure real CRM ROI.",
              image: "/images/features/bi-roi-dashboard.png",
              imageAlt: "Commercial BI and ROI dashboard",
              metricBadge: "Commercial BI & ROI",
              items: [
                { icon: Repeat, label: "Automatic 24h & 48h AI follow-up + Reminders & Birthdays" },
                { icon: Calendar, label: "Conflict-free Google Calendar scheduling & reminders" },
                { icon: FileText, label: "Configurable invoice emission with approval" },
                { icon: BarChart3, label: "Business vs after-hours BI charts and ROI calculator" },
              ],
            },
          ] as FeatureBlock[],
          matrixTitle: "Measurable summary by module",
          matrixSub: "Everything built in and ready for multi-user scale.",
          matrixHeaders: ["Module", "What it delivers", "Expected impact", "Plan"],
          matrixRows: [
            ["Inbox & WAHA", "WhatsApp (2/7/25), IG, FB & audio", "< 5s replies 24/7", "Start+"],
            ["AI Agents", "Prompt, FAQ, objections, products & hours", "Instant qualification", "Start+"],
            ["Offers & Meta Ads", "Active sync + Pixel/CAPI + neural funnel", "Live attribution", "Start+"],
            ["Social Auto", "Comments, Lives & New Followers", "Automatic capture", "Professional+"],
            ["Email Marketing", "Custom domain + AI Inbox + Daily digest", "Owned channel", "Professional+"],
            ["24h/48h Follow-Up", "Auto re-engagement + Reminders + Invoice", "Fewer cold deals", "Professional+"],
            ["BI & Governance", "Member metrics, ROI & audit trail", "Controlled scale", "Business"],
          ],
          impactTitle: "Real impact for companies automating with Flowik",
          impactItems: [
            { value: "21x", label: "Higher qualification odds replying in seconds" },
            { value: "24/7", label: "Coverage across nights and weekends" },
            { value: "2 / 7 / 25", label: "WhatsApp numbers routed to teams" },
            { value: "3 / 15 / 50", label: "Team seats with individual metrics" },
          ],
        };

  const ease = [0.22, 1, 0.36, 1] as const;

  return (
    <div className="bg-[#060609] chemicly-spotlight relative overflow-hidden">
      {/* Hero with Live Animated Product Reel */}
      <section className="relative pt-32 sm:pt-40 pb-20 overflow-hidden">
        <div className="absolute inset-0 chemicly-starfield pointer-events-none" />
        <div className="absolute inset-x-0 top-12 h-[360px] chemicly-dot-halo pointer-events-none" />

        <div className="relative mx-auto max-w-6xl px-4 sm:px-6 text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#8B5CF6]/30 bg-[#8B5CF6]/10 px-3.5 py-1 text-[11px] font-mono uppercase tracking-[0.16em] text-[#C4B5FD]">
            <Sparkles className="w-3.5 h-3.5 text-[#A78BFA]" />
            <span>{copy.eyebrow}</span>
          </span>
          <h1 className="mt-5 text-3xl sm:text-5xl font-semibold tracking-[-0.03em] text-white max-w-3xl mx-auto leading-[1.09]">
            {copy.heroTitle}
          </h1>
          <p className="mt-4 text-sm sm:text-base text-zinc-400 max-w-2xl mx-auto leading-relaxed">
            {copy.heroSub}
          </p>
          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              href="/pricing"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg bg-white hover:bg-zinc-200 px-5 py-2.5 text-xs sm:text-sm font-semibold text-[#09090B] transition-colors"
            >
              <span>{copy.heroPrimaryCta}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <Link
              href="/pricing"
              className="w-full sm:w-auto inline-flex items-center justify-center rounded-lg border border-white/[0.12] bg-white/[0.04] hover:bg-white/[0.09] px-5 py-2.5 text-xs sm:text-sm font-medium text-white transition-colors"
            >
              {copy.heroSecondaryCta}
            </Link>
          </div>

          <div className="mt-14 mx-auto max-w-5xl">
            <FlowikIntegrationsShowcase />
          </div>
        </div>
      </section>

      {/* 4-Column Measurable Pillars */}
      <section className="py-16 border-t border-white/[0.06]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {copy.pillars.map((p, idx) => {
            const Icon = p.icon;
            return (
              <motion.div
                key={p.title}
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: idx * 0.06, duration: 0.35 }}
                className="rounded-2xl border border-white/[0.08] bg-[#0B0B10] p-5 space-y-2 text-left"
              >
                <div className="inline-flex items-center gap-2 text-sm font-semibold text-white">
                  <Icon className="w-4 h-4 text-[#A78BFA]" />
                  <span>{p.title}</span>
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed">{p.desc}</p>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* 4 Alternating Feature Blocks with Custom Generated Studio Visuals */}
      {copy.blocks.map((block, idx) => {
        const reversed = idx % 2 === 1;
        return (
          <section key={block.eyebrow} className="py-20 border-t border-white/[0.06]">
            <div className="mx-auto max-w-6xl px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
              <motion.div
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.4, ease }}
                className={`lg:col-span-5 space-y-5 ${reversed ? "lg:order-2" : "lg:order-1"}`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#A78BFA]">
                    {block.eyebrow}
                  </span>
                  <span className="rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-mono text-emerald-300">
                    {block.metricBadge}
                  </span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-semibold tracking-[-0.02em] text-white">
                  {block.title}
                </h2>
                <p className="text-sm text-zinc-400 leading-relaxed">{block.subtitle}</p>
                <div className="border-t border-white/[0.08]">
                  {block.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <div
                        key={item.label}
                        className="flex items-center gap-3 py-3 border-b border-white/[0.08] text-xs sm:text-sm text-zinc-200"
                      >
                        <Icon className="w-4 h-4 text-[#A78BFA] shrink-0" />
                        <span>{item.label}</span>
                      </div>
                    );
                  })}
                </div>
              </motion.div>

              <motion.div
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.97 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.45, ease }}
                className={`lg:col-span-7 ${reversed ? "lg:order-1" : "lg:order-2"}`}
              >
                <div className="rounded-2xl overflow-hidden border border-white/[0.09] bg-[#0B0B10] shadow-[0_24px_70px_rgba(0,0,0,0.75)]">
                  <img
                    src={block.image}
                    alt={block.imageAlt}
                    className="w-full h-auto object-cover"
                  />
                </div>
              </motion.div>
            </div>
          </section>
        );
      })}

      {/* Measurable Capability Summary Table */}
      <section className="py-20 border-t border-white/[0.06]">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <h2 className="text-2xl sm:text-3xl font-semibold text-white tracking-[-0.02em]">
              {copy.matrixTitle}
            </h2>
            <p className="mt-2.5 text-xs sm:text-sm text-zinc-400">{copy.matrixSub}</p>
          </div>
          <div className="rounded-2xl border border-white/[0.09] bg-[#0B0B10] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[460px] text-left text-xs sm:text-sm">
                <thead className="bg-[#0F0F16] border-b border-white/[0.08] text-zinc-400">
                  <tr>
                    {copy.matrixHeaders.map((h) => (
                      <th key={h} className="py-3.5 px-4 font-medium">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {copy.matrixRows.map((row) => (
                    <tr key={row[0]} className="hover:bg-white/[0.02] transition-colors">
                      <td className="py-3.5 px-4 font-semibold text-white">{row[0]}</td>
                      <td className="py-3.5 px-4 text-zinc-300">{row[1]}</td>
                      <td className="py-3.5 px-4 text-emerald-300 font-medium">{row[2]}</td>
                      <td className="py-3.5 px-4 font-mono text-[11px] text-[#C4B5FD]">{row[3]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* Impacto nas Empresas */}
      <section className="py-20 border-t border-white/[0.06]">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 text-center">
          <h2 className="text-2xl sm:text-4xl font-semibold text-white tracking-[-0.025em]">
            {copy.impactTitle}
          </h2>
          <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-5">
            {copy.impactItems.map((it, idx) => (
              <motion.div
                key={it.label}
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: idx * 0.06, duration: 0.35 }}
                className="rounded-2xl border border-white/[0.08] bg-[#0B0B10] p-5 text-left"
              >
                <p className="text-2xl sm:text-3xl font-semibold text-white tabular-nums">
                  {it.value}
                </p>
                <p className="mt-1.5 text-xs text-zinc-400 leading-snug">{it.label}</p>
              </motion.div>
            ))}
          </div>
          <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              href="/pricing"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg bg-white hover:bg-zinc-200 px-6 py-2.5 text-xs sm:text-sm font-semibold text-[#09090B] transition-colors"
            >
              <span>{copy.heroPrimaryCta}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/ai"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg border border-white/[0.14] bg-white/[0.04] hover:bg-white/[0.09] px-6 py-2.5 text-xs sm:text-sm font-medium text-white transition-colors"
            >
              <Sparkles className="w-4 h-4 text-[#A78BFA]" />
              <span>{locale === "pt-BR" ? "Conhecer a IA no CRM" : locale === "es" ? "Ver la IA en el CRM" : "Explore AI in CRM"}</span>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
