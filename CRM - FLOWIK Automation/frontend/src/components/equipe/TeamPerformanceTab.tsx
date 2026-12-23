import { useEffect, useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Eye, X, TrendingUp, Users, Calendar } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { FintechButton, FintechCard, StatusBadge } from '@/components/ui/fintech'
import { useTheme } from '@/contexts/ThemeContext'

export interface PerfMemberInput {
  user_id: string
  nome: string | null
  email: string | null
  role: string
  cargo?: string | null
  especialidade?: string | null
  ativo: boolean
}

interface ContactRow {
  id: string
  nome: string | null
  telefone: string | null
  assigned_user_id: string | null
  lead_temperature: string | null
  comprou: boolean | null
  ultima_msg_em: string | null
  valor_estimado: number | null
}

interface AppointmentRow {
  id: string
  contact_id: string | null
  origem: string | null
  status: string | null
  inicio: string
}

export function TeamPerformanceTab({
  tenantId,
  members,
}: {
  tenantId: string | null | undefined
  members: PerfMemberInput[]
}) {
  const { theme } = useTheme()
  const [contacts, setContacts] = useState<ContactRow[]>([])
  const [appointments, setAppointments] = useState<AppointmentRow[]>([])
  const [loading, setLoading] = useState(true)
  const [inspectMember, setInspectMember] = useState<PerfMemberInput | null>(null)

  useEffect(() => {
    if (!tenantId) return
    let active = true
    setLoading(true)
    const monthStart = new Date()
    monthStart.setDate(1)
    monthStart.setHours(0, 0, 0, 0)

    void Promise.all([
      supabase
        .from('contacts')
        .select('id, nome, telefone, assigned_user_id, lead_temperature, comprou, ultima_msg_em, valor_estimado')
        .eq('tenant_id', tenantId)
        .limit(1500),
      supabase
        .from('appointments')
        .select('id, contact_id, origem, status, inicio')
        .eq('tenant_id', tenantId)
        .gte('inicio', monthStart.toISOString()),
    ])
      .then(([cRes, aRes]) => {
        if (!active) return
        setContacts((cRes.data || []) as ContactRow[])
        setAppointments((aRes.data || []) as AppointmentRow[])
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [tenantId])

  const metrics = useMemo(() => {
    const apptsByContact = new Map<string, AppointmentRow[]>()
    for (const a of appointments) {
      if (!a.contact_id) continue
      const list = apptsByContact.get(a.contact_id) || []
      list.push(a)
      apptsByContact.set(a.contact_id, list)
    }

    const aiConverted = contacts.filter((c) => !c.assigned_user_id && c.comprou).length

    const rows = members.map((m) => {
      const mContacts = contacts.filter((c) => c.assigned_user_id === m.user_id)
      const ativos = mContacts.length
      const interacoes = mContacts.filter((c) => Boolean(c.ultima_msg_em)).length
      const convertidos = mContacts.filter((c) => Boolean(c.comprou)).length
      let reunioesMes = 0
      for (const c of mContacts) {
        reunioesMes += (apptsByContact.get(c.id) || []).filter((a) => a.status !== 'cancelado').length
      }
      const receita = mContacts
        .filter((c) => c.comprou)
        .reduce((sum, c) => sum + Number(c.valor_estimado || 0), 0)

      return {
        member: m,
        nomeCurto: (m.nome || m.email || 'Membro').split(' ')[0],
        ativos,
        interacoes,
        convertidos,
        reunioesMes,
        receita,
        contacts: mContacts,
      }
    })

    rows.sort((a, b) => b.convertidos - a.convertidos || b.interacoes - a.interacoes || b.ativos - a.ativos)
    return { rows, aiConverted, totalContacts: contacts.length, totalAppts: appointments.length }
  }, [members, contacts, appointments])

  const axisColor = theme === 'dark' ? '#94A3B8' : '#64748B'
  const gridColor = theme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.07)'
  const tooltipBg = theme === 'dark' ? '#14161F' : '#FFFFFF'
  const tooltipBorder = theme === 'dark' ? '#272835' : '#DFE1E6'

  const inspectedRow = inspectMember
    ? metrics.rows.find((r) => r.member.user_id === inspectMember.user_id) || null
    : null

  return (
    <div className="space-y-5">
      {/* KPI summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <FintechCard className="p-4 flex items-center justify-between">
          <div>
            <p className="text-[12px] text-[var(--crm-text-muted)]">Leads na carteira</p>
            <p className="text-[22px] font-bold tabular-nums text-[var(--crm-text)]">
              {metrics.totalContacts}
            </p>
          </div>
          <Users className="w-5 h-5 text-[var(--crm-accent)]" />
        </FintechCard>
        <FintechCard className="p-4 flex items-center justify-between">
          <div>
            <p className="text-[12px] text-[var(--crm-text-muted)]">Convertidos pela IA (sem dono)</p>
            <p className="text-[22px] font-bold tabular-nums text-[var(--crm-text)]">
              {metrics.aiConverted}
            </p>
          </div>
          <TrendingUp className="w-5 h-5 text-[var(--crm-success)]" />
        </FintechCard>
        <FintechCard className="p-4 flex items-center justify-between">
          <div>
            <p className="text-[12px] text-[var(--crm-text-muted)]">Reuniões agendadas no mês</p>
            <p className="text-[22px] font-bold tabular-nums text-[var(--crm-text)]">
              {metrics.totalAppts}
            </p>
          </div>
          <Calendar className="w-5 h-5 text-[var(--crm-warning)]" />
        </FintechCard>
      </div>

      {/* Bar chart */}
      <FintechCard className="space-y-4">
        <div>
          <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
            Performance por membro da equipe
          </h2>
          <p className="text-[12.5px] text-[var(--crm-text-muted)]">
            Compare leads atendidos, interações, conversões e reuniões agendadas no mês
          </p>
        </div>

        <div className="h-[280px] w-full">
          {loading ? (
            <div className="h-full w-full rounded-xl crm-skeleton" />
          ) : metrics.rows.length === 0 ? (
            <div className="h-full flex items-center justify-center text-[13px] text-[var(--crm-text-muted)]">
              Convide membros para visualizar o ranking de performance.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.rows} margin={{ top: 8, right: 16, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="nomeCurto" tick={{ fill: axisColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: tooltipBg,
                    borderColor: tooltipBorder,
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="ativos" name="Leads ativos" fill="#2563EB" radius={[6, 6, 0, 0]} />
                <Bar dataKey="interacoes" name="Interações" fill="#38BDF8" radius={[6, 6, 0, 0]} />
                <Bar dataKey="convertidos" name="Convertidos" fill="#10B981" radius={[6, 6, 0, 0]} />
                <Bar dataKey="reunioesMes" name="Reuniões/mês" fill="#F59E0B" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </FintechCard>

      {/* Ranking table with Manager View */}
      <FintechCard className="overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[var(--crm-text-muted)]">
                <th className="py-3 px-4 font-medium">Membro</th>
                <th className="py-3 px-4 font-medium text-right">Leads ativos</th>
                <th className="py-3 px-4 font-medium text-right">Interações</th>
                <th className="py-3 px-4 font-medium text-right">Convertidos</th>
                <th className="py-3 px-4 font-medium text-right">Reuniões/mês</th>
                <th className="py-3 px-4 font-medium text-right">Gestor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--crm-border)]">
              {metrics.rows.map((r) => (
                <tr key={r.member.user_id} className="hover:bg-[var(--crm-surface-2)]/60">
                  <td className="py-3 px-4">
                    <p className="font-semibold text-[var(--crm-text)]">
                      {r.member.nome || r.member.email}
                    </p>
                    <p className="text-[11.5px] text-[var(--crm-text-muted)]">
                      {[r.member.cargo, r.member.especialidade].filter(Boolean).join(' · ') || r.member.role}
                    </p>
                  </td>
                  <td className="py-3 px-4 text-right tabular-nums font-medium">{r.ativos}</td>
                  <td className="py-3 px-4 text-right tabular-nums">{r.interacoes}</td>
                  <td className="py-3 px-4 text-right tabular-nums font-semibold text-[var(--crm-success-text)]">
                    {r.convertidos}
                  </td>
                  <td className="py-3 px-4 text-right tabular-nums">{r.reunioesMes}</td>
                  <td className="py-3 px-4 text-right">
                    <FintechButton
                      size="sm"
                      variant="secondary"
                      onClick={() => setInspectMember(r.member)}
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Ver CRM</span>
                    </FintechButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </FintechCard>

      {/* Manager Overview Modal */}
      {inspectMember && inspectedRow && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setInspectMember(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-6 space-y-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-[18px] font-semibold text-[var(--crm-text)]">
                  Visão do Gestor · {inspectMember.nome || inspectMember.email}
                </h3>
                <p className="text-[12.5px] text-[var(--crm-text-muted)]">
                  {inspectMember.email}
                  {inspectMember.especialidade ? ` · ${inspectMember.especialidade}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectMember(null)}
                className="w-8 h-8 rounded-lg hover:bg-[var(--crm-surface-2)] flex items-center justify-center text-[var(--crm-text-muted)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] p-3">
                <p className="text-[11px] text-[var(--crm-text-muted)]">Leads ativos</p>
                <p className="text-[20px] font-bold tabular-nums">{inspectedRow.ativos}</p>
              </div>
              <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] p-3">
                <p className="text-[11px] text-[var(--crm-text-muted)]">Interações</p>
                <p className="text-[20px] font-bold tabular-nums">{inspectedRow.interacoes}</p>
              </div>
              <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] p-3">
                <p className="text-[11px] text-[var(--crm-text-muted)]">Convertidos</p>
                <p className="text-[20px] font-bold tabular-nums text-[var(--crm-success-text)]">
                  {inspectedRow.convertidos}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] p-3">
                <p className="text-[11px] text-[var(--crm-text-muted)]">Reuniões/mês</p>
                <p className="text-[20px] font-bold tabular-nums">{inspectedRow.reunioesMes}</p>
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="text-[13.5px] font-semibold text-[var(--crm-text)]">
                Leads atribuídos ({inspectedRow.contacts.length})
              </h4>
              {inspectedRow.contacts.length === 0 ? (
                <p className="text-[12.5px] text-[var(--crm-text-muted)] py-4">
                  Nenhum lead atribuído a este membro ainda.
                </p>
              ) : (
                <div className="divide-y divide-[var(--crm-border)] rounded-xl border border-[var(--crm-border)] overflow-hidden">
                  {inspectedRow.contacts.slice(0, 12).map((c) => (
                    <div key={c.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-[12.5px]">
                      <div className="min-w-0">
                        <p className="font-medium text-[var(--crm-text)] truncate">{c.nome || 'Lead sem nome'}</p>
                        <p className="text-[11px] text-[var(--crm-text-muted)]">{c.telefone || ''}</p>
                      </div>
                      <StatusBadge
                        tone={c.comprou ? 'success' : c.lead_temperature === 'quente' ? 'danger' : c.lead_temperature === 'morno' ? 'warning' : 'neutral'}
                      >
                        {c.comprou ? 'Convertido' : c.lead_temperature || 'Frio'}
                      </StatusBadge>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
