import { useNavigate } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import {
  Activity,
  ArrowRight,
  BarChart3,
  Bot,
  Check,
  GitBranch,
  Lock,
  Repeat,
  ShieldCheck,
  SlidersHorizontal,
  Users,
} from 'lucide-react'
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
      'Seu copiloto dedicado dentro do CRM. Ele analisa seu funil em tempo real, responde dúvidas operacionais e propõe ajustes em agentes, fluxos e configurações, sempre mediante sua aprovação explícita.',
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
  followup: {
    title: 'FollowUp Automático com IA',
    description:
      'Recupere leads que esfriaram, pararam de responder ou desmarcaram reuniões com cadências inteligentes enviadas automaticamente no WhatsApp.',
    benefits: [
      'Gatilhos por falta de resposta, temperatura fria ou reunião cancelada',
      'Mensagens personalizadas pela IA respeitando horário comercial',
      'Fila em tempo real com histórico, cancelamento e reenvio em 1 clique',
    ],
  },
}

const PAGE_ICON_META: Record<
  string,
  {
    icon: React.ComponentType<{ className?: string }>
    glow: string
    tint: string
    border: string
  }
> = {
  activities: {
    icon: Activity,
    glow: 'rgba(245, 158, 11, 0.32)',
    tint: '#FBBF24',
    border: 'rgba(251, 191, 36, 0.32)',
  },
  followup: {
    icon: Repeat,
    glow: 'rgba(16, 185, 129, 0.32)',
    tint: '#34D399',
    border: 'rgba(52, 211, 153, 0.32)',
  },
  fluxos: {
    icon: GitBranch,
    glow: 'rgba(6, 182, 212, 0.34)',
    tint: '#22D3EE',
    border: 'rgba(34, 211, 238, 0.32)',
  },
  assistente: {
    icon: Bot,
    glow: 'rgba(59, 130, 246, 0.38)',
    tint: '#60A5FA',
    border: 'rgba(96, 165, 250, 0.34)',
  },
  funil: {
    icon: SlidersHorizontal,
    glow: 'rgba(64, 196, 170, 0.34)',
    tint: '#40C4AA',
    border: 'rgba(64, 196, 170, 0.32)',
  },
  relatorios: {
    icon: BarChart3,
    glow: 'rgba(56, 189, 248, 0.34)',
    tint: '#38BDF8',
    border: 'rgba(56, 189, 248, 0.32)',
  },
  equipe: {
    icon: Users,
    glow: 'rgba(37, 99, 235, 0.36)',
    tint: '#60A5FA',
    border: 'rgba(96, 165, 250, 0.32)',
  },
  auditoria: {
    icon: ShieldCheck,
    glow: 'rgba(16, 185, 129, 0.34)',
    tint: '#34D399',
    border: 'rgba(52, 211, 153, 0.32)',
  },
}

