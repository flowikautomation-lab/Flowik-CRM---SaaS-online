import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Circle,
  MessageCircle,
  Sparkles,
  TrendingUp,
  Workflow,
  X,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { FintechCard } from '@/components/ui/fintech'
import { formatBrl } from '@/lib/dashboard-helpers'
import { NicheTemplatesModal } from '@/components/templates/NicheTemplatesModal'

interface QuickWinsAndSlaProps {
  tenantId: string | null | undefined
  onTemplateApplied?: () => void
}

export function QuickWinsAndSlaCard({ tenantId, onTemplateApplied }: QuickWinsAndSlaProps) {
  const [waConnected, setWaConnected] = useState(false)
  const [aiReady, setAiReady] = useState(false)
  const [funnelReady, setFunnelReady] = useState(false)
  const [slaAtRiskValue, setSlaAtRiskValue] = useState(0)
  const [slaAtRiskCount, setSlaAtRiskCount] = useState(0)
  const [recoveredValue, setRecoveredValue] = useState(0)
  const [recoveredCount, setRecoveredCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [tplOpen, setTplOpen] = useState(false)
  const [winsDismissed, setWinsDismissed] = useState(() => {
    try {
      return localStorage.getItem('flowik:quick-wins-dismissed') === '1'
    } catch {
      return false
    }
  })

  useEffect(() => {
    if (!tenantId) return
    let active = true
    const load = async () => {
      setLoading(true)
      const nowMs = Date.now()
      const fifteenMinAgo = new Date(nowMs - 15 * 60_000).toISOString()
      const monthStart = new Date(nowMs - 30 * 86_400_000).toISOString()

      const [waRes, aiRes, fnRes, hotRes, wonRes] = await Promise.all([
        supabase
          .from('whatsapp_sessions')
          .select('id, status, connection_status')
          .eq('tenant_id', tenantId)
          .or('connection_status.eq.connected,status.eq.WORKING')
          .limit(1),
        supabase
          .from('ai_agents')
          .select('id')
          .eq('tenant_id', tenantId)
          .eq('ativo', true)
          .limit(1),
        (supabase as unknown as { from: (t: string) => any })
          .from('quick_funnels')
          .select('id')
          .eq('tenant_id', tenantId)
          .limit(1),
        supabase
          .from('contacts')
          .select('id, valor_estimado')
          .eq('tenant_id', tenantId)
          .eq('lead_temperature', 'quente')
          .gt('nao_lidas', 0)
          .lte('ultima_msg_em', fifteenMinAgo),
        supabase
          .from('contacts')
          .select('id, valor_estimado')
          .eq('tenant_id', tenantId)
          .eq('comprou', true)
          .gte('atualizado_em', monthStart),
      ])

      if (!active) return
      setWaConnected(Boolean(waRes.data?.length))
      setAiReady(Boolean(aiRes.data?.length))
      setFunnelReady(Boolean(fnRes.data?.length))

      const hotRows = (hotRes.data || []) as Array<{ valor_estimado?: number | null }>
      setSlaAtRiskCount(hotRows.length)
      setSlaAtRiskValue(hotRows.reduce((s, r) => s + Number(r.valor_estimado || 0), 0))

      const wonRows = (wonRes.data || []) as Array<{ valor_estimado?: number | null }>
      setRecoveredCount(wonRows.length)
      setRecoveredValue(wonRows.reduce((s, r) => s + Number(r.valor_estimado || 0), 0))
      setLoading(false)
    }
    void load()
    return () => {
      active = false
    }
  }, [tenantId])

  if (loading) return null

  const doneCount = [waConnected, aiReady, funnelReady].filter(Boolean).length
  const showQuickWins = !winsDismissed && doneCount < 3

  const dismissWins = () => {
    setWinsDismissed(true)
    try {
      localStorage.setItem('flowik:quick-wins-dismissed', '1')
    } catch {
      // ignore
    }
  }

  return (
    <div className="space-y-4">
      {showQuickWins && (
        <FintechCard className="p-4 sm:p-5 border-[var(--crm-accent)]/25 bg-[var(--crm-surface)]">
          <div className="flex items-start justify-between gap-3 mb-3.5">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--crm-accent)] shrink-0" />
              <div>
                <h2 className="text-[14px] font-semibold text-[var(--crm-text)]">
                  3 vitórias rápidas para começar ({doneCount}/3)
                </h2>
                <p className="text-[12px] text-[var(--crm-text-muted)]">
                  Foque primeiro no essencial. Ou instale um template pronto por nicho em 1 clique.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setTplOpen(true)}
                className="px-2.5 py-1.5 rounded-lg bg-[var(--crm-primary-pill)] text-[var(--crm-primary-pill-fg)] text-[11.5px] font-medium cursor-pointer hover:opacity-90"
              >
                Templates por nicho
              </button>
              <button
                type="button"
                onClick={dismissWins}
                aria-label="Ocultar checklist"
                className="p-1 rounded-lg text-[var(--crm-text-subtle)] hover:text-[var(--crm-text)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            {[
              {
                done: waConnected,
                label: '1. Conectar WhatsApp',
                desc: 'Escaneie o QR em Integrações',
                to: '/integracoes',
                icon: MessageCircle,
              },
              {
                done: aiReady,
                label: '2. Ativar IA Comercial',
                desc: 'Defina prompt e produtos',
                to: '/roteadores',
                icon: Bot,
              },
              {
                done: funnelReady,
                label: '3. Criar 1º Funil rápido',
                desc: 'Texto, imagem, PDF ou áudio',
                to: '/funil',
                icon: Workflow,
              },
            ].map((step) => {
              const Icon = step.icon
              return (
                <Link
                  key={step.label}
                  to={step.to}
                  className={`flex items-center gap-3 p-3 rounded-xl border transition-colors ${
                    step.done
                      ? 'border-emerald-500/30 bg-emerald-500/5'
                      : 'border-[var(--crm-border)] bg-[var(--crm-surface-2)]/50 hover:bg-[var(--crm-surface-2)]'
                  }`}
                >
                  {step.done ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  ) : (
                    <Circle className="w-4 h-4 text-[var(--crm-text-subtle)] shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-[12.5px] font-semibold text-[var(--crm-text)] truncate">{step.label}</p>
                    <p className="text-[11px] text-[var(--crm-text-muted)] truncate">{step.desc}</p>
                  </div>
                  <Icon className="w-4 h-4 text-[var(--crm-text-subtle)] shrink-0" />
                </Link>
              )
            })}
          </div>
        </FintechCard>
      )}

      {/* SLA & Revenue Recovery */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <FintechCard className="p-4 flex items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-1.5 text-[12px] font-medium text-amber-600 dark:text-amber-400">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>SLA: leads quentes sem resposta (+15 min)</span>
            </div>
            <p className="text-[22px] font-bold text-[var(--crm-text)] tabular-nums">
              {formatBrl(slaAtRiskValue)}
            </p>
            <p className="text-[12px] text-[var(--crm-text-muted)]">
              {slaAtRiskCount} {slaAtRiskCount === 1 ? 'lead quente aguardando' : 'leads quentes aguardando'} atendimento humano agora.
            </p>
          </div>
          <Link
            to="/inbox"
            className="px-3 py-1.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-3)] shrink-0"
          >
            Responder
          </Link>
        </FintechCard>

        <FintechCard className="p-4 flex items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-1.5 text-[12px] font-medium text-emerald-600 dark:text-emerald-400">
              <TrendingUp className="w-3.5 h-3.5 shrink-0" />
              <span>Receita fechada nos últimos 30 dias</span>
            </div>
            <p className="text-[22px] font-bold text-[var(--crm-text)] tabular-nums">
              {formatBrl(recoveredValue)}
            </p>
            <p className="text-[12px] text-[var(--crm-text-muted)]">
              {recoveredCount} {recoveredCount === 1 ? 'negócio convertido' : 'negócios convertidos'} com apoio da IA e follow-ups.
            </p>
          </div>
          <Link
            to="/relatorios"
            className="px-3 py-1.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-3)] shrink-0"
          >
            Ver ROI
          </Link>
        </FintechCard>
      </div>

      <NicheTemplatesModal
        open={tplOpen}
        tenantId={tenantId}
        onClose={() => setTplOpen(false)}
        onApplied={() => {
          setAiReady(true)
          setFunnelReady(true)
          onTemplateApplied?.()
        }}
      />
    </div>
  )
}
