"use client";

import React from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  BadgeDollarSign,
  CheckCircle2,
  Link2,
  ShieldCheck,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { Navbar } from "./Navbar";
import { FooterSection } from "./FooterSection";

const STEPS = [
  {
    step: "01",
    icon: Link2,
    title: "Ative seu link exclusivo",
    desc: "Assinantes de qualquer plano pago do Flowik CRM podem acessar a aba Associados no painel e gerar um link personalizado com rastreio por cookie de 60 dias.",
  },
  {
    step: "02",
    icon: TrendingUp,
    title: "Compartilhe e acompanhe ao vivo",
    desc: "Divulgue para clientes, alunos, parceiros ou nas redes sociais. Cada clique, cadastro e venda convertida aparece em tempo real no seu painel.",
  },
  {
    step: "03",
    icon: Wallet,
    title: "Receba 20% por venda via PIX",
    desc: "A cada assinatura confirmada via Stripe, sua comissão de 20% é registrada automaticamente. Após o prazo de segurança de 14 dias, solicite saque via PIX direto no CRM.",
  },
];

const FAQS = [
  {
    q: "Quem pode participar do Programa de Associados?",
    a: "O programa é aberto ao público para usuários cadastrados e assinantes ativos de planos pagos do Flowik CRM.",
  },
  {
    q: "Qual é a porcentagem de comissão?",
    a: "O associado recebe 20% de comissão por cada venda confirmada através do seu link exclusivo (com cálculo automático e transparente no painel).",
  },
  {
    q: "Como funciona o rastreio e a segurança?",
    a: "Quando um visitante acessa o site pelo seu ?ref=SEUCODIGO, gravamos um cookie seguro por 60 dias. Todos os registros são multi-tenant e isolados por conta com Row Level Security.",
  },
  {
    q: "Qual o valor mínimo para saque via PIX?",
    a: "A partir de R$ 50,00 disponíveis (após 14 dias da confirmação do pagamento), você pode solicitar o saque informando sua chave PIX no painel de Associados.",
  },
];

export function AssociatesPageView() {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div className="min-h-screen bg-[#060609] text-[#F5F5F7]">
      <Navbar />
      <main className="pt-28 pb-20">
        {/* Hero */}
        <section className="mx-auto max-w-6xl px-4 sm:px-6 text-center space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1.5 text-xs font-medium text-emerald-300">
            <BadgeDollarSign className="w-3.5 h-3.5" />
            <span>Programa de Associados Flowik CRM</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight text-white max-w-3xl mx-auto leading-[1.1]">
            Indique o Flowik CRM e ganhe{" "}
            <span className="text-emerald-400">20% por venda fechada</span>
          </h1>
          <p className="text-sm sm:text-base text-zinc-400 max-w-2xl mx-auto leading-relaxed">
            Transforme sua rede de contatos, consultoria ou audiência em receita real.
            Assinantes ativos ganham um link exclusivo dentro do CRM, painel de comissões
            em tempo real e saque via PIX.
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
        </section>

        {/* Steps */}
        <section className="mx-auto max-w-6xl px-4 sm:px-6 mt-20">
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
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center text-emerald-300">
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

        {/* Highlights */}
        <section className="mx-auto max-w-6xl px-4 sm:px-6 mt-16">
          <div className="rounded-3xl border border-white/[0.1] bg-gradient-to-br from-[#0F0F19] to-[#0A0A10] p-7 sm:p-10 grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 text-xs font-medium text-[#C4B5FD]">
                <ShieldCheck className="w-4 h-4" />
                <span>Atribuição automática & multi-tenant</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-semibold text-white">
                Tudo conectado ao Stripe e n8n em tempo real
              </h2>
              <ul className="space-y-2.5 text-sm text-zinc-300">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  Cookie de atribuição seguro válido por 60 dias
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  Bloqueio automático de auto-indicação (anti-fraude)
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  Comissões isoladas por conta com proteção RLS no Supabase
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  Solicitação de saque via PIX com histórico auditável
                </li>
              </ul>
            </div>
            <div className="flex justify-center">
              <img
                src="/images/flowy/flowy-success.png"
                alt="Flowy AI comemorando comissões"
                className="w-48 h-48 sm:w-56 sm:h-56 object-contain drop-shadow-[0_18px_40px_rgba(16,185,129,0.25)]"
              />
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="mx-auto max-w-4xl px-4 sm:px-6 mt-16 space-y-4">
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