function AnimatedLockedPageIcon({ slug }: { slug: string }) {
  const reduceMotion = useReducedMotion()
  const meta = PAGE_ICON_META[slug] || {
    icon: Lock,
    glow: 'rgba(59, 130, 246, 0.34)',
    tint: '#60A5FA',
    border: 'rgba(255, 255, 255, 0.16)',
  }
  const Icon = meta.icon

  return (
    <div className="relative mx-auto w-20 h-20 flex items-center justify-center">
      {/* Subtle breathing outer radial glow (Resend-inspired glossy icon tile) */}
      <motion.div
        aria-hidden="true"
        animate={
          reduceMotion
            ? undefined
            : { scale: [0.95, 1.08, 0.95], opacity: [0.55, 0.9, 0.55] }
        }
        transition={
          reduceMotion
            ? undefined
            : { duration: 3.4, repeat: Infinity, ease: 'easeInOut' }
        }
        className="absolute inset-0 rounded-3xl blur-xl"
        style={{ background: meta.glow }}
      />

      {/* Glossy dark layered squircle tile */}
      <motion.div
        animate={reduceMotion ? undefined : { y: [0, -3.5, 0] }}
        transition={
          reduceMotion
            ? undefined
            : { duration: 3.1, repeat: Infinity, ease: 'easeInOut' }
        }
        className="relative w-16 h-16 rounded-2xl flex items-center justify-center overflow-hidden shadow-[0_14px_34px_rgba(0,0,0,0.48),inset_0_1px_0_rgba(255,255,255,0.28)]"
        style={{
          background:
            'linear-gradient(155deg, rgba(32, 36, 52, 0.96) 0%, rgba(13, 15, 23, 0.98) 100%)',
          border: `1px solid ${meta.border}`,
        }}
      >
        {/* Top inner specular reflection */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-1/2"
          style={{
            background:
              'linear-gradient(180deg, rgba(255,255,255,0.14) 0%, rgba(255,255,255,0) 100%)',
          }}
        />

        {/* Animated diagonal light sheen */}
        {!reduceMotion && (
          <motion.div
            aria-hidden="true"
            initial={{ x: '-140%' }}
            animate={{ x: '160%' }}
            transition={{
              duration: 2.8,
              repeat: Infinity,
              repeatDelay: 2.2,
              ease: 'easeInOut',
            }}
            className="pointer-events-none absolute inset-y-0 w-7 -skew-x-12 bg-gradient-to-r from-transparent via-white/25 to-transparent"
          />
        )}

        <motion.div
          animate={
            reduceMotion
              ? undefined
              : { scale: [1, 1.06, 1], opacity: [0.92, 1, 0.92] }
          }
          transition={
            reduceMotion
              ? undefined
              : { duration: 2.6, repeat: Infinity, ease: 'easeInOut' }
          }
          style={{ color: meta.tint }}
          className="relative z-10"
        >
          <Icon className="w-7 h-7 stroke-[1.85]" />
        </motion.div>
      </motion.div>

      {/* Crisp floating lock pill badge */}
      <span
        className="absolute bottom-1 right-1 z-20 w-6 h-6 rounded-full border border-white/20 bg-[#12141D] flex items-center justify-center text-[#E2E8F0] shadow-lg"
        aria-hidden="true"
      >
        <Lock className="w-3 h-3 stroke-[2.2]" />
      </span>
    </div>
  )
}

export function LockedPageGate({
  slug,
  overlay = false,
}: {
  slug: string
  overlay?: boolean
}) {
  const { getPageMeta } = useAccess()
  const navigate = useNavigate()
  const reduceMotion = useReducedMotion()
  const meta = getPageMeta(slug)
  const fallback = FALLBACK_PAGE_COPY[slug]

  const title = meta?.titulo_bloqueio || fallback?.title || meta?.nome || 'Recurso dos planos pagos'
  const rawDescription =
    meta?.descricao ||
    fallback?.description ||
    'Desbloqueie esta página e todos os módulos avançados de automação e gestão fazendo upgrade.'
  const description = rawDescription.replace(/\s*—\s*/g, ', ')
  const benefits =
    Array.isArray(meta?.beneficios) && meta.beneficios.length > 0
      ? meta.beneficios
      : fallback?.benefits || [
          'Acesso completo a todos os módulos do Flowik CRM',
          'Automação avançada e relatórios em tempo real',
          'Sem perda dos dados já criados no período de teste',
        ]

  return (
    <div
      className={
        overlay
          ? 'absolute inset-0 z-20 flex items-center justify-center p-5 sm:p-8 overflow-y-auto'
          : 'relative p-5 sm:p-8 max-w-[1200px] mx-auto min-h-[calc(100vh-80px)] flex items-center justify-center overflow-hidden'
      }
    >
      {/* Theme-aware frosted glass cloud veil that blends seamlessly up into the TrialBanner */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 backdrop-blur-[10px]"
        style={{
          background:
            'linear-gradient(180deg, var(--crm-surface) 0%, color-mix(in srgb, var(--crm-surface) 78%, transparent) 12%, color-mix(in srgb, var(--crm-bg) 52%, transparent) 48%, color-mix(in srgb, var(--crm-bg) 72%, transparent) 100%)',
          WebkitMaskImage:
            'linear-gradient(to bottom, transparent 0%, black 56px, black 100%)',
          maskImage:
            'linear-gradient(to bottom, transparent 0%, black 56px, black 100%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-60"
        style={{
          background:
            'radial-gradient(ellipse 65% 50% at 50% 35%, color-mix(in srgb, var(--crm-accent) 9%, transparent) 0%, transparent 65%), radial-gradient(circle at 22% 24%, color-mix(in srgb, var(--crm-surface) 45%, transparent) 0%, transparent 45%)',
        }}
      />

      <motion.div
        initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 14, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: reduceMotion ? 0.15 : 0.34, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 w-full max-w-[540px] rounded-3xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface)]/95 p-7 sm:p-8 space-y-6 text-center shadow-[0_28px_80px_rgba(0,0,0,0.28)]"
      >
        <AnimatedLockedPageIcon slug={slug} />

        <div className="space-y-2">
          <span className="inline-flex items-center rounded-full border border-white/12 bg-white/5 px-3 py-1 text-[12px] font-medium text-[var(--crm-text-muted)]">
            Disponível nos planos pagos
          </span>
          <h1 className="text-[24px] leading-[31px] font-semibold tracking-[-0.015em] text-[var(--crm-text)]">
            {title}
          </h1>
          <p className="text-[14px] leading-[21px] text-[var(--crm-text-muted)]">
            {description}
          </p>
        </div>

        <ul className="text-left rounded-2xl border border-white/10 bg-[var(--crm-bg)]/80 divide-y divide-white/10">
          {benefits.map((item) => (
            <li
              key={item}
              className="flex items-start gap-3 px-4 py-3 text-[13px] text-[var(--crm-text)]"
            >
              <Check className="w-4 h-4 text-[#40C4AA] shrink-0 mt-0.5" />
              <span>{item.replace(/\s*—\s*/g, ', ')}</span>
            </li>
          ))}
        </ul>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => navigate('/configuracoes?tab=billing')}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--crm-accent)] hover:bg-[var(--crm-accent-hover)] px-5 py-2.5 text-[14px] font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>Assinar plano e desbloquear</span>
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="w-full sm:w-auto inline-flex items-center justify-center rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 px-5 py-2.5 text-[14px] font-medium text-[var(--crm-text)] transition-colors cursor-pointer whitespace-nowrap"
          >
            Voltar ao Dashboard
          </button>
        </div>
      </motion.div>
    </div>
  )
}
