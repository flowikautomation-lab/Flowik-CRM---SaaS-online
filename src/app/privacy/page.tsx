import type { Metadata } from "next";
import Link from "next/link";
import { Navbar } from "@/components/landing/Navbar";
import { FooterSection } from "@/components/landing/FooterSection";

export const metadata: Metadata = {
  title: "Política de Privacidade (LGPD)",
  description:
    "Saiba como o Flowik CRM coleta, isola, protege e trata dados pessoais em conformidade com a LGPD (Lei nº 13.709/2018).",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-[#060609] text-[#F5F5F7] chemicly-spotlight relative overflow-hidden">
      <div className="absolute inset-0 chemicly-starfield pointer-events-none" />
      <div className="absolute inset-x-0 top-10 h-[320px] chemicly-dot-halo pointer-events-none" />

      <Navbar />
      <main className="relative mx-auto max-w-3xl px-4 sm:px-6 pt-36 pb-24 space-y-8">
        <div className="text-center space-y-2.5">
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-[-0.03em] text-white">
            Política de Privacidade
          </h1>
          <p className="text-xs font-mono text-zinc-400">
            Em conformidade com a LGPD (Lei nº 13.709/2018) · Atualizada em 22 de dezembro de 2026
          </p>
        </div>

        <div className="space-y-7 text-sm text-zinc-300 leading-relaxed">
          <section className="space-y-2.5">
            <h2 className="text-base font-semibold text-white">1. Papéis no Tratamento de Dados</h2>
            <p>
              Para os fins da Lei Geral de Proteção de Dados (LGPD — Lei nº 13.709/2018):
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-zinc-400">
              <li>
                <strong className="text-zinc-200">Dados cadastrais da conta e faturamento:</strong>{" "}
                a Flowik atua como <strong className="text-zinc-200">Controladora</strong>, usando
                essas informações para autenticação, cobrança, suporte e cumprimento de obrigações
                legais.
              </li>
              <li>
                <strong className="text-zinc-200">Dados de leads, mensagens, mídias e agenda:</strong>{" "}
                o cliente atua como <strong className="text-zinc-200">Controlador</strong> e define
                a base legal e finalidade do contato; a Flowik atua estritamente como{" "}
                <strong className="text-zinc-200">Operadora</strong>, processando os registros
                apenas para viabilizar o CRM e as automações configuradas pelo próprio cliente.
              </li>
            </ul>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-semibold text-white">2. Dados Coletados e Bases Legais</h2>
            <ul className="list-disc pl-5 space-y-1.5 text-zinc-400">
              <li>
                <strong className="text-zinc-200">Conta e equipe:</strong> nome, e-mail, telefone,
                função, preferências e histórico de convites (execução de contrato — art. 7º, V).
              </li>
              <li>
                <strong className="text-zinc-200">Operação comercial:</strong> leads, conversas e
                mídias enviadas/recebidas no WhatsApp, agendamentos, produtos, FAQs e instruções do
                Agente de IA (execução de contrato / legítimo interesse sob responsabilidade do
                Controlador).
              </li>
              <li>
                <strong className="text-zinc-200">Segurança e auditoria:</strong> endereço IP,
                metadados de sessão, eventos de acesso e webhooks para prevenção a fraudes e
                rastreabilidade (legítimo interesse e cumprimento de obrigação legal — art. 7º, II e
                IX).
              </li>
              <li>
                <strong className="text-zinc-200">Integrações opcionais (ex.: Google Calendar):</strong>{" "}
                acessadas exclusivamente mediante consentimento explícito via OAuth 2.0 com escopos
                mínimos (art. 7º, I).
              </li>
            </ul>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-semibold text-white">3. Segurança Técnica e Isolamento Multi-Tenant</h2>
            <ul className="list-disc pl-5 space-y-1.5 text-zinc-400">
              <li>
                <strong className="text-zinc-200">Isolamento em banco de dados:</strong> todas as
                tabelas do workspace aplicam{" "}
                <strong className="text-zinc-200">Row Level Security (RLS)</strong> no PostgreSQL,
                impedindo leitura ou gravação cruzada entre organizações distintas.
              </li>
              <li>
                <strong className="text-zinc-200">Criptografia:</strong> tráfego protegido via
                HTTPS/TLS e credenciais sensíveis/tokens OAuth armazenados criptografados no
                servidor com <strong className="text-zinc-200">AES-256-GCM</strong>.
              </li>
              <li>
                <strong className="text-zinc-200">Proteção de borda e auditoria:</strong> validação
                de origem (CSRF), limites de taxa por usuário/workspace, proteção contra SSRF e
                registro de eventos críticos de segurança e administração.
              </li>
              <li>
                <strong className="text-zinc-200">IA privada por workspace:</strong> tanto os
                Agentes de IA de atendimento quanto o Assistente Flowik consultam exclusivamente os
                dados pertencentes ao workspace autenticado, sem compartilhamento de contexto entre
                clientes.
              </li>
            </ul>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-semibold text-white">4. Suboperadores e Transferência Internacional</h2>
            <p className="text-zinc-400">
              Para entregar o serviço com alta disponibilidade, utilizamos provedores confiáveis
              que podem operar servidores fora do Brasil, sob cláusulas contratuais e padrões de
              segurança compatíveis com a LGPD: <strong className="text-zinc-200">Supabase</strong>{" "}
              (banco de dados, autenticação e storage privado),{" "}
              <strong className="text-zinc-200">Cloudflare</strong> (hospedagem e segurança de
              rede), <strong className="text-zinc-200">Stripe</strong> (processamento de pagamentos
              — não armazenamos dados completos de cartão),{" "}
              <strong className="text-zinc-200">Resend</strong> (e-mails transacionais e códigos
              OTP), <strong className="text-zinc-200">Google APIs</strong> (quando conectadas pelo
              usuário) e provedores de modelos de linguagem (LLMs) acionados para processar as
              respostas do agente.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-semibold text-white">5. Retenção e Descarte de Dados</h2>
            <p className="text-zinc-400">
              Mantemos os dados do workspace enquanto a conta estiver ativa ou conforme necessário
              para cumprir obrigações legais, fiscais e de segurança. Após solicitação confirmada de
              exclusão do workspace, os acessos são bloqueados imediatamente em modo somente leitura,
              as automações de IA são pausadas e os dados seguem fluxo de eliminação definitiva
              dentro do prazo legal aplicável, ressalvadas retenções obrigatórias por lei.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-semibold text-white">6. Seus Direitos (LGPD, art. 18)</h2>
            <p className="text-zinc-400">
              Você pode exercer, a qualquer momento, os direitos de confirmação da existência de
              tratamento, acesso, correção de dados incompletos ou desatualizados, anonimização ou
              bloqueio, portabilidade/exportação (disponível em formato JSON nas configurações de
              privacidade), revogação de consentimento de integrações OAuth e solicitação de
              eliminação de dados.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-semibold text-white">7. Cookies e Armazenamento Local</h2>
            <p className="text-zinc-400">
              Utilizamos cookies essenciais de sessão e autenticação (HTTP-only/seguros), além de
              preferências locais de interface (idioma, tema claro/escuro e ordem personalizada do
              menu lateral) para o funcionamento adequado do sistema.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-semibold text-white">8. Encarregado (DPO) e Contato</h2>
            <p className="text-zinc-400">
              Para exercer seus direitos, tirar dúvidas sobre privacidade ou reportar incidentes,
              entre em contato com nosso canal oficial:{" "}
              <a href="mailto:support@flowik.online" className="text-[#C4B5FD] hover:underline">
                support@flowik.online
              </a>
              . Você também pode consultar nossos{" "}
              <Link href="/terms" className="text-[#C4B5FD] hover:underline">
                Termos de Uso
              </Link>
              .
            </p>
          </section>
        </div>
      </main>
      <FooterSection showCta={false} />
    </div>
  );
}
