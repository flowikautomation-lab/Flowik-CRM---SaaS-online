import Link from "next/link";
import { CrmBrandLogo } from "@/components/crm/CrmBrandLogo";

export const metadata = {
  title: "Política de Privacidade das Extensões — Flowik CRM",
  description:
    "Informações de privacidade, segurança e governança de dados para extensões compatíveis com o Flowik CRM.",
};

export default function PrivacidadeExtensoesPage() {
  return (
    <main className="min-h-screen bg-[#0D0D12] text-[#F8F9FB] py-12 px-4 sm:px-6">
      <article className="max-w-3xl mx-auto space-y-8">
        <div className="flex items-center justify-between gap-4 border-b border-[#272835] pb-6">
          <CrmBrandLogo />
          <Link href="/privacy" className="text-sm text-[#40C4AA] hover:underline">
            Política de Privacidade Geral
          </Link>
        </div>

        <header className="space-y-2">
          <h1 className="text-3xl font-semibold">
            Política de Privacidade — Extensões Chrome Flowik CRM
          </h1>
          <p className="text-sm text-[#A4ABB8]">
            Última atualização: 22 de dezembro de 2026
          </p>
        </header>

        <section className="space-y-3 rounded-2xl border border-[#272835] bg-[#14161F] p-6">
          <h2 className="text-lg font-semibold">1. Assistente de Reuniões</h2>
          <p className="text-sm text-[#A4ABB8] leading-relaxed">
            A captura de áudio ocorre exclusivamente após ação explícita do usuário e confirmação de
            que os participantes foram avisados. Nenhum arquivo de áudio é armazenado nos servidores
            da Flowik. Apenas o texto transcrito e os resumos gerados ficam vinculados ao workspace
            do usuário autorizado, protegidos por Row Level Security (RLS) e com opção de exclusão.
          </p>
        </section>

        <section className="space-y-3 rounded-2xl border border-[#272835] bg-[#14161F] p-6">
          <h2 className="text-lg font-semibold">2. Coleta e Prospecção de Dados Públicos</h2>
          <p className="text-sm text-[#A4ABB8] leading-relaxed">
            Os dados comerciais revisados e importados pelo usuário são armazenados exclusivamente no
            workspace da própria conta. O usuário é o único responsável por possuir base legal
            adequada conforme a LGPD (Lei nº 13.709/2018), por respeitar pedidos de descadastro e
            por cumprir os termos das plataformas de terceiros envolvidas.
          </p>
        </section>

        <section className="space-y-3 rounded-2xl border border-[#272835] bg-[#14161F] p-6">
          <h2 className="text-lg font-semibold">3. Segurança e Credenciais</h2>
          <p className="text-sm text-[#A4ABB8] leading-relaxed">
            Nenhuma chave secreta de servidor ou provedor externo é embutida nas extensões. O
            pareamento utiliza código temporário de uso único e tokens individuais cujo hash SHA-256
            é validado no servidor em cada requisição. Dispositivos conectados podem ser revogados a
            qualquer momento.
          </p>
        </section>

        <footer className="text-xs text-[#808897] pt-4 border-t border-[#272835] flex flex-wrap justify-between gap-2">
          <span>
            Dúvidas de privacidade ou LGPD:{" "}
            <a href="mailto:support@flowik.online" className="text-[#40C4AA] hover:underline">
              support@flowik.online
            </a>
          </span>
          <Link href="/terms" className="hover:underline">
            Termos de Uso
          </Link>
        </footer>
      </article>
    </main>
  );
}
