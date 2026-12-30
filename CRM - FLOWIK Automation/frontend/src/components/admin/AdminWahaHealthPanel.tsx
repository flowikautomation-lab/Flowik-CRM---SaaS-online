import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, Loader2, RefreshCw, RotateCcw, Wifi, WifiOff } from 'lucide-react'
import { toast } from 'sonner'
import { FintechButton, FintechCard, StatusBadge } from '@/components/ui/fintech'

interface WahaHealthRow {
  id: string
  tenantId: string
  tenantName: string
  dbStatus: string
  liveStatus: string
  phoneLast4: string | null
  updatedAt: string
}

export function AdminWahaHealthPanel() {
  const [serverOnline, setServerOnline] = useState<boolean | null>(null)
  const [sessions, setSessions] = useState<WahaHealthRow[]>([])
  const [loading, setLoading] = useState(true)
  const [restartingId, setRestartingId] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/admin/waha-health', { credentials: 'same-origin' })
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        serverOnline?: boolean
        sessions?: WahaHealthRow[]
      }
      if (json.ok) {
        setServerOnline(Boolean(json.serverOnline))
        setSessions(json.sessions || [])
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const restartSession = async (id: string) => {
    setRestartingId(id)
    try {
      const res = await fetch('/api/admin/waha-health', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: id }),
      })
      if (!res.ok) {
        toast.error('Falha ao reiniciar sessão.')
        return
      }
      toast.success('Comando de reinício enviado ao WAHA!')
      await load()
    } finally {
      setRestartingId(null)
    }
  }

  return (
    <FintechCard className="p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          {serverOnline ? (
            <Wifi className="w-5 h-5 text-emerald-500" />
          ) : (
            <WifiOff className="w-5 h-5 text-red-500" />
          )}
          <div>
            <h3 className="text-[15px] font-semibold text-[var(--crm-text)]">
              Monitor WAHA ao vivo
            </h3>
            <p className="text-[12px] text-[var(--crm-text-muted)]">
              Servidor: {serverOnline === null ? 'Verificando...' : serverOnline ? 'Online (pong)' : 'Inacessível'}
            </p>
          </div>
        </div>
        <FintechButton variant="secondary" size="sm" onClick={() => void load()} disabled={loading}>
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
          Atualizar status
        </FintechButton>
      </div>

      <div className="space-y-2">
        {sessions.map((s) => {
          const isOk = s.liveStatus === 'WORKING' || s.liveStatus === 'CONNECTED'
          return (
            <div
              key={s.id}
              className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/50 text-[12.5px]"
            >
              <div className="min-w-0">
                <p className="font-semibold text-[var(--crm-text)] truncate">{s.tenantName}</p>
                <p className="text-[11px] text-[var(--crm-text-muted)]">
                  Final: {s.phoneLast4 ? `****-${s.phoneLast4}` : 'N/A'} | Banco: {s.dbStatus}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge tone={isOk ? 'success' : 'danger'} dot>
                  {s.liveStatus}
                </StatusBadge>
                <FintechButton
                  variant="secondary"
                  size="sm"
                  disabled={restartingId === s.id}
                  onClick={() => void restartSession(s.id)}
                >
                  {restartingId === s.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RotateCcw className="w-3.5 h-3.5" />
                  )}
                  Reiniciar
                </FintechButton>
              </div>
            </div>
          )
        })}
      </div>

      <div className="pt-3 border-t border-[var(--crm-border)] space-y-1.5 text-[12px] text-[var(--crm-text-muted)]">
        <p className="font-semibold text-[var(--crm-text)] flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
          Checklist operacional de lançamento
        </p>
        <p>• n8n Agente de IA (`GDOnslxamcdIXU4g`): retryOnFail + fallback `gemini-flash-lite-latest` ativos.</p>
        <p>• Supabase: RLS ativo em `quick_funnels`, `proposals`, `automation_settings`, `agency_clients` e `automation_dispatch_logs`.</p>
        <p>• Recomenda-se validar 1 fluxo completo (Google Login → Onboarding → Checkout Stripe → 1º lead real) antes de escalar tráfego pago.</p>
      </div>
    </FintechCard>
  )
}
