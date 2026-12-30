import type { Metadata } from "next";
import Link from "next/link";
import { Navbar } from "@/components/landing/Navbar";
import { FooterSection } from "@/components/landing/FooterSection";

export const metadata: Metadata = {
  title: "Política de Privacidade (LGPD)",
  description:
    "Saiba quais dados o Flowik CRM coleta, para que usamos, por quanto tempo guardamos, com quem compartilhamos e como falar com nosso DPO.",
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
            Em conformidade com a LGPD (Lei nº 13.709/2018) e diretrizes da ANPD · Atualizada em 30 de dezembro de 2026
          </p>
        </div>

        <div className="space-y-8 text-sm text-zinc-300 leading-relaxed">
          <section className="space-y-2.5">
            <h2 className="text-base font-semibold text-white">1. Papéis no Tratamento de Dados</h2>
            <p>
              Para os fins da Lei Geral de Proteção de Dados (LGPD, Lei nº 13.709/2018):
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-zinc-400">
              <li>
                <strong className="text-zinc-200">Dados da conta, faturamento e programa de associados:</strong>{" "}
                a Flowik atua como <strong className="text-zinc-200">Controladora</strong>, utilizando
                esses dados para autenticação, segurança, cobrança, suporte e cumprimento de
                obrigações legais.
              </li>
              <li>
                <strong className="text-zinc-200">Dados de leads, conversas, mídias e agendamentos inseridos no CRM:</strong>{" "}
                a empresa cliente atua como <strong className="text-zinc-200">Controladora</strong>{" "}
                e a Flowik atua estritamente como <strong className="text-zinc-200">Operadora</strong>,
                tratando os dados apenas conforme as instruções do cliente para operar o CRM e as
                automações configuradas.
              </li>
            </ul>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-semibold text-white">2. Quais Dados Coletamos e Para Que Usamos</h2>
            <ul className="list-disc pl-5 space-y-1.5 text-zinc-400">
              <li>
                <strong className="text-zinc-200">Cadastro e autenticação:</strong> nome, e-mail,
                telefone, idioma, fuso horário, foto de perfil, hash de senha e fator de
                autenticação em dois fatores (2FA TOTP) para criar sua conta, proteger o acesso e
                enviar códigos de 6 dígitos (execução de contrato, LGPD art. 7º, V).
              </li>
              <li>
                <strong className="text-zinc-200">Programa de associados (quando aderido):</strong>{" "}
                CPF ou CNPJ, chave PIX e endereço físico, utilizados exclusivamente para validação
                de repasses financeiros e envio de placas de premiação (execução de contrato e
                obrigação fiscal, art. 7º, II e V).
              </li>
              <li>
                <strong className="text-zinc-200">Operação comercial no CRM:</strong> leads,
                contatos, histórico de mensagens (WhatsApp, Instagram, Facebook, e-mail), áudios,
                compromissos, produtos, FAQs e configurações do Agente de IA para automatizar o
                atendimento multi-canal do próprio cliente.
              </li>
              <li>
                <strong className="text-zinc-200">Segurança e prevenção a fraudes:</strong> endereço
                IP, registros de acesso, eventos críticos de segurança e logs de erro sanitizados
                (sem senhas ou chaves secretas) para auditar invasões, proteger contas e manter a
                estabilidade da plataforma (obrigação legal e legítimo interesse, art. 7º, II e IX).
              </li>
              <li>
                <strong className="text-zinc-200">Integrações opcionais via OAuth 2.0:</strong>{" "}
                Google Calendar, Google Sheets, Gmail, Google Meu Negócio e Meta (Instagram,
                Facebook e Meta Ads), acessados somente após consentimento explícito e revogável
                pelo usuário (art. 7º, I).
              </li>
              <li>
                <strong className="text-zinc-200">Rastreamento de funil e ofertas (pixel):</strong>{" "}
                parâmetros de campanha (UTM / fbclid) e eventos de navegação coletados{" "}
                <strong className="text-zinc-200">somente após o aceite explícito</strong> no banner
                de cookies (opt-in conforme orientações da ANPD).
              </li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-base font-semibold text-white">3. Por Quanto Tempo Guardamos os Dados</h2>
            <p className="text-zinc-400">
              Ao excluir sua conta, seus dados pessoais e sensíveis são apagados ou anonimizados
              imediatamente. Mantemos apenas o estritamente exigido pela legislação brasileira:
            </p>
            <div className="overflow-x-auto rounded-xl border border-white/10">
              <table className="w-full text-left text-xs">
                <thead className="bg-white/[0.04] text-zinc-200 border-b border-white/10">
                  <tr>
                    <th className="p-3 font-semibold">Categoria de dados</th>
                    <th className="p-3 font-semibold">Prazo de retenção</th>
                    <th className="p-3 font-semibold">Fundamento legal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10 text-zinc-400">
                  <tr>
                    <td className="p-3">Perfil, CPF/CNPJ, PIX, endereço, respostas de onboarding e tokens</td>
                    <td className="p-3 text-zinc-200">Enquanto a conta estiver ativa (apagados ao excluir)</td>
                    <td className="p-3">LGPD art. 15 e art. 18, VI</td>
                  </tr>
                  <tr>
                    <td className="p-3">Leads, mensagens, agenda e dados de workspaces exclusivos</td>
                    <td className="p-3 text-zinc-200">Enquanto a conta estiver ativa (apagados ao excluir)</td>
                    <td className="p-3">Execução de contrato / término de tratamento</td>
                  </tr>
                  <tr>
                    <td className="p-3">Códigos de verificação por e-mail (OTP de 6 dígitos)</td>
                    <td className="p-3 text-zinc-200">Expiração em 10 minutos (ou bloqueio após 5 erros)</td>
                    <td className="p-3">Minimização e segurança (LGPD art. 6º, III e VII)</td>
                  </tr>
                  <tr>
                    <td className="p-3">Registros de acesso e logs de segurança anonimizados</td>
                    <td className="p-3 text-zinc-200">6 meses</td>
                    <td className="p-3">Marco Civil da Internet (Lei nº 12.965/2014, art. 15)</td>
                  </tr>
                  <tr>
                    <td className="p-3">Notas fiscais, cobranças e pagamentos</td>
                    <td className="p-3 text-zinc-200">5 anos</td>
                    <td className="p-3">CTN art. 174 / Código Civil art. 206 / LGPD art. 16, I</td>
                  </tr>
                  <tr>
                    <td className="p-3">Comprovante de exclusão LGPD e aceites de termos</td>
                    <td className="p-3 text-zinc-200">5 anos</td>
                    <td className="p-3">Prestação de contas e defesa de direitos (LGPD art. 16, I e art. 37)</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-semibold text-white">4. Com Quem Compartilhamos (Suboperadores)</h2>
            <p className="text-zinc-400">
              Não vendemos nem alugamos dados pessoais. Compartilhamos apenas o mínimo necessário
              com fornecedores essenciais de infraestrutura sob padrões rígidos de segurança e
              cláusulas compatíveis com a LGPD (incluindo transferências internacionais protegidas):
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-zinc-400">
              <li><strong className="text-zinc-200">Supabase:</strong> banco de dados PostgreSQL com Row Level Security (RLS), autenticação e armazenamento privado.</li>
              <li><strong className="text-zinc-200">Cloudflare:</strong> hospedagem, CDN, proteção DDoS e segurança de borda.</li>
              <li><strong className="text-zinc-200">Stripe:</strong> processamento seguro de pagamentos e assinaturas (não armazenamos números completos de cartão).</li>
              <li><strong className="text-zinc-200">Resend:</strong> envio de e-mails transacionais, códigos OTP de 6 dígitos e alertas de segurança.</li>
              <li><strong className="text-zinc-200">Google APIs (Google Cloud / Workspace):</strong> Calendar, Sheets, Gmail e Google Business Profile, quando conectados pelo usuário.</li>
              <li><strong className="text-zinc-200">Meta Platforms:</strong> Instagram, Facebook e Meta Ads, quando conectados pelo usuário.</li>
              <li><strong className="text-zinc-200">Provedores de IA (LLMs) e mensageria WhatsApp (WAHA):</strong> processamento isolado das respostas configuradas para o workspace.</li>
            </ul>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-semibold text-white">5. Cookies e Regras da ANPD</h2>
            <p className="text-zinc-400">
              Seguimos integralmente as recomendações da Autoridade Nacional de Proteção de Dados
              (ANPD): cookies estritamente necessários funcionam apenas para manter sua sessão e
              segurança. Cookies de métricas, rastreamento de funil (pixel de ofertas) e marketing
              permanecem <strong className="text-zinc-200">bloqueados por padrão</strong> e só são
              ativados se você clicar explicitamente em <strong className="text-zinc-200">Aceitar todos</strong>{" "}
              ou habilitar a categoria em <strong className="text-zinc-200">Configurar preferências</strong>.
              Você pode revogar ou alterar sua escolha a qualquer momento pelo link{" "}
              <strong className="text-zinc-200">Preferências de cookies</strong> no rodapé do site.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-semibold text-white">6. Segurança Técnica e Controle de Acesso</h2>
            <ul className="list-disc pl-5 space-y-1.5 text-zinc-400">
              <li>Isolamento estrito entre empresas (multi-tenant) via Row Level Security (RLS) no PostgreSQL.</li>
              <li>Criptografia em trânsito (HTTPS/TLS) e de segredos/tokens OAuth em repouso (AES-256-GCM).</li>
              <li>Autenticação em dois fatores (2FA via Google Authenticator / TOTP) com bloqueio obrigatório até validação do código.</li>
              <li>Limite de tentativas e bloqueio progressivo contra força bruta no login e em códigos OTP de 6 dígitos (10 minutos, máximo de 5 erros).</li>
              <li>Reautenticação por senha e aviso imediato no e-mail anterior ao alterar e-mail ou senha.</li>
              <li>Auditoria de acessos ao painel com registro de último login e revogação imediata de membros e sessões.</li>
            </ul>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-semibold text-white">7. E-mail Marketing, Dados Sensíveis e Menores (LGPD art. 11 e 14)</h2>
            <ul className="list-disc pl-5 space-y-1.5 text-zinc-400">
              <li>
                <strong className="text-zinc-200">E-mail marketing e comunicações:</strong> ao usar
                campanhas, sequências de boas-vindas ou e-mails automatizados pelo CRM, a{" "}
                <strong className="text-zinc-200">empresa cliente (Controladora)</strong> é
                integralmente responsável por possuir base legal válida (como consentimento ou
                legítimo interesse) para contatar seus destinatários e respeitar o link obrigatório
                de descadastro (<em>opt-out</em>). A Flowik atua apenas como Operadora técnica.
              </li>
              <li>
                <strong className="text-zinc-200">Dados pessoais sensíveis (art. 11):</strong> a
                plataforma não solicita nem recomenda a coleta de dados sensíveis (saúde, biometria,
                origem racial, religião, orientação sexual ou dados políticos). Caso o cliente decida
                tratá-los dentro do CRM, assume responsabilidade exclusiva por coletar base legal
                específica, consentimento destacado e medidas de segurança compatíveis.
              </li>
              <li>
                <strong className="text-zinc-200">Crianças e adolescentes (art. 14):</strong> o
                cadastro na plataforma é destinado exclusivamente a maiores de 18 anos. É vedado ao
                cliente inserir ou abordar menores de idade sem o consentimento específico e em
                destaque de ao menos um dos pais ou responsável legal, sendo essa verificação de
                responsabilidade exclusiva do cliente Controlador.
              </li>
              <li>
                <strong className="text-zinc-200">Propostas comerciais e cláusulas:</strong> todo o
                conteúdo inserido em propostas, serviços, preços, cláusulas contratuais e campos de
                assinatura é de inteira responsabilidade jurídica do emissor, sem qualquer vínculo
                ou garantia jurídica por parte da Flowik.
              </li>
            </ul>
          </section>

          <section id="meta-politicas" className="space-y-2.5 scroll-mt-28">
            <h2 className="text-base font-semibold text-white">8. Integração com a Meta (Meta Ads, Instagram e Facebook)</h2>
            <p className="text-zinc-400">
              Em conformidade com as <strong className="text-zinc-200">Políticas da Plataforma Meta</strong>,
              quando você conecta sua conta Meta Ads, Página do Facebook ou Perfil Profissional do
              Instagram ao Flowik CRM:
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-zinc-400">
              <li>
                <strong className="text-zinc-200">Dados acessados:</strong> apenas os dados
                explicitamente autorizados no fluxo OAuth da Meta (identificadores da conta/página,
                campanhas, conjuntos, anúncios, métricas de desempenho, mensagens do Inbox/Direct e
                comentários públicos em publicações e lives).
              </li>
              <li>
                <strong className="text-zinc-200">Finalidade estrita:</strong> exibir relatórios e
                atribuição de funil no seu próprio workspace, responder mensagens e comentários por
                meio das automações configuradas por você. Nunca vendemos dados da Meta nem os
                utilizamos para treinar modelos públicos ou para fins de publicidade própria.
              </li>
              <li>
                <strong className="text-zinc-200">Revogação de acesso:</strong> você pode desconectar
                a integração a qualquer momento em <em>Integrações</em> dentro do CRM ou revogar o
                aplicativo diretamente em{" "}
                <a
                  href="https://www.facebook.com/settings?tab=business_tools"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#C4B5FD] hover:underline"
                >
                  Configurações de Integrações Comerciais da Meta
                </a>
                .
              </li>
            </ul>
            <div id="exclusao-meta" className="rounded-xl border border-white/10 bg-white/[0.03] p-4 space-y-1.5 scroll-mt-28">
              <p className="text-xs font-semibold text-white">
                Instruções de Exclusão de Dados da Meta (Data Deletion)
              </p>
              <p className="text-xs text-zinc-400">
                Para excluir permanentemente os dados obtidos via Facebook, Instagram ou Meta Ads:
                (1) acesse <em>Integrações</em> no Flowik CRM e desconecte a conta Meta (ou exclua
                sua conta em <em>Configurações &gt; Meu Perfil &gt; Zona de perigo</em>); ou
                (2) envie um e-mail para{" "}
                <a href="mailto:support@flowik.online" className="text-[#C4B5FD] hover:underline">
                  support@flowik.online
                </a>{" "}
                com o assunto <strong className="text-zinc-200">&quot;Exclusão de Dados Meta&quot;</strong>{" "}
                informando o e-mail da conta. Todos os tokens e registros vinculados serão eliminados
                em até 72 horas.
              </p>
            </div>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-semibold text-white">9. Seus Direitos (LGPD, art. 18)</h2>
            <p className="text-zinc-400">
              Você pode solicitar confirmação de tratamento, acesso, correção, portabilidade
              (exportação em JSON dentro do CRM em{" "}
              <strong className="text-zinc-200">Configurações &gt; Privacidade e Segurança</strong>),
              anonimização, bloqueio, revogação de consentimento e exclusão definitiva da conta com
              eliminação imediata dos dados pessoais (em{" "}
              <strong className="text-zinc-200">Meu Perfil &gt; Zona de perigo</strong>).
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-semibold text-white">10. Contato e Encarregado de Dados (DPO)</h2>
            <p className="text-zinc-400">
              Para exercer direitos, tirar dúvidas sobre esta Política, solicitar recuperação de
              acesso 2FA ou reportar qualquer incidente de segurança, fale diretamente com nosso
              Encarregado de Proteção de Dados (DPO):
            </p>
            <ul className="list-disc pl-5 space-y-1 text-zinc-300">
              <li>
                E-mail oficial:{" "}
                <a href="mailto:support@flowik.online" className="text-[#C4B5FD] hover:underline">
                  support@flowik.online
                </a>
              </li>
              <li>
                WhatsApp de suporte:{" "}
                <a
                  href="https://wa.me/5541987850821"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#C4B5FD] hover:underline"
                >
                  +55 41 98785-0821
                </a>
              </li>
              <li>
                Consulte também nossos{" "}
                <Link href="/terms" className="text-[#C4B5FD] hover:underline">
                  Termos de Uso
                </Link>
                .
              </li>
            </ul>
          </section>
        </div>
      </main>
      <FooterSection showCta={false} />
    </div>
  );
}
