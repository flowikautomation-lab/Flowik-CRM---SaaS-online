"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Award,
  BadgeDollarSign,
  CheckCircle2,
  Eye,
  GitBranch,
  Link2,
  Medal,
  ShieldCheck,
  Sparkles,
  Trophy,
  Wallet,
  X,
} from "lucide-react";
import { Navbar } from "./Navbar";
import { FooterSection } from "./FooterSection";

const STEPS = [
  {
    step: "01",
    icon: Link2,
    title: "Ative seu link com o nome da sua conta",
    desc: "Assinantes de qualquer plano pago do Flowik CRM ativam o painel de Associados em segundos e recebem um link exclusivo com rastreamento de 60 dias.",
  },
  {
    step: "02",
    icon: GitBranch,
    title: "Comissão dupla: 20% de 4 mensalidades + 5% na rede",
    desc: "Cada empresa indicada pelo seu link gera 20% do valor de 4 mensalidades do plano contratado, e vendas feitas pelos seus indicados geram +5% extra na sua rede.",
  },
  {
    step: "03",
    icon: Trophy,
    title: "Saque via PIX, medalhas e placas em casa",
    desc: "Acompanhe cliques, vendas e extrato em tempo real, solicite saques via PIX com comprovante no painel e receba as placas oficiais da Flowik CRM no seu endereço.",
  },
];

const MEDALS = [
  {
    name: "Bronze",
    tag: "Primeira tração",
    range: "1 a 4 vendas",
    border: "border-[#CD7F32]/40",
    bg: "from-[#CD7F32]/15 to-transparent",
    text: "text-[#F5B97F]",
    perks: [
      "Selo oficial Bronze visível no painel",
      "Comissões 20% direto + 5% rede liberadas",
      "Acesso imediato ao painel de extrato e PIX",
    ],
  },
  {
    name: "Prata",
    tag: "Ritmo constante",
    range: "5 a 14 vendas",
    border: "border-slate-300/35",
    bg: "from-slate-300/15 to-transparent",
    text: "text-slate-200",
    perks: [
      "Kit pronto de scripts de WhatsApp e criativos",
      "Atendimento prioritário no canal de parceiros",
      "Acesso antecipado a recursos novos do CRM",
    ],
  },
  {
    name: "Ouro",
    tag: "Parceiro referência",
    range: "15 a 49 vendas",
    border: "border-amber-400/45",
    bg: "from-amber-400/15 to-transparent",
    text: "text-amber-300",
    perks: [
      "Destaque como Parceiro Certificado Flowik",
      "Desbloqueio da Placa Silver física (25 vendas)",
      "Apoio comercial para fechar contas maiores",
    ],
  },
  {
    name: "Diamante",
    tag: "Elite comercial",
    range: "50+ vendas",
    border: "border-sky-400/45",
    bg: "from-sky-400/15 to-transparent",
    text: "text-sky-300",
    perks: [
      "Grupo fechado com os fundadores da Flowik",
      "Placas Gold (50) e Black Diamond (100 vendas)",
      "Condições sob medida para grandes indicações",
    ],
  },
];

const PLAQUES = [
  {
    milestone: "25 vendas",
    title: "Placa Silver",
    subtitle: "Acabamento escovado premium",
    image: "/images/placas/placa-silver-25.webp",
    imageAlt: "Placa Silver oficial Flowik CRM — marco de 25 vendas",
    accent: "from-slate-200/20 via-white/5 to-transparent border-slate-300/30",
    badge: "text-slate-100 bg-[#0B0B11]/80 border border-slate-300/30",
    desc: "Reconhecimento físico personalizado com o seu nome e marco de 25 empresas trazidas para o Flowik CRM, enviado com rastreio até o seu escritório.",
    extra: "Envio gratuito com código de rastreio no painel",
  },
  {
    milestone: "50 vendas",
    title: "Placa Gold",
    subtitle: "Metal dourado + selo de parceiro",
    image: "/images/placas/placa-gold-50.webp",
    imageAlt: "Placa Gold oficial Flowik CRM — marco de 50 vendas",
    accent: "from-amber-400/20 via-amber-500/5 to-transparent border-amber-400/35",
    badge: "text-amber-200 bg-[#0B0B11]/80 border border-amber-400/40",
    desc: "Peça metálica em acabamento Gold gravada a laser para destacar sua autoridade em vídeos, reuniões e no escritório, acompanhada de destaque oficial.",
    extra: "Kit de boas-vindas Gold + prioridade comercial",
  },
  {
    milestone: "100 vendas",
    title: "Placa Black Diamond",
    subtitle: "Edição numerada de colecionador",
    image: "/images/placas/placa-black-diamond-100.webp",
    imageAlt: "Placa Black Diamond oficial Flowik CRM — marco de 100 vendas",
    accent: "from-[#8B5CF6]/25 via-[#22D3EE]/10 to-transparent border-[#8B5CF6]/45",
    badge: "text-[#E9D5FF] bg-[#0B0B11]/80 border border-[#8B5CF6]/45",
    desc: "Nosso troféu máximo em acrílico preto espelhado com gravação exclusiva, acompanhado de uma sessão estratégica individual com os fundadores.",
    extra: "Edição numerada + acesso direto à diretoria",
  },
];

