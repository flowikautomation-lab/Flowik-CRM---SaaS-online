"use client";

import React from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Award,
  BadgeDollarSign,
  CheckCircle2,
  GitBranch,
  Link2,
  Medal,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Trophy,
  Wallet,
} from "lucide-react";
import { Navbar } from "./Navbar";
import { FooterSection } from "./FooterSection";

const STEPS = [
  {
    step: "01",
    icon: Link2,
    title: "Ative seu link exclusivo",
    desc: "Assinantes de qualquer plano pago do Flowik CRM ativam o painel de Associados com cadastro protegido pela LGPD e geram um link ?ref=SEUCODIGO com cookie de 60 dias.",
  },
  {
    step: "02",
    icon: GitBranch,
    title: "Ganhe em 2 níveis (20% + 5%)",
    desc: "Receba 20% sobre todas as vendas diretas do seu link e +5% sobre as vendas fechadas por novos associados que você indicou para a plataforma.",
  },
  {
    step: "03",
    icon: Trophy,
    title: "Suba de medalha e conquiste placas",
    desc: "Acompanhe ganhos em tempo real, saque via PIX e desbloqueie Medalhas (Bronze, Prata, Ouro, Diamante) e Placas físicas oficiais da Flowik CRM.",
  },
];

const MEDALS = [
  {
    name: "Bronze",
    range: "1 a 4 vendas",
    border: "border-[#CD7F32]/40",
    bg: "from-[#CD7F32]/15 to-transparent",
    text: "text-[#F5B97F]",
    desc: "Selo oficial Bronze no seu painel + comissões 20% direto e 5% na rede já ativas.",
  },
  {
    name: "Prata",
    range: "5 a 14 vendas",
    border: "border-slate-300/35",
    bg: "from-slate-300/15 to-transparent",
    text: "text-slate-200",
    desc: "Kit criativo exclusivo para divulgação em Reels, WhatsApp e páginas de indicação.",
  },
  {
    name: "Ouro",
    range: "15 a 49 vendas",
    border: "border-amber-400/45",
    bg: "from-amber-400/15 to-transparent",
    text: "text-amber-300",
    desc: "Destaque de parceiro oficial e desbloqueio da Placa Silver ao chegar em 25 vendas.",
  },
  {
    name: "Diamante",
    range: "50+ vendas",
    border: "border-sky-400/45",
    bg: "from-sky-400/15 to-transparent",
    text: "text-sky-300",
    desc: "Grupo VIP com fundadores + Placa Gold (50 vendas) e Black Diamond (100 vendas).",
  },
];

const PLAQUES = [
  {
    milestone: "25 vendas",
    title: "Placa Silver Flowik CRM",
    accent: "from-slate-200/20 via-white/5 to-transparent border-slate-300/30",
    badge: "text-slate-200 bg-slate-400/15",
    desc: "Placa física oficial de reconhecimento enviada para o seu endereço no Brasil.",
  },
  {
    milestone: "50 vendas",
    title: "Placa Gold Flowik CRM",
    accent: "from-amber-400/20 via-amber-500/5 to-transparent border-amber-400/35",
    badge: "text-amber-300 bg-amber-400/15",
    desc: "Placa metálica personalizada Gold + destaque especial como Parceiro Oficial Flowik.",
  },
  {
    milestone: "100 vendas",
    title: "Placa Black Diamond Flowik CRM",
    accent: "from-[#8B5CF6]/25 via-[#22D3EE]/10 to-transparent border-[#8B5CF6]/45",
    badge: "text-[#E9D5FF] bg-[#8B5CF6]/20",
    desc: "Edição colecionador Black Diamond + sessão estratégica exclusiva com os fundadores.",
  },
];

