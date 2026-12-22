import Link from "next/link";
import { CrmBrandLogo } from "@/components/crm/CrmBrandLogo";

export const metadata = {
  title: "Política de Privacidade das Extensões — Flowik CRM",
  description:
    "Política de privacidade e instruções de instalação das extensões Assistente de Reuniões (Google Meet) e Captação de Leads (Google Maps) do Flowik CRM.",
};

export default function PrivacidadeExtensoesPage() {
  return (
    <main className="min-h-screen bg-[#0D0D12] text-[#F8F9FB] py-12 px-4 sm:px-6">
      <article className="max-w-3xl mx-auto space-y-8">
        <div className="flex items-center justify-between gap-4 border-b border-[#272835] pb-6">
          <CrmBrandLogo />
          <Link
            href="/crm/integracoes"
            className="text-sm text-[#40C4AA] hover:underline"
          >
            Voltar para Integrações
          </Link>
        </div>

        <header className="space-y-2">
          <h1 className="text-3xl font-semibold">
            Política de Privacidade — Extensões Chrome Flowik CRM
          </h1>
          <p className="text-sm text-[#A4ABB8]">
            Última atualização: 21 de dezembro de 2026
          </p>
        </header>

        <section className="space-y-3 rounded-2xl border border-[#272835] bg-[#14161F] p-6">
          <h2 className="text-lg font-semibold">1. Assistente de Reuniões (Google Meet)</h2>
          <p className="text-sm text-[#A4ABB8] leading-relaxed">
            A extensão captura áudio da aba e do microfone <strong>somente após clique explícito do usuário</strong> e confirmação de que os participantes foram avisados.
            <strong> Nenhum arquivo de áudio é armazenado</strong> nos servidores da Flowik. Apenas o texto transcrito e o relatório gerado ficam vinculados ao workspace do usuário, com isolamento por Row Level Security (RLS) e opção de exclusão a qualquer momento.
          </p>
        </section>

        <section className="space-y-3 rounded-2xl border border-[#272835] bg-[#14161F] p-6">
          <h2 className="text-lg font-semibold">2. Captação de Leads (Google Maps)</h2>
          <p className="text-sm text-[#A4ABB8] leading-relaxed">
            Os dados públicos revisados e enviados pelo usuário (nome da empresa, telefone, categoria, endereço, site, avaliação e URL) são armazenados exclusivamente no workspace do próprio cliente. Respeitamos pedidos de descadastro (<code>SAIR</code>) automaticamente na fila de envio. O usuário é responsável por possuir base legal (LGPD) e por cumprir os termos do Google Maps e políticas do WhatsApp.
          </p>
        </section>

        <section className="space-y-3 rounded-2xl border border-[#272835] bg-[#14161F] p-6">
          <h2 className="text-lg font-semibold">3. Segurança e Credenciais</h2>
          <p className="text-sm text-[#A4ABB8] leading-relaxed">
            Nenhuma chave secreta da Flowik ou de terceiros é embutida nas extensões. O pareamento usa código descartável de 10 minutos e um token por dispositivo cujo hash SHA-256 é validado em cada chamada ao servidor. Dispositivos podem ser revogados imediatamente em <strong>Integrações</strong>.
          </p>
        </section>

        <section
          id="instalar-meet"
          className="space-y-3 rounded-2xl border border-[#272835] bg-[#14161F] p-6"
        >
          <h2 className="text-lg font-semibold">
            4. Instalação em modo desenvolvedor (pré-Chrome Web Store)
          </h2>
          <ol className="list-decimal list-inside text-sm text-[#A4ABB8] space-y-1.5">
            <li>Abra <code>chrome://extensions</code> no Google Chrome.</li>
            <li>Ative a chave <strong>Modo do desenvolvedor</strong> no canto superior direito.</li>
            <li>Clique em <strong>Carregar sem compactação</strong>.</li>
            <li id="instalar-maps">
              Selecione a pasta <code>extensions/meet-assistant/dist</code> (Meet) ou{" "}
              <code>extensions/maps-leads/dist</code> (Google Maps).
            </li>
            <li>Abra o side panel da extensão e cole o código gerado em <strong>Integrações</strong> no CRM.</li>
          </ol>
        </section>

        <footer className="text-xs text-[#808897] pt-4 border-t border-[#272835]">
          Dúvidas de privacidade ou LGPD: support@flowik.online
        </footer>
      </article>
    </main>
  );
}