const FAQS = [
  {
    q: "Quem pode participar do Programa de Associados?",
    a: "Qualquer cliente com assinatura ativa em um plano pago do Flowik CRM pode ativar sua conta de associado gratuitamente dentro do painel.",
  },
  {
    q: "Como funciona a comissão em 2 níveis (20% + 5% sobre 4 mensalidades)?",
    a: "Quando uma empresa assina pelo seu link, você recebe 20% do valor de 4 mensalidades daquele plano (e não 20% do valor total de um contrato anual ou bienal). Exemplos reais: Start R$ 660, Professional R$ 2.196 e Business R$ 4.840. Se esse cliente também indicar novas empresas, ele recebe os 20% dele e você ganha +5% extra (também limitado a 4 mensalidades).",
  },
  {
    q: "Como acompanho meus ganhos e recebo os pagamentos?",
    a: "Cada clique, cadastro e venda aparece em tempo real no painel de Associados. Após 14 dias de confirmação do pagamento, o valor fica disponível para saque via PIX (a partir de R$ 50) com comprovante anexado direto na sua conta.",
  },
  {
    q: "Como funciona o envio das placas físicas?",
    a: "Assim que você atinge 25, 50 ou 100 vendas confirmadas, sua placa é produzida e enviada para o endereço cadastrado no seu perfil, com status de produção e código de rastreio visíveis dentro do CRM.",
  },
];