const FAQS = [
  {
    q: "Quem pode participar do Programa de Associados?",
    a: "O programa é aberto gratuitamente para todos os clientes cadastrados e assinantes ativos de planos pagos do Flowik CRM.",
  },
  {
    q: "Como funciona o sistema em árvore de 2 níveis (20% + 5%)?",
    a: "Quando alguém compra pelo seu link, você ganha 20% (Nível 1). Se essa pessoa também se tornar associada e indicar um cliente que compra, você ganha +5% sobre essa venda (Nível 2), sem tirar nada dos 20% dela.",
  },
  {
    q: "O programa está em conformidade com a lei brasileira e a LGPD?",
    a: "Sim. A adesão é gratuita e toda comissão vem exclusivamente de assinaturas reais do software (em conformidade com a Lei nº 1.521/1951, sem bônus por mero recrutamento). O aceite do termo registra IP, data/hora e base legal da LGPD (Lei nº 13.709/2018).",
  },
  {
    q: "Como recebo minhas comissões e solicito minhas placas?",
    a: "As comissões confirmadas via Stripe passam por carência de 14 dias e ficam disponíveis para saque via PIX (a partir de R$ 50). Ao bater 25, 50 ou 100 vendas, o botão de resgate da placa libera automaticamente dentro do painel.",
  },
];

