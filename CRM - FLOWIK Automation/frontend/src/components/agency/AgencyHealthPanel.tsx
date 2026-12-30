import { useCallback, useEffect, useState } from 'react'
import { Building2, Plus, RefreshCw, Wifi, WifiOff } from 'lucide-react'
import { toast } from 'sonner'
import { FintechButton, FintechCard, StatusBadge } from '@/components/ui/fintech'
import { formatBrl } from '@/lib/dashboard-helpers'

interface AgencyClientRow {
  id: string
  clientTenantId: string
  name: string
  plan: string
  segment: string | null
  monthlyFee: number
  status: string
  waConnected: boolean
  leads30d: number
  sales30d: number
  aiReplies30d: number
  conversionRate: number
}

export function AgencyHealthPanel({ tenantId }: { tenantId: string | null | undefined }) {
  const [clients, setClients] = useState<AgencyClientRow[]>([])
  const [available, setAvailable] = useState<Array<{ id: string; nome: string }>>([])
  const [selectedClientId, setSelectedClientId] = useState('')
  const [monthlyFee, setMonthlyFee] = useState('')
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    if (!tenantId) return
    setLoading(true)
    try {
      const res = await fetch(`/api/agency/clients?tenantId=${tenantId}`, { credentials: 'same-origin' })
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        clients?: AgencyClientRow[]
        available?: Array<{ id: string; nome: string }>
      }
      if (json.ok) {
        setClients(json.clients || [])
        setAvailable(json.available || [])
      }
    } finally {
      setLoading(false)
    }
  }, [tenantId])

  useEffect(() => {
    void load()
  }, [load])

  const handleLink = async () => {
    if (!tenantId || !selectedClientId) return
    const res = await fetch('/api/agency/clients', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        agencyTenantId: tenantId,
        clientTenantId: selectedClientId,
        monthlyFee: Number(monthlyFee) || 0,
      }),
    })
    if (!res.ok) {
      toast.error('Erro ao vincular conta de cliente.')
      return
    }
    setSelectedClientId('')
    setMonthlyFee('')
    toast.success('Cliente adicionado ao painel da agência!')
    await load()
  }

  const totalMrr = clients.reduce((s, c) => s + Number(c.monthlyFee || 0), 0)
  const totalLeads = clients.reduce((s, c) => s + c.leads30d, 0)
  const connectedCount = clients.filter((c) => c.waConnected).length

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[18px] font-semibold text-[var(--crm-text)] flex items-center gap-2">
            <Building2 className="w-5 h-5 text-[var(--crm-accent)]" />
            Painel de Agências (Saúde Multi-conta)
          </h2>
          <p className="text-[13px] text-[var(--crm-text-muted)]">
            Acompanhe WhatsApp, volume de leads, respostas da IA e conversão de todos os seus clientes em um único painel.
          </p>
        </div>
        <FintechButton variant="secondary" size="sm" onClick={() => void load()}>
          <RefreshCw className="w-3.5 h-3.5" />
          Atualizar
        </FintechButton>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <FintechCard className="p-4">
          <p className="text-[12px] text-[var(--crm-text-muted)]">Clientes ativos</p>
          <p className="text-[22px] font-bold text-[var(--crm-text)] tabular-nums">{clients.length}</p>
          <p className="text-[11px] text-emerald-600">{connectedCount} com WhatsApp conectado</p>
        </FintechCard>
        <FintechCard className="p-4">
          <p className="text-[12px] text-[var(--crm-text-muted)]">Leads gerados (30d)</p>
          <p className="text-[22px] font-bold text-[var(--crm-text)] tabular-nums">{totalLeads}</p>
        </FintechCard>
        <FintechCard className="p-4">
          <p className="text-[12px] text-[var(--crm-text-muted)]">Mensalidade gerida (MRR)</p>
          <p className="text-[22px] font-bold text-[var(--crm-text)] tabular-nums">{formatBrl(totalMrr)}</p>
        </FintechCard>
      </div>

      {available.length > 0 && (
        <FintechCard className="p-4 flex flex-wrap items-center gap-2.5">
          <select
            value={selectedClientId}
            onChange={(e) => setSelectedClientId(e.target.value)}
            className="flex-1 min-w-[200px] h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
          >
            <option value="">Selecione um workspace seu para monitorar...</option>
            {available.map((a) => (
              <option key={a.id} value={a.id}>{a.nome}</option>
            ))}
          </select>
          <input
            type="number"
            placeholder="Fee mensal (R$)"
            value={monthlyFee}
            onChange={(e) => setMonthlyFee(e.target.value)}
            className="w-40 h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
          />
          <FintechButton size="sm" onClick={() => void handleLink()} disabled={!selectedClientId}>
            <Plus className="w-3.5 h-3.5" />
            Vincular cliente
          </FintechButton>
        </FintechCard>
      )}

      {loading ? (
        <div className="h-32 rounded-xl crm-skeleton" />
      ) : clients.length === 0 ? (
        <FintechCard className="p-6 text-center text-[13px] text-[var(--crm-text-muted)]">
          Nenhuma conta de cliente vinculada ainda. Crie ou participe de outros workspaces para monitorá-los aqui.
        </FintechCard>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {clients.map((c) => (
            <FintechCard key={c.id} className="p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[14px] font-semibold text-[var(--crm-text)]">{c.name}</p>
                  <p className="text-[12px] text-[var(--crm-text-muted)]">
                    Plano {c.plan}{c.segment ? ` | ${c.segment}` : ''}
                  </p>
                </div>
                <StatusBadge tone={c.waConnected ? 'success' : 'danger'} dot>
                  {c.waConnected ? (
                    <span className="inline-flex items-center gap-1"><Wifi className="w-3 h-3" /> Online</span>
                  ) : (
                    <span className="inline-flex items-center gap-1"><WifiOff className="w-3 h-3" /> Queda</span>
                  )}
                </StatusBadge>
              </div>
              <div className="grid grid-cols-4 gap-2 text-center pt-2 border-t border-[var(--crm-border)]">
                <div>
                  <p className="text-[15px] font-bold text-[var(--crm-text)] tabular-nums">{c.leads30d}</p>
                  <p className="text-[10.5px] text-[var(--crm-text-muted)]">Leads</p>
                </div>
                <div>
                  <p className="text-[15px] font-bold text-[var(--crm-text)] tabular-nums">{c.aiReplies30d}</p>
                  <p className="text-[10.5px] text-[var(--crm-text-muted)]">IA msgs</p>
                </div>
                <div>
                  <p className="text-[15px] font-bold text-[var(--crm-text)] tabular-nums">{c.sales30d}</p>
                  <p className="text-[10.5px] text-[var(--crm-text-muted)]">Vendas</p>
                </div>
                <div>
                  <p className="text-[15px] font-bold text-emerald-600 tabular-nums">{c.conversionRate}%</p>
                  <p className="text-[10.5px] text-[var(--crm-text-muted)]">Conv.</p>
                </div>
              </div>
            </FintechCard>
          ))}
        </div>
      )}
    </div>
  )
}
