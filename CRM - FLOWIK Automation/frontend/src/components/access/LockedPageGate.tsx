import { useNavigate } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, Check, Lock } from 'lucide-react'
import { useAccess } from '@/contexts/AccessContext'

const FALLBACK_PAGE_COPY: Record<
  string,
  { title: string; description: string; benefits: string[] }
> = {
  activities: {
    title: 'Transbordo Inteligente (Activities)',
    description:
      'Centralize todos os leads em que a IA precisou de ajuda humana ou não soube responder uma dúvida. Cards coloridos por prioridade e alertas em tempo real garantem que nenhuma venda escape.',
    benefits: [
      'Cards diferenciados por cor: ajuda da IA vs pergunta não respondida',
      'Notificações instantâneas no menu e no navegador ao surgir novo transbordo',
      'Assuma a conversa em 1 clique e retome a IA quando finalizar',
    ],
  },
  fluxos: {
    title: 'Fluxos de Automação Visual',
    description:
      'Desenhe jornadas automáticas sem escrever código. Combine gatilhos, condições e ações para qualificar leads, aplicar tags, disparar follow-ups e mover oportunidades no funil 24/7.',
    benefits: [
      'Gatilhos, condições e ações visuais em estilo no-code',
      'Follow-ups, tags e mudanças de etapa automáticas',
      'Modelos prontos para acelerar vendas e suporte no WhatsApp',
    ],
  },
  assistente: {
    title: 'Assistente de IA Flowik',
    description:
      'Seu copiloto dedicado dentro do CRM. Ele analisa seu funil em tempo real, responde dúvidas operacionais e propõe ajustes em agentes, fluxos e configurações — sempre mediante sua aprovação explícita.',
    benefits: [
      'Acesso contextual e isolado ao funil, leads e métricas do seu workspace',
      'Edita agentes, fluxos e regras do CRM somente com sua confirmação',
      'Sugere integrações úteis diretamente no chat para escalar sua operação',
    ],
  },
  funil: {
    title: 'Funil de Vendas com IA',
    description:
      'Defina cada etapa do seu processo comercial, objetivos e regras de qualificação. Seu agente de IA obedece automaticamente a essas especificações para avançar leads de frios a quentes.',
    benefits: [
      'Etapas personalizadas com instruções claras seguidas pelo agente de IA',
      'Avanço automático de oportunidades e temperatura conforme o engajamento',
      'Alinhamento total entre atendimento humano e qualificação automatizada',
    ],
  },
  relatorios: {
    title: 'Relatórios e Performance Comercial',
    description:
      'Acompanhe taxas de conversão, tempo de resposta, desempenho da IA versus equipe humana e gargalos do funil em tempo real para tomar decisões baseadas em dados.',
    benefits: [
      'Métricas completas de conversão, SLA e volume por período',
      'Comparativo de eficiência entre atendimento por IA e humano',
      'Exportação de relatórios gerenciais para análise executiva',
    ],
  },
  equipe: {
    title: 'Equipes, Permissões e Distribuição de Leads',
    description:
      'Crie equipes personalizadas com missão e identidade própria, convide membros por e-mail via Resend, defina exatamente quais páginas cada pessoa acessa e distribua leads do WhatsApp automaticamente.',
    benefits: [
      'Múltiplas equipes com cor, missão, visão e valores personalizados',
      'Convites por e-mail personalizado e controle granular de páginas por usuário',
      'Distribuição automática (round-robin) de novos leads do WhatsApp',
    ],
  },
  auditoria: {
    title: 'Trilha de Auditoria',
    description:
      'Acompanhe o histórico completo de alterações, acessos e eventos de segurança realizados no seu workspace para governança total e conformidade com a LGPD.',
    benefits: [
      'Registro detalhado de quem alterou o quê e quando',
      'Filtros por usuário, ação e período',
      'Apoio à conformidade e segurança corporativa',
    ],
  },
}

export function LockedPageGate({ slug }: { slug: string }) {
  const { getPageMeta } = useAccess()
  const navigate = useNavigate()
  const reduceMotion = useReducedMotion()
  const meta = getPageMeta(slug)
  const fallback = FALLBACK_PAGE_COPY[slug]

  const title = meta?.titulo_bloqueio || fallback?.title || meta?.nome || 'Recurso dos planos pagos'
  const description =
    meta?.descricao ||
    fallback?.description ||
    'Desbloqueie esta página e todos os módulos avançados de automação e gestão fazendo upgrade.'
  const benefits =
    Array.isArray(meta?.beneficios) && meta.beneficios.length > 0
      ? meta.beneficios
      : fallback?.benefits || [
          'Acesso completo a todos os módulos do Flowik CRM',
          'Automação avançada e relatórios em tempo real',
          'Sem perda dos dados já criados no período de teste',
        ]

  return (
    <div className="relative p-5 sm:p-8 max-w-[1200px] mx-auto min-h-[calc(100vh-80px)] flex items-center justify-center overflow-hidden">
      {/* Blurred illustrative skeleton preview behind the gate */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-5 sm:inset-8 grid grid-cols-1 md:grid-cols-3 gap-4 opacity-30 blur-[3px]"
      >
        <div className="md:col-span-3 h-14 rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)]" />
        <div className="h-36 rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)]" />
        <div className="h-36 rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)]" />
        <div className="h-36 rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)]" />
        <div className="md:col-span-2 h-64 rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)]" />
        <div className="h-64 rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)]" />
      </div>

      <motion.div
        initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: reduceMotion ? 0.15 : 0.32, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 w-full max-w-[540px] rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-7 sm:p-8 space-y-6 text-center"
      >
        <motion.div
          animate={reduceMotion ? undefined : { y: [0, -3, 0] }}
          transition={
            reduceMotion
              ? undefined
              : { duration: 2.8, repeat: Infinity, ease: 'easeInOut' }
          }
          className="mx-auto w-14 h-14 rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] flex items-center justify-center text-[var(--crm-text)]"
        >
          <Lock className="w-6 h-6 stroke-[1.75]" />
        </motion.div>

        <div className="space-y-2">
          <span className="inline-flex items-center rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-1 text-[12px] font-medium text-[var(--crm-text-muted)]">
            Disponível nos planos pagos
          </span>
          <h1 className="text-[24px] leading-[31px] font-semibold tracking-[-0.015em] text-[var(--crm-text)]">
            {title}
          </h1>
          <p className="text-[14px] leading-[21px] text-[var(--crm-text-muted)]">
            {description}
          </p>
        </div>

        <ul className="text-left rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] divide-y divide-[var(--crm-border)]">
          {benefits.map((item) => (
            <li key={item} className="flex items-start gap-3 px-4 py-3 text-[13px] text-[var(--crm-text)]">
              <Check className="w-4 h-4 text-[#40C4AA] shrink-0 mt-0.5" />
              <span>{item}</span>
            </li>
          ))}
        </ul>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => navigate('/configuracoes?tab=billing')}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--crm-accent)] hover:bg-[var(--crm-accent-hover)] px-5 py-2.5 text-[14px] font-semibold text-white transition-colors cursor-pointer"
          >
            <span>Assinar plano e desbloquear</span>
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="w-full sm:w-auto inline-flex items-center justify-center rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] hover:bg-[var(--crm-border)] px-5 py-2.5 text-[14px] font-medium text-[var(--crm-text)] transition-colors cursor-pointer"
          >
            Voltar ao Dashboard
          </button>
        </div>
      </motion.div>
    </div>
  )
}