export function AssociatesPageView() {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div className="min-h-screen bg-[#060609] text-[#F5F5F7]">
      <Navbar />
      <main className="relative overflow-hidden">
        {/* Hero with matching spotlight, starfield & dot-matrix halo */}
        <section className="relative pt-32 pb-20 sm:pt-40 sm:pb-24 overflow-hidden bg-[#060609] chemicly-spotlight">
          <div className="absolute inset-0 chemicly-starfield pointer-events-none" />
          <div className="absolute inset-x-0 top-12 h-[400px] chemicly-dot-halo pointer-events-none" />
          <div className="pointer-events-none absolute top-24 left-1/2 -translate-x-1/2 w-[540px] max-w-[92vw] h-[220px] rounded-full chemicly-hero-orb blur-3xl opacity-55" />

          <div className="relative mx-auto max-w-6xl px-4 sm:px-6 text-center space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-1.5 text-xs font-medium text-emerald-300">
              <BadgeDollarSign className="w-3.5 h-3.5" />
              <span>Programa de Associados Flowik CRM · 20% Direto + 5% Rede</span>
            </div>

            <h1 className="text-3xl sm:text-5xl lg:text-[54px] font-semibold tracking-[-0.03em] text-white max-w-4xl mx-auto leading-[1.08]">
              Indique o Flowik CRM, ganhe{" "}
              <span className="chemicly-headline-accent">20% + 5% em árvore</span>{" "}
              e conquiste placas oficiais
            </h1>

            <p className="text-sm sm:text-base text-zinc-400 max-w-2xl mx-auto leading-relaxed">
              Transforme sua audiência, consultoria ou carteira de clientes em renda recorrente.
              Ganhe 20% por cada venda direta, +5% sobre vendas da sua rede de associados, suba de
              medalha e receba as placas físicas oficiais da Flowik CRM.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <Link
                href="/crm/associados"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-white hover:bg-zinc-200 px-6 py-3 text-sm font-semibold text-[#09090B] transition-colors"
              >
                <span>Acessar meu painel de Associado</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/login?trial=1"
                className="w-full sm:w-auto inline-flex items-center justify-center rounded-xl border border-white/[0.14] bg-white/[0.05] hover:bg-white/[0.1] px-6 py-3 text-sm font-medium text-white transition-colors"
              >
                Começar com 3 dias grátis
              </Link>
            </div>
          </div>
        </section>

        {/* How it works (3 steps) */}
        <section className="mx-auto max-w-6xl px-4 sm:px-6 py-14">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {STEPS.map((item, idx) => {
              const Icon = item.icon;
              return (
                <motion.div
                  key={item.step}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{ duration: 0.4, delay: idx * 0.08 }}
                  className="rounded-2xl border border-white/[0.09] bg-[#0B0B11] p-6 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <div className="w-10 h-10 rounded-xl bg-[#8B5CF6]/15 border border-[#8B5CF6]/30 flex items-center justify-center text-[#C4B5FD]">
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-mono text-zinc-500">{item.step}</span>
                  </div>
                  <h2 className="text-lg font-semibold text-white">{item.title}</h2>
                  <p className="text-sm text-zinc-400 leading-relaxed">{item.desc}</p>
                </motion.div>
              );
            })}
          </div>
        </section>

        {/* 2-Tier Tree System visual explanation */}
        <section className="mx-auto max-w-6xl px-4 sm:px-6 py-12">
          <div className="rounded-3xl border border-white/[0.1] bg-gradient-to-br from-[#10101C] via-[#0B0B12] to-[#09090F] p-7 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#8B5CF6]/35 bg-[#8B5CF6]/10 px-3 py-1 text-xs font-medium text-[#E9D5FF]">
                <GitBranch className="w-3.5 h-3.5" />
                <span>Comissionamento em Árvore (2 Níveis Transparentes)</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-semibold text-white">
                Ganhe na sua indicação direta e também quando seu indicado indicar
              </h2>
              <p className="text-sm text-zinc-400 leading-relaxed">
                Cada venda confirmada no Stripe dispara a comissão automaticamente em tempo real —
                sem planilhas manuais, sem atrasos e com isolamento multi-tenant.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.07] p-4 space-y-1.5">
                  <span className="text-xs font-semibold text-emerald-300">Nível 1 · Venda Direta</span>
                  <p className="text-2xl font-bold text-white">20%</p>
                  <p className="text-xs text-zinc-300 leading-relaxed">
                    Você compartilha seu link <span className="font-mono text-white">?ref=SEUCODIGO</span> e recebe 20% sobre cada assinatura fechada.
                  </p>
                </div>
                <div className="rounded-2xl border border-[#8B5CF6]/35 bg-[#8B5CF6]/[0.08] p-4 space-y-1.5">
                  <span className="text-xs font-semibold text-[#C4B5FD]">Nível 2 · Rede Indicada</span>
                  <p className="text-2xl font-bold text-white">+5%</p>
                  <p className="text-xs text-zinc-300 leading-relaxed">
                    Se o cliente que você indicou ativar o painel de Associado e vender o CRM, você recebe +5% sobre cada venda dele!
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 flex flex-col items-center text-center gap-4">
              <img
                src="/images/flowy/flowy-welcome.png"
                alt="Flowy AI explicando o programa de associados"
                className="w-44 h-44 object-contain drop-shadow-[0_18px_38px_rgba(139,92,246,0.3)]"
              />
              <div className="rounded-2xl border border-white/[0.1] bg-white/[0.03] p-4 w-full text-xs text-zinc-300 space-y-1.5">
                <p className="font-semibold text-white">Exemplo real de ganhos:</p>
                <p>Você indica João (Plano Business) → <strong className="text-emerald-300">20%</strong> direto para você.</p>
                <p>João indica a clínica da Ana → João ganha <strong className="text-emerald-300">20%</strong> e você ganha <strong className="text-[#C4B5FD]">+5%</strong> automaticamente.</p>
              </div>
            </div>
          </div>
        </section>

        {/* Gamified Medals */}
        <section className="mx-auto max-w-6xl px-4 sm:px-6 py-14 space-y-8">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-300">
              <Medal className="w-4 h-4" />
              <span>Premiação Gamificada</span>
            </div>
            <h2 className="text-2xl sm:text-4xl font-semibold text-white">
              Evolua de Medalha a cada nova venda
            </h2>
            <p className="text-sm text-zinc-400">
              Suas vendas diretas e de rede contabilizam automaticamente no seu nível de associado.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {MEDALS.map((m) => (
              <div
                key={m.name}
                className={`rounded-2xl border ${m.border} bg-gradient-to-b ${m.bg} bg-[#0B0B11] p-5 space-y-3`}
              >
                <div className="flex items-center justify-between">
                  <Award className={`w-6 h-6 ${m.text}`} />
                  <span className={`text-[11px] font-semibold ${m.text}`}>{m.range}</span>
                </div>
                <h3 className="text-lg font-semibold text-white">Medalha {m.name}</h3>
                <p className="text-xs text-zinc-400 leading-relaxed">{m.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Physical Flowik CRM Plaques */}
        <section className="mx-auto max-w-6xl px-4 sm:px-6 py-12 space-y-8">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C4B5FD]">
              <Sparkles className="w-4 h-4" />
              <span>Reconhecimento Físico Oficial</span>
            </div>
            <h2 className="text-2xl sm:text-4xl font-semibold text-white">
              Conquiste as Placas Oficiais da Flowik CRM
            </h2>
            <p className="text-sm text-zinc-400">
              Ao atingir cada marco de vendas confirmadas, libere o resgate da sua placa personalizada
              direto pelo painel de Associados no CRM.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {PLAQUES.map((plaque) => (
              <div
                key={plaque.title}
                className={`rounded-3xl border bg-gradient-to-b ${plaque.accent} bg-[#0B0B11] p-6 space-y-4`}
              >
                <div className="flex items-center justify-between">
                  <Trophy className="w-7 h-7 text-white" />
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${plaque.badge}`}>
                    {plaque.milestone}
                  </span>
                </div>
                <h3 className="text-xl font-semibold text-white">{plaque.title}</h3>
                <p className="text-sm text-zinc-300 leading-relaxed">{plaque.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Compliance & LGPD */}
        <section className="mx-auto max-w-6xl px-4 sm:px-6 py-12">
          <div className="rounded-3xl border border-white/[0.1] bg-[#0B0B11] p-7 sm:p-10 grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 text-xs font-medium text-emerald-300">
                <ShieldCheck className="w-4 h-4" />
                <span>Segurança Jurídica & Conformidade LGPD</span>
              </div>
              <h2 className="text-2xl font-semibold text-white">
                Transparente, auditável e 100% em conformidade com a lei
              </h2>
              <ul className="space-y-2.5 text-sm text-zinc-300">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  Adesão gratuita para clientes ativos — remuneração 100% vinculada a assinaturas reais (Lei nº 1.521/1951).
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  Termo de Associado com aceite auditado (versão, data/hora, IP e navegador) conforme LGPD (Lei nº 13.709/2018).
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  Bloqueio automático de auto-indicação e isolamento rigoroso por conta (RLS no Supabase).
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  Saques via PIX com histórico transparente e carência antifraude de 14 dias.
                </li>
              </ul>
            </div>
            <div className="flex flex-col items-center gap-4">
              <img
                src="/images/flowy/flowy-success.png"
                alt="Flowy AI comemorando conquistas"
                className="w-48 h-48 object-contain drop-shadow-[0_18px_40px_rgba(16,185,129,0.25)]"
              />
              <Link
                href="/crm/associados"
                className="inline-flex items-center gap-2 rounded-xl bg-white hover:bg-zinc-200 px-6 py-3 text-sm font-semibold text-[#09090B] transition-colors"
              >
                <Wallet className="w-4 h-4" />
                <span>Ativar minha conta de Associado</span>
              </Link>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="mx-auto max-w-4xl px-4 sm:px-6 pt-8 pb-20 space-y-4">
          <h2 className="text-2xl font-semibold text-white text-center mb-6">
            Perguntas frequentes
          </h2>
          {FAQS.map((faq) => (
            <div
              key={faq.q}
              className="rounded-2xl border border-white/[0.08] bg-[#0B0B11] p-5 space-y-2"
            >
              <h3 className="text-sm font-semibold text-white">{faq.q}</h3>
              <p className="text-sm text-zinc-400 leading-relaxed">{faq.a}</p>
            </div>
          ))}
        </section>
      </main>
      <FooterSection />
    </div>
  );
}
