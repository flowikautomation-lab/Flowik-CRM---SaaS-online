import { useMemo, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import {
  Check,
  Copy,
  Crown,
  Flame,
  Megaphone,
  MessageCircle,
  Play,
  Share2,
  Sparkles,
  Target,
  Trophy,
  Zap,
} from 'lucide-react'
import { toast } from 'sonner'
import { MorphIcon } from '@/components/ui/MotionPrimitives'

interface ShareQuest {
  id: string
  title: string
  desc: string
  xp: number
  actionLabel: string
  channel: 'whatsapp' | 'instagram' | 'linkedin' | 'script'
}

interface SalesIdea {
  id: string
  badge: string
  title: string
  angle: string
  script: string
  xp: number
  accent: string
  lip: string
}

const STEPS = [
  {
    num: 1,
    title: 'Copie seu link exclusivo',
    desc: 'Todo clique fica salvo automaticamente na sua conta para garantir sua comissão.',
    color: '#367F00',
    lip: '#2B6600',
  },
  {
    num: 2,
    title: 'Divulgue nos seus canais',
    desc: 'Use os roteiros prontos abaixo no Reels, TikTok, Status do WhatsApp ou tráfego pago.',
    color: '#1CB0F6',
    lip: '#1899D6',
  },
  {
    num: 3,
    title: 'Ganhe 20% direto + 5% em rede',
    desc: 'Receba por cada assinatura confirmada e também quando seus indicados indicarem alguém.',
    color: '#FF9600',
    lip: '#CD7900',
  },
  {
    num: 4,
    title: 'Suba de liga e receba placas',
    desc: 'Acumule XP, desbloqueie medalhas de Bronze a Diamante e saque via PIX.',
    color: '#CE82FF',
    lip: '#A568CC',
  },
]

const SHARE_QUESTS: ShareQuest[] = [
  {
    id: 'share_whatsapp',
    title: 'Compartilhar no WhatsApp',
    desc: 'Envie para 3 donos de empresa ou grupos de negócios.',
    xp: 25,
    actionLabel: 'ENVIAR AGORA',
    channel: 'whatsapp',
  },
  {
    id: 'share_instagram',
    title: 'Postar nos Stories',
    desc: 'Copie o texto + link e cole na figurinha de link do Instagram.',
    xp: 35,
    actionLabel: 'COPIAR E POSTAR',
    channel: 'instagram',
  },
  {
    id: 'share_linkedin',
    title: 'Divulgar no LinkedIn',
    desc: 'Compartilhe com gestores comerciais, agências e consultores.',
    xp: 30,
    actionLabel: 'COMPARTILHAR',
    channel: 'linkedin',
  },
  {
    id: 'copy_script',
    title: 'Copiar 1 roteiro de venda',
    desc: 'Use um roteiro pronto abaixo para gravar seu primeiro vídeo curto.',
    xp: 20,
    actionLabel: 'VER ROTEIROS',
    channel: 'script',
  },
]

const INFLUENCER_WHATSAPP_NUMBER = '5541987850821'

function buildInfluencerWhatsappUrl(referralCode: string) {
  const msg =
    `Olá! Sou associado Flowik CRM (${referralCode || 'parceiro'}) e quero me tornar Influenciador e Representante oficial da marca para ter acesso à comissão diferenciada!`
  return `https://wa.me/${INFLUENCER_WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`
}

export function getStoredQuestXp(referralCode: string): number {
  if (!referralCode) return 0
  try {
    const raw = window.localStorage.getItem(`flowik:assoc-quests:${referralCode}`)
    if (!raw) return 0
    const ids = JSON.parse(raw) as string[]
    return SHARE_QUESTS.filter((q) => ids.includes(q.id)).reduce((acc, q) => acc + q.xp, 0)
  } catch {
    return 0
  }
}

/**
 * Duolingo-style gamified playbook & influencer section.
 * SCOPED EXCLUSIVELY to /crm/associados (never imported on any other CRM page).
 */
export function AssociadosDuolingoPlaybook({
  referralLink,
  referralCode,
  salesXp,
  onQuestXpChange,
}: {
  referralLink: string
  referralCode: string
  salesXp: number
  onQuestXpChange?: (questXp: number) => void
}) {
  const reduceMotion = useReducedMotion()
  const storageKey = `flowik:assoc-quests:${referralCode || 'default'}`

  const [completedQuests, setCompletedQuests] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(storageKey)
      return raw ? (JSON.parse(raw) as string[]) : []
    } catch {
      return []
    }
  })
  const [copiedIdeaId, setCopiedIdeaId] = useState<string | null>(null)

  const salesIdeas: SalesIdea[] = useMemo(
    () => [
      {
        id: 'reels_ia',
        badge: 'REELS & TIKTOK',
        title: 'Mostre a IA respondendo em 3 segundos',
        angle: 'Vídeos curtos mostrando um áudio de cliente sendo respondido automaticamente geram muitos comentários.',
        script: `Parei de perder vendas no WhatsApp por demora! Olha esse CRM com IA atendendo 24h, ouvindo áudio e agendando reunião sozinho. Teste 3 dias grátis aqui: ${referralLink}`,
        xp: 20,
        accent: '#E1306C',
        lip: '#B31E52',
      },
      {
        id: 'status_wpp',
        badge: 'STATUS WHATSAPP',
        title: 'Prova social rápida para seus contatos',
        angle: 'Funciona muito bem para quem conhece clínicas, imobiliárias, oficinas, lojas e prestadores de serviço.',
        script: `Dica pra quem vende pelo WhatsApp: o Flowik CRM coloca um agente de IA atendendo 24h, fazendo follow-up em 24h/48h e marcando reuniões no Google Agenda. Quem quiser testar 3 dias grátis me chama ou acessa: ${referralLink}`,
        xp: 20,
        accent: '#367F00',
        lip: '#2B6600',
      },
      {
        id: 'abordagem_dm',
        badge: 'ABORDAGEM DIRETA',
        title: 'Mensagem pronta para negócios locais',
        angle: 'Foque no tempo de resposta e na perda de leads fora do horário comercial.',
        script: `Oi! Vi que vocês atendem bastante pelo WhatsApp. Vocês já usam algum agente de IA para responder rápido fora do expediente e não deixar lead esfriar? Dá uma olhada nesse teste grátis de 3 dias: ${referralLink}`,
        xp: 20,
        accent: '#1CB0F6',
        lip: '#1899D6',
      },
      {
        id: 'trafego_pago',
        badge: 'TRÁFEGO PAGO',
        title: 'Anúncio de conversão para donos de negócio',
        angle: 'Suba criativo direto para o seu link de associado usando público de administradores de página e e-commerce.',
        script: `Seu WhatsApp demora mais de 5 minutos para responder? Cada minuto faz o lead esfriar. Conheça o Flowik CRM: IA multicanal (WhatsApp, Instagram e Facebook) com teste grátis de 3 dias: ${referralLink}`,
        xp: 20,
        accent: '#FF9600',
        lip: '#CD7900',
      },
    ],
    [referralLink]
  )

  const questXp = useMemo(
    () =>
      SHARE_QUESTS.filter((q) => completedQuests.includes(q.id)).reduce(
        (sum, q) => sum + q.xp,
        0
      ),
    [completedQuests]
  )
  const totalXp = salesXp + questXp

  const completeQuest = (questId: string, rewardXp: number) => {
    setCompletedQuests((prev) => {
      if (prev.includes(questId)) return prev
      const next = [...prev, questId]
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(next))
      } catch {
        // ignore storage errors
      }
      const nextTotal = SHARE_QUESTS.filter((q) => next.includes(q.id)).reduce(
        (sum, q) => sum + q.xp,
        0
      )
      onQuestXpChange?.(nextTotal)
      toast.success(`+${rewardXp} XP desbloqueado! Continue divulgando para subir de liga.`)
      return next
    })
  }

  const handleQuestAction = (quest: ShareQuest) => {
    if (quest.channel === 'whatsapp') {
      const text = `Conheça o Flowik CRM: atendimento com IA 24h no WhatsApp, Instagram e Facebook. Teste grátis por 3 dias: ${referralLink}`
      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer')
      completeQuest(quest.id, quest.xp)
      return
    }
    if (quest.channel === 'instagram') {
      void navigator.clipboard.writeText(
        `Atendimento com IA 24h no WhatsApp e Direct! Teste 3 dias grátis: ${referralLink}`
      )
      toast.success('Texto copiado! Cole nos seus Stories com a figurinha de link.')
      completeQuest(quest.id, quest.xp)
      return
    }
    if (quest.channel === 'linkedin') {
      const shareUrl = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(referralLink)}`
      window.open(shareUrl, '_blank', 'noopener,noreferrer')
      completeQuest(quest.id, quest.xp)
      return
    }
    const el = document.getElementById('associados-ideias-venda')
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    completeQuest(quest.id, quest.xp)
  }

  const handleCopyScript = async (idea: SalesIdea) => {
    try {
      await navigator.clipboard.writeText(idea.script)
      setCopiedIdeaId(idea.id)
      toast.success('Roteiro copiado com seu link exclusivo!')
      completeQuest('copy_script', 20)
      window.setTimeout(() => setCopiedIdeaId(null), 1800)
    } catch {
      toast.error('Não foi possível copiar o roteiro.')
    }
  }

  const questProgressPct = Math.round((completedQuests.length / SHARE_QUESTS.length) * 100)

  return (
    <div className="space-y-6">
      {/* 1. Passo a Passo Gamificado (Duolingo 3D Lip Style) */}
      <motion.section
        initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 360, damping: 26 }}
        className="rounded-2xl border-2 border-[var(--crm-border)] border-b-4 bg-[var(--crm-surface)] p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#58CC02]/15 px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.06em] text-[#367F00] dark:text-[#7CE82F]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Trilha para faturar</span>
            </div>
            <h2 className="text-[20px] font-extrabold tracking-[-0.02em] text-[var(--crm-text)]">
              Como ganhar dinheiro em 4 passos
            </h2>
          </div>

          <div className="inline-flex items-center gap-2 rounded-xl border-2 border-[#FF9600]/40 border-b-4 border-b-[#CD7900] bg-[#FF9600]/12 px-3.5 py-2">
            <Flame className="w-4 h-4 text-[#FF9600]" />
            <span className="text-[13px] font-extrabold text-[var(--crm-text)] tabular-nums">
              {totalXp.toLocaleString('pt-BR')} XP total
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {STEPS.map((step, idx) => (
            <motion.div
              key={step.num}
              initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{
                type: 'spring',
                stiffness: 380,
                damping: 24,
                delay: reduceMotion ? 0 : idx * 0.05,
              }}
              className="rounded-2xl border-2 border-[var(--crm-border)] border-b-4 bg-[var(--crm-surface-2)]/70 p-4 space-y-2.5"
            >
              <span
                className="inline-flex w-9 h-9 rounded-xl items-center justify-center text-[15px] font-extrabold text-white border-b-4"
                style={{ background: step.color, borderBottomColor: step.lip }}
              >
                {step.num}
              </span>
              <h3 className="text-[14.5px] font-bold text-[var(--crm-text)] leading-snug">
                {step.title}
              </h3>
              <p className="text-[12.5px] leading-[18px] text-[var(--crm-text-muted)]">
                {step.desc}
              </p>
            </motion.div>
          ))}
        </div>
      </motion.section>

      {/* 2. Missões de Divulgação (Ganhe XP divulgando seu link) */}
      <section className="rounded-2xl border-2 border-[var(--crm-border)] border-b-4 bg-[var(--crm-surface)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-[18px] font-extrabold tracking-[-0.01em] text-[var(--crm-text)] flex items-center gap-2">
              <Zap className="w-5 h-5 text-[#FF9600]" />
              <span>Missões de Divulgação (XP)</span>
            </h2>
            <p className="text-[12.5px] text-[var(--crm-text-muted)]">
              Divulgue seu link nas redes sociais para pontuar e acelerar seu progresso na trilha de ligas.
            </p>
          </div>

          <div className="flex items-center gap-2.5 min-w-[160px]">
            <div className="flex-1 h-3 rounded-full bg-[var(--crm-border)] overflow-hidden">
              <motion.div
                initial={false}
                animate={{ width: `${questProgressPct}%` }}
                transition={{ type: 'spring', stiffness: 260, damping: 24 }}
                className="h-full rounded-full bg-[#58CC02]"
              />
            </div>
            <span className="text-[12px] font-extrabold text-[var(--crm-text)] tabular-nums">
              {completedQuests.length}/{SHARE_QUESTS.length}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {SHARE_QUESTS.map((quest) => {
            const done = completedQuests.includes(quest.id)
            return (
              <div
                key={quest.id}
                className={`rounded-2xl border-2 border-b-4 p-4 flex items-center justify-between gap-3 transition-colors ${
                  done
                    ? 'border-[#58CC02]/50 border-b-[#367F00] bg-[#58CC02]/[0.06]'
                    : 'border-[var(--crm-border)] bg-[var(--crm-surface-2)]/60'
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[14px] font-bold text-[var(--crm-text)]">
                      {quest.title}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#FF9600]/15 px-2 py-0.5 text-[10.5px] font-extrabold text-[#B86A00] dark:text-[#FFB340] tabular-nums">
                      +{quest.xp} XP
                    </span>
                  </div>
                  <p className="text-[12px] text-[var(--crm-text-muted)]">{quest.desc}</p>
                </div>

                <button
                  type="button"
                  onClick={() => handleQuestAction(quest)}
                  className={`shrink-0 inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-[11.5px] font-extrabold uppercase tracking-[0.04em] text-white border-b-4 transition-transform duration-100 active:translate-y-[2px] active:border-b-2 cursor-pointer whitespace-nowrap ${
                    done
                      ? 'bg-[#367F00] border-b-[#2B6600]'
                      : 'bg-[#1CB0F6] hover:bg-[#199FE0] border-b-[#1899D6]'
                  }`}
                >
                  <MorphIcon morphKey={done ? 'done' : 'todo'}>
                    {done ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
                  </MorphIcon>
                  <span>{done ? 'FEITA' : quest.actionLabel}</span>
                </button>
              </div>
            )
          })}
        </div>
      </section>

      {/* 3. Ideias para Vender e Anunciar nas Redes Sociais */}
      <section
        id="associados-ideias-venda"
        className="rounded-2xl border-2 border-[var(--crm-border)] border-b-4 bg-[var(--crm-surface)] p-5 sm:p-6 space-y-4"
      >
        <div className="space-y-0.5">
          <h2 className="text-[18px] font-extrabold tracking-[-0.01em] text-[var(--crm-text)] flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-[#1CB0F6]" />
            <span>Ideias para vender e anunciar nas redes</span>
          </h2>
          <p className="text-[12.5px] text-[var(--crm-text-muted)]">
            Copie os roteiros prontos já com o seu link exclusivo e comece a divulgar hoje mesmo.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {salesIdeas.map((idea) => {
            const isCopied = copiedIdeaId === idea.id
            return (
              <div
                key={idea.id}
                className="rounded-2xl border-2 border-[var(--crm-border)] border-b-4 bg-[var(--crm-surface-2)]/70 p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[10.5px] font-extrabold uppercase tracking-[0.04em] text-white"
                      style={{ background: idea.accent }}
                    >
                      {idea.id === 'reels_ia' ? (
                        <Play className="w-3 h-3" />
                      ) : idea.id === 'trafego_pago' ? (
                        <Target className="w-3 h-3" />
                      ) : (
                        <Trophy className="w-3 h-3" />
                      )}
                      {idea.badge}
                    </span>
                    <span className="text-[11px] font-bold text-[var(--crm-text-subtle)]">
                      +{idea.xp} XP
                    </span>
                  </div>
                  <h3 className="text-[14.5px] font-bold text-[var(--crm-text)]">{idea.title}</h3>
                  <p className="text-[12px] text-[var(--crm-text-muted)] leading-relaxed">
                    {idea.angle}
                  </p>
                  <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3 text-[12px] leading-relaxed text-[var(--crm-text)]">
                    &ldquo;{idea.script}&rdquo;
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void handleCopyScript(idea)}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-[12px] font-extrabold uppercase tracking-[0.04em] text-white border-b-4 transition-transform duration-100 active:translate-y-[2px] active:border-b-2 cursor-pointer"
                  style={{
                    background: isCopied ? '#367F00' : idea.accent,
                    borderBottomColor: isCopied ? '#2B6600' : idea.lip,
                  }}
                >
                  <MorphIcon morphKey={isCopied ? 'copied' : 'copy'}>
                    {isCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  </MorphIcon>
                  <span>{isCopied ? 'ROTEIRO COPIADO' : 'COPIAR ROTEIRO COM LINK'}</span>
                </button>
              </div>
            )
          })}
        </div>
      </section>

      {/* 4. Seção VIP: Seja nosso Influenciador & Representante Flowik */}
      <motion.section
        initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{ type: 'spring', stiffness: 320, damping: 26 }}
        className="relative overflow-hidden rounded-3xl border-2 border-[#CE82FF]/50 border-b-[6px] border-b-[#9A4ED6] bg-gradient-to-br from-[#23113A] via-[#2D144B] to-[#1A1030] p-6 sm:p-8 text-white shadow-[0_20px_50px_-18px_rgba(165,104,204,0.45)]"
      >
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFDE00]/20 border border-[#FFDE00]/40 px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.06em] text-[#FFE866]">
              <Crown className="w-3.5 h-3.5" />
              <span>Comissão diferenciada VIP</span>
            </span>
            <h2 className="text-[24px] sm:text-[28px] font-extrabold tracking-[-0.02em] leading-tight">
              Seja nosso Influenciador e Representante Flowik
            </h2>
            <p className="text-[14px] leading-relaxed text-white/80">
              Produz conteúdo, gerencia tráfego, dá consultoria comercial ou tem audiência empreendedora? Fale direto com nosso time para se tornar representante oficial e ganhar uma <strong className="text-white">comissão muito mais alta</strong> com apoio exclusivo de criativos e materiais.
            </p>
          </div>

          <a
            href={buildInfluencerWhatsappUrl(referralCode)}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 inline-flex items-center justify-center gap-2.5 rounded-2xl bg-[#367F00] hover:bg-[#2F7000] border-b-[5px] border-b-[#235400] px-6 py-4 text-[13.5px] font-extrabold uppercase tracking-[0.04em] text-white transition-transform duration-100 active:translate-y-[2px] active:border-b-2 whitespace-nowrap shadow-lg"
          >
            <MessageCircle className="w-5 h-5" />
            <span>Quero ser Influenciador</span>
          </a>
        </div>
      </motion.section>
    </div>
  )
}