export function AssociatesPageView() {
  const prefersReducedMotion = useReducedMotion();
  const [previewPlaque, setPreviewPlaque] = useState<(typeof PLAQUES)[number] | null>(null);

  useEffect(() => {
    if (!previewPlaque) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPreviewPlaque(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [previewPlaque]);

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
              <span>Programa de Associados Flowik CRM · 20% de 4 mensalidades + 5% Rede</span>
            </div>

            <h1 className="text-3xl sm:text-5xl lg:text-[54px] font-semibold tracking-[-0.03em] text-white max-w-4xl mx-auto leading-[1.08]">
              Indique o Flowik CRM, ganhe{" "}
              <span className="chemicly-headline-accent">20% de 4 mensalidades + 5%</span>{" "}
              e conquiste placas oficiais
            </h1>

            <p className="text-sm sm:text-base text-zinc-400 max-w-2xl mx-auto leading-relaxed">
              Transforme sua audiência, consultoria ou carteira de clientes em renda previsível.
              Receba <strong className="text-zinc-200">20% do valor de 4 mensalidades</strong> em
              cada assinatura direta, +5% sobre vendas geradas pela sua rede e placas oficiais.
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

        {/* 2-Tier Tree System */}
        <section className="mx-auto max-w-6xl px-4 sm:px-6 py-12">
          <div className="rounded-3xl border border-white/[0.1] bg-gradient-to-br from-[#10101C] via-[#0B0B12] to-[#09090F] p-7 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#8B5CF6]/35 bg-[#8B5CF6]/10 px-3 py-1 text-xs font-medium text-[#E9D5FF]">
                <GitBranch className="w-3.5 h-3.5" />
                <span>Estrutura de Ganhos em 2 Níveis</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-semibold text-white leading-tight">
                Uma única indicação certa continua gerando receita para você
              </h2>
              <p className="text-sm text-zinc-400 leading-relaxed">
                Cada comissão é transparente: você recebe uma porcentagem sobre o valor de{" "}
                <strong className="text-zinc-200">4 mensalidades do plano vendido</strong>. E quando
                um parceiro trazido por você também indica, você ganha +5% automático.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.07] p-4 space-y-1.5">
                  <span className="text-xs font-semibold text-emerald-300">
                    Nível 1 · Suas Indicações
                  </span>
                  <p className="text-2xl font-bold text-white">20% de 4 mensalidades</p>
                  <p className="text-xs text-zinc-300 leading-relaxed">
                    Start: <strong className="text-white">R$ 660</strong> (de 4× R$ 825) ·
                    Professional: <strong className="text-white">R$ 2.196</strong> (de 4× R$ 2.745) ·
                    Business: <strong className="text-white">R$ 4.840</strong> (de 4× R$ 6.050).
                  </p>
                </div>
                <div className="rounded-2xl border border-[#8B5CF6]/35 bg-[#8B5CF6]/[0.08] p-4 space-y-1.5">
                  <span className="text-xs font-semibold text-[#C4B5FD]">
                    Nível 2 · Rede de Parceiros
                  </span>
                  <p className="text-2xl font-bold text-white">+5% automático</p>
                  <p className="text-xs text-zinc-300 leading-relaxed">
                    Seu indicado fecha um cliente? Ele recebe os 20% de 4 mensalidades e você ganha{" "}
                    <strong className="text-white">+5% extra</strong> sem precisar participar da
                    venda.
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 flex flex-col items-center text-center gap-4">
              <img
                src="/images/flowy/flowy-welcome.png"
                alt="Flowy AI explicando o programa de associados"
                className="w-52 h-52 object-contain drop-shadow-[0_18px_38px_rgba(139,92,246,0.3)]"
              />
              <div className="rounded-2xl border border-white/[0.1] bg-white/[0.03] p-4 w-full text-xs text-zinc-300 space-y-2 text-left">
                <p className="font-semibold text-white">Na prática (ex.: plano Business R$ 6.050/mês):</p>
                <p>
                  1. Você indica uma empresa no Business → 20% de 4 mensalidades (R$ 24.200) ={" "}
                  <strong className="text-emerald-300">R$ 4.840</strong> no seu saldo.
                </p>
                <p>
                  2. Esse indicado fecha novos clientes → ele ganha{" "}
                  <strong className="text-emerald-300">20%</strong> e você recebe{" "}
                  <strong className="text-[#C4B5FD]">+5%</strong> automático sobre cada venda da
                  sua rede.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Gamified Medals */}
        <section className="mx-auto max-w-6xl px-4 sm:px-6 py-14 space-y-8">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-300">
              <Medal className="w-4 h-4" />
              <span>Níveis de Parceria</span>
            </div>
            <h2 className="text-2xl sm:text-4xl font-semibold text-white">
              Cada nova empresa indicada desbloqueia benefícios reais
            </h2>
            <p className="text-sm text-zinc-400">
              Mais do que selos no painel: cada medalha entrega ferramentas, suporte prioritário e
              proximidade com o time Flowik para acelerar suas indicações.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {MEDALS.map((m) => (
              <div
                key={m.name}
                className={`rounded-2xl border ${m.border} bg-gradient-to-b ${m.bg} bg-[#0B0B11] p-5 flex flex-col justify-between gap-4`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Award className={`w-6 h-6 ${m.text}`} />
                    <span className={`text-[11px] font-semibold ${m.text}`}>{m.range}</span>
                  </div>
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-zinc-500 font-semibold">
                      {m.tag}
                    </p>
                    <h3 className="text-lg font-semibold text-white mt-0.5">Medalha {m.name}</h3>
                  </div>
                  <ul className="space-y-1.5 text-xs text-zinc-300 leading-relaxed">
                    {m.perks.map((perk) => (
                      <li key={perk} className="flex items-start gap-1.5">
                        <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${m.text}`} />
                        <span>{perk}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Physical Flowik CRM Plaques */}
        <section className="mx-auto max-w-6xl px-4 sm:px-6 py-12 space-y-8">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C4B5FD]">
              <Sparkles className="w-4 h-4" />
              <span>Troféus Enviados ao Seu Endereço</span>
            </div>
            <h2 className="text-2xl sm:text-4xl font-semibold text-white">
              Placas exclusivas para celebrar seus maiores marcos
            </h2>
            <p className="text-sm text-zinc-400">
              Produzidas sob encomenda com seu nome gravado e acompanhamento de produção até a
              entrega direto no seu painel do CRM.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {PLAQUES.map((plaque) => (
              <div
                key={plaque.title}
                className={`group overflow-hidden rounded-3xl border bg-gradient-to-b ${plaque.accent} bg-[#0B0B11] p-5 sm:p-6 flex flex-col justify-between gap-5`}
              >
                <div className="space-y-4">
                  <div className="relative aspect-[4/5] w-full overflow-hidden rounded-2xl border border-white/[0.1] bg-[#07070B]">
                    <img
                      src={plaque.image}
                      alt={plaque.imageAlt}
                      loading="lazy"
                      onClick={() => setPreviewPlaque(plaque)}
                      className="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.03] cursor-zoom-in"
                    />
                    <span
                      className={`absolute top-3 right-3 rounded-full px-3 py-1 text-xs font-semibold backdrop-blur-md ${plaque.badge}`}
                    >
                      {plaque.milestone}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPreviewPlaque(plaque);
                      }}
                      aria-label={`Ampliar imagem da ${plaque.title}`}
                      title={`Ver ${plaque.title} ampliada`}
                      className="absolute bottom-3 right-3 w-9 h-9 rounded-full border border-white/25 bg-black/30 hover:bg-black/60 text-white/90 hover:text-white backdrop-blur-md inline-flex items-center justify-center transition-all cursor-pointer shadow-lg"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                  </div>
                  <div>
                    <h3 className="text-xl font-semibold text-white">{plaque.title}</h3>
                    <p className="text-xs text-zinc-400 mt-0.5">{plaque.subtitle}</p>
                  </div>
                  <p className="text-sm text-zinc-300 leading-relaxed">{plaque.desc}</p>
                </div>
                <div className="pt-3 border-t border-white/[0.08] text-xs font-medium text-zinc-200 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{plaque.extra}</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Trust, Transparency & Instant Payouts (no laws/statute numbers on public page) */}
        <section className="mx-auto max-w-6xl px-4 sm:px-6 py-12">
          <div className="rounded-3xl border border-white/[0.1] bg-[#0B0B11] p-7 sm:p-10 grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 text-xs font-medium text-emerald-300">
                <ShieldCheck className="w-4 h-4" />
                <span>Transparência de Ponta a Ponta</span>
              </div>
              <h2 className="text-2xl font-semibold text-white">
                Regras claras, rastreio em tempo real e repasse direto no PIX
              </h2>
              <p className="text-sm text-zinc-400 leading-relaxed">
                Criamos o Programa de Associados para ser simples de acompanhar e justo para quem
                indica. Sem letras miúdas, sem metas escondidas e com controle total dos seus ganhos
                dentro do próprio CRM.
              </p>
              <ul className="space-y-2.5 text-sm text-zinc-300">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  Participação gratuita para assinantes ativos, sem taxas ocultas nem compras obrigatórias.
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  Atribuição automática com cookie de 60 dias e extrato atualizado a cada assinatura confirmada.
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  Proteção contra duplicidade e dados da sua conta completamente isolados no painel.
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  Saques via PIX a partir de R$ 50 com comprovante oficial anexado ao histórico.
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

      <AnimatePresence>
        {previewPlaque ? (
          <motion.div
            key="plaque-lightbox"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setPreviewPlaque(null)}
            className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 sm:p-8"
          >
            <motion.div
              initial={prefersReducedMotion ? false : { scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { scale: 0.96, opacity: 0 }}
              transition={{ duration: 0.22 }}
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-3xl w-full flex flex-col items-center gap-4"
            >
              <button
                type="button"
                onClick={() => setPreviewPlaque(null)}
                aria-label="Fechar visualização da placa"
                className="absolute -top-2 -right-2 sm:top-0 sm:right-0 z-10 w-10 h-10 rounded-full border border-white/25 bg-[#0B0B11]/90 hover:bg-white/15 text-white inline-flex items-center justify-center transition-colors cursor-pointer shadow-xl"
              >
                <X className="w-5 h-5" />
              </button>
              <img
                src={previewPlaque.image}
                alt={previewPlaque.imageAlt}
                className="max-h-[78vh] w-auto max-w-full rounded-2xl border border-white/15 object-contain shadow-[0_32px_90px_rgba(0,0,0,0.9)]"
              />
              <div className="flex flex-wrap items-center justify-center gap-3 rounded-full border border-white/15 bg-[#0B0B11]/85 backdrop-blur-md px-5 py-2.5 text-center">
                <span className="text-sm font-semibold text-white">{previewPlaque.title}</span>
                <span className="text-xs text-zinc-400">{previewPlaque.subtitle}</span>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${previewPlaque.badge}`}>
                  {previewPlaque.milestone}
                </span>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
