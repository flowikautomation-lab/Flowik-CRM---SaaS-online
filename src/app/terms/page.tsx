import type { Metadata } from "next";
import Link from "next/link";
import { Navbar } from "@/components/landing/Navbar";
import { FooterSection } from "@/components/landing/FooterSection";

export const metadata: Metadata = {
  title: "Termos de Uso",
  description:
    "Termos e condições gerais de uso da plataforma Flowik CRM, incluindo planos, período de teste, WhatsApp, inteligência artificial, segurança e LGPD.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-[#060609] text-[#F5F5F7] chemicly-spotlight relative overflow-hidden">
      <div className="absolute inset-0 chemicly-starfield pointer-events-none" />
      <div className="absolute inset-x-0 top-10 h-[320px] chemicly-dot-halo pointer-events-none" />

      <Navbar />
      <main className="relative mx-auto max-w-3xl px-4 sm:px-6 pt-36 pb-24 space-y-8">
        <div className="text-center space-y-2.5">
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-[-0.03em] text-white">
            Termos de Uso
          </h1>
          <p className="text-xs font-mono text-zinc-400">Última atualização: 30 de dezembro de 2026</p>
        </div>

        <div className="space-y-7 text-sm text-zinc-300 leading-relaxed">
          <section className="space-y-2">
            <h2 className="text-base font-semibold text-white">1. Identificação, Objeto e Aceite</h2>
            <p>
              Estes Termos de Uso regulam o acesso e a utilização da plataforma SaaS{" "}
              <strong className="text-white">Flowik CRM</strong>, voltada à gestão de relacionamento
              com clientes, qualificação de leads, pipeline comercial, automações e atendimento por
              WhatsApp com apoio de inteligência artificial. Ao criar uma conta, iniciar um período
              de teste ou utilizar qualquer funcionalidade, você declara ter lido, compreendido e
              aceito integralmente estes Termos e nossa{" "}
              <Link href="/privacy" className="text-[#C4B5FD] hover:underline">
                Política de Privacidade
              </Link>
              .
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-white">2. Cadastro, Elegibilidade e Segurança da Conta</h2>
            <p>
              Para utilizar o Flowik CRM, é necessário fornecer dados verídicos, completos e
              atualizados, além de possuir capacidade civil legal. Cada organização opera em um
              ambiente isolado (arquitetura multi-tenant com Row Level Security). O administrador
              (<span className="text-white">Owner</span>) é responsável por gerenciar os convites,
              permissões de página e revogação de acesso dos membros de sua equipe, bem como pela
              guarda confidencial das credenciais de acesso.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-white">3. Período de Teste, Planos, Renovação e Cancelamento</h2>
            <ul className="list-disc pl-5 space-y-1.5 text-zinc-400">
              <li>
                <strong className="text-zinc-200">Período de teste:</strong> novos workspaces podem
                dispor de <strong className="text-zinc-200">3 dias grátis</strong> para avaliação das
                funcionalidades incluídas no plano selecionado.
              </li>
              <li>
                <strong className="text-zinc-200">Cobrança e renovação:</strong> os planos pagos
                (mensais, anuais ou bienais, na moeda contratada) são processados pela Stripe e
                renovam-se automaticamente até o cancelamento pelo usuário no Portal de Cobrança ou
                em <em>Configurações &gt; Plano e Cobrança</em>.
              </li>
              <li>
                <strong className="text-zinc-200">Direito de arrependimento (CDC, art. 49):</strong>{" "}
                para contratações realizadas pela internet, o cliente poderá desistir em até{" "}
                <strong className="text-zinc-200">7 (sete) dias corridos</strong> a contar da
                primeira cobrança, solicitando o reembolso integral pelo canal{" "}
                <a href="mailto:support@flowik.online" className="text-[#C4B5FD] hover:underline">
                  support@flowik.online
                </a>
                .
              </li>
              <li>
                <strong className="text-zinc-200">Inadimplência:</strong> caso uma cobrança falhe, o
                workspace poderá entrar em modo somente leitura com pausa automática das automações
                de IA até a regularização do pagamento.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-white">4. Uso do WhatsApp e Conexão por QR Code</h2>
            <p>
              O cliente reconhece que a conexão de números do WhatsApp via leitura de QR Code
              utiliza integração não oficial da Meta/WhatsApp e está sujeita às políticas da própria
              plataforma de mensageria. Recomendamos fortemente o uso de um{" "}
              <strong className="text-white">número comercial dedicado</strong> e o envio de
              mensagens exclusivamente para contatos que iniciaram conversa ou concederam
              autorização prévia. É expressamente proibido utilizar a plataforma para spam, disparos
              não solicitados, fraude ou conteúdo ilícito. A Flowik não se responsabiliza por
              restrições, bloqueios ou banimentos aplicados pela Meta/WhatsApp em decorrência do
              uso ou do volume de envios do cliente.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-white">5. Inteligência Artificial e Supervisão Humana</h2>
            <p>
              Os Agentes de IA e o Assistente Flowik utilizam modelos de linguagem configurados com
              as informações, produtos, FAQs e regras cadastradas pelo próprio cliente. Respostas,
              sugestões, agendamentos e alterações propostas pela IA podem conter imprecisões e
              devem ser <strong className="text-white">revisados por humanos</strong> antes de
              decisões comerciais críticas. O cliente mantém total controle sobre o prompt, as
              integrações conectadas e a aprovação obrigatória de alterações sugeridas pelo
              Assistente Flowik.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-white">6. Titularidade dos Dados e Propriedade Intelectual</h2>
            <p>
              Todos os contatos, conversas, arquivos, catálogos de produtos, fluxos e registros
              inseridos pelo cliente pertencem exclusivamente ao cliente. O cliente concede à
              Flowik licença limitada, não exclusiva e revogável para processar esses dados
              estritamente para operar, proteger e manter o serviço contratado. A marca, interface,
              código-fonte, fluxos proprietários e documentação do Flowik CRM permanecem de
              titularidade exclusiva da Flowik.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-white">7. Uso Aceitável e Suspensão</h2>
            <p>
              É vedado tentar contornar controles de segurança, limites de plano ou isolamento
              multi-tenant, realizar engenharia reversa, explorar vulnerabilidades, revender o
              acesso sem autorização contratual ou violar direitos de terceiros e a legislação
              vigente (incluindo a LGPD). A violação grave destes Termos pode resultar na suspensão
              imediata ou encerramento da conta.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-white">8. Disponibilidade e Limitação de Responsabilidade</h2>
            <p>
              Empregamos boas práticas de engenharia, monitoramento e infraestrutura em nuvem para
              manter o Flowik CRM disponível e seguro, podendo ocorrer janelas programadas de
              manutenção ou indisponibilidades decorrentes de provedores terceiros (ex.: WhatsApp,
              Google, Stripe, provedores de IA). Na máxima extensão permitida em lei, a Flowik não
              se responsabiliza por lucros cessantes, danos indiretos ou falhas externas fora de seu
              controle razoável, limitando-se eventual indenização direta ao valor efetivamente pago
              pelo cliente nos últimos 3 (três) meses de assinatura.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-white">9. Propostas Comerciais, E-mail Marketing e Dados de Terceiros</h2>
            <ul className="list-disc pl-5 space-y-1.5 text-zinc-400">
              <li>
                <strong className="text-zinc-200">Propostas, serviços, cláusulas e assinaturas:</strong>{" "}
                o cliente é o único e exclusivo responsável jurídico pelos valores, descrições de
                serviços/mão de obra, cláusulas contratuais e eventuais campos de assinatura
                inseridos nas propostas emitidas pela plataforma. A Flowik CRM atua exclusivamente
                como ferramenta tecnológica e não presta consultoria jurídica nem responde por
                litígios entre o cliente e seus compradores.
              </li>
              <li>
                <strong className="text-zinc-200">E-mail marketing e leads:</strong> o cliente
                atua como <strong className="text-zinc-200">Controlador</strong> dos dados de seus
                leads e compromete-se a obter base legal válida antes de disparar campanhas ou
                automações, respeitar pedidos de descadastro (<em>opt-out</em>), não coletar dados
                sensíveis (LGPD art. 11) sem autorização legal específica e não tratar dados de
                crianças ou adolescentes (LGPD art. 14) sem consentimento expresso dos responsáveis
                legais.
              </li>
              <li>
                <strong className="text-zinc-200">Políticas da Meta:</strong> ao conectar Meta Ads,
                Instagram ou Facebook, o cliente concorda também com os Termos da Plataforma Meta e
                pode revogar o acesso e solicitar a exclusão dos dados conforme descrito na{" "}
                <Link href="/privacy#meta-politicas" className="text-[#C4B5FD] hover:underline">
                  Política de Privacidade
                </Link>
                .
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-white">10. Privacidade e Proteção de Dados (LGPD)</h2>
            <p>
              O tratamento de dados pessoais segue integralmente a Lei Geral de Proteção de Dados
              (Lei nº 13.709/2018) e está detalhado em nossa{" "}
              <Link href="/privacy" className="text-[#C4B5FD] hover:underline">
                Política de Privacidade
              </Link>
              . O cliente pode exportar ou solicitar a eliminação dos dados do seu workspace a
              qualquer momento pelos canais oficiais.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-white">11. Alterações, Foro e Contato Oficial</h2>
            <p>
              Estes Termos podem ser atualizados periodicamente para refletir evoluções do produto
              ou exigências legais; alterações relevantes serão comunicadas por e-mail ou aviso na
              plataforma. Aplica-se a legislação da República Federativa do Brasil, elegendo-se o
              foro do domicílio do usuário consumidor quando aplicável, ou da sede da Flowik nos
              demais casos empresariais.
            </p>
            <p className="text-zinc-400">
              Suporte e questões jurídicas:{" "}
              <a href="mailto:support@flowik.online" className="text-[#C4B5FD] hover:underline">
                support@flowik.online
              </a>{" "}
              · WhatsApp oficial: +55 41 98785-0821.
            </p>
          </section>
        </div>
      </main>
      <FooterSection showCta={false} />
    </div>
  );
}
