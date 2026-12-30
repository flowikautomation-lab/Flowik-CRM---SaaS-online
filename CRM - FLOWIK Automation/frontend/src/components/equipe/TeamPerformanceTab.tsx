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
import {
  Activity,
  AlertTriangle,
  Award,
  Calendar,
  Eye,
  Flame,
  MessageSquare,
  TrendingUp,
  Users,
  X,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { formatBrl } from '@/lib/dashboard-helpers'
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
  stage_id: string | null
  criado_em?: string | null
}

interface AppointmentRow {
  id: string
  contact_id: string | null
  origem: string | null
  status: string | null
  inicio: string
}

interface MessageRow {
  id: string
  contact_id: string | null
  direcao: string | null
  remetente: string | null
  criado_em: string
}

interface ActivityRow {
  id: string
  contact_id: string | null
  completed: boolean | null
}

const STAGNANT_MS = 48 * 60 * 60 * 1000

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
  const [messages, setMessages] = useState<MessageRow[]>([])
  const [activities, setActivities] = useState<ActivityRow[]>([])
  const [loading, setLoading] = useState(true)
  const [inspectMember, setInspectMember] = useState<PerfMemberInput | null>(null)
  const [monthlyGoal, setMonthlyGoal] = useState<number>(() => {
    try {
      const raw = Number(window.localStorage.getItem(`flowik:team-goal:${tenantId || 'default'}`) || '20')
      return Number.isFinite(raw) && raw > 0 ? raw : 20
    } catch {
      return 20
    }
  })
  const [editingGoal, setEditingGoal] = useState(false)

  useEffect(() => {
    if (!tenantId) return
    let active = true
    setLoading(true)
    const monthStart = new Date()
    monthStart.setDate(1)
    monthStart.setHours(0, 0, 0, 0)
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()

    void Promise.all([
      supabase
        .from('contacts')
        .select(
          'id, nome, telefone, assigned_user_id, lead_temperature, comprou, ultima_msg_em, valor_estimado, stage_id, criado_em'
        )
        .eq('tenant_id', tenantId)
        .limit(1500),
      supabase
        .from('appointments')
        .select('id, contact_id, origem, status, inicio')
        .eq('tenant_id', tenantId)
        .gte('inicio', monthStart.toISOString()),
      supabase
        .from('messages')
        .select('id, contact_id, direcao, remetente, criado_em')
        .eq('tenant_id', tenantId)
        .eq('direcao', 'out')
        .gte('criado_em', thirtyDaysAgo)
        .limit(2000),
      supabase
        .from('activities')
        .select('id, contact_id, completed')
        .eq('tenant_id', tenantId)
        .limit(500),
    ])
      .then(([cRes, aRes, mRes, actRes]) => {
        if (!active) return
        setContacts((cRes.data || []) as ContactRow[])
        setAppointments((aRes.data || []) as AppointmentRow[])
        setMessages((mRes.data || []) as MessageRow[])
        setActivities((actRes.data || []) as ActivityRow[])
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [tenantId])

  const metrics = useMemo(() => {
    const nowMs = Date.now()
    const apptsByContact = new Map<string, AppointmentRow[]>()
    for (const a of appointments) {
      if (!a.contact_id) continue
      const list = apptsByContact.get(a.contact_id) || []
      list.push(a)
      apptsByContact.set(a.contact_id, list)
    }

    const outMsgsByContact = new Map<string, { human: number; ai: number }>()
    for (const m of messages) {
      if (!m.contact_id) continue
      const cur = outMsgsByContact.get(m.contact_id) || { human: 0, ai: 0 }
      if (m.remetente === 'ia') cur.ai += 1
      else cur.human += 1
      outMsgsByContact.set(m.contact_id, cur)
    }

    const resolvedActsByContact = new Map<string, number>()
    for (const act of activities) {
      if (!act.contact_id || !act.completed) continue
      resolvedActsByContact.set(
        act.contact_id,
        (resolvedActsByContact.get(act.contact_id) || 0) + 1
      )
    }

    const aiConverted = contacts.filter((c) => !c.assigned_user_id && c.comprou).length
    const totalConverted = contacts.filter((c) => Boolean(c.comprou)).length
    const totalRevenue = contacts
      .filter((c) => Boolean(c.comprou))
      .reduce((sum, c) => sum + Number(c.valor_estimado || 0), 0)
    const assignedCount = contacts.filter((c) => Boolean(c.assigned_user_id)).length

    const rows = members.map((m) => {
      const mContacts = contacts.filter((c) => c.assigned_user_id === m.user_id)
      const ativos = mContacts.length
      const interacoes = mContacts.filter((c) => Boolean(c.ultima_msg_em)).length
      const convertidos = mContacts.filter((c) => Boolean(c.comprou)).length
      const taxaConversao = ativos > 0 ? Math.round((convertidos / ativos) * 100) : 0

      let reunioesMes = 0
      let msgsHuman = 0
      let msgsAi = 0
      let transbordosResolvidos = 0
      let quentes = 0
      let mornos = 0
      let frios = 0
      let parados48h = 0

      for (const c of mContacts) {
        reunioesMes += (apptsByContact.get(c.id) || []).filter((a) => a.status !== 'cancelado').length
        const msgStat = outMsgsByContact.get(c.id)
        if (msgStat) {
          msgsHuman += msgStat.human
          msgsAi += msgStat.ai
        }
        transbordosResolvidos += resolvedActsByContact.get(c.id) || 0

        if (c.lead_temperature === 'quente') quentes += 1
        else if (c.lead_temperature === 'morno') mornos += 1
        else frios += 1

        if (!c.comprou) {
          const refTime = c.ultima_msg_em || c.criado_em
          if (!refTime || nowMs - new Date(refTime).getTime() >= STAGNANT_MS) {
            parados48h += 1
          }
        }
      }

      const movimentacoes = interacoes + msgsHuman + reunioesMes + transbordosResolvidos
      const receita = mContacts
        .filter((c) => c.comprou)
        .reduce((sum, c) => sum + Number(c.valor_estimado || 0), 0)

      return {
        member: m,
        nomeCurto: (m.nome || m.email || 'Membro').split(' ')[0],
        ativos,
        interacoes,
        convertidos,
        taxaConversao,
        reunioesMes,
        msgsHuman,
        msgsAi,
        transbordosResolvidos,
        movimentacoes,
        quentes,
        mornos,
        frios,
        parados48h,
        receita,
        contacts: mContacts,
      }
    })

    // Add unassigned / AI-only row if there are contacts without an owner and members exist
    const unassignedContacts = contacts.filter((c) => !c.assigned_user_id)
    const totalMovimentacoes = rows.reduce((s, r) => s + r.movimentacoes, 0) + messages.length
    const totalParados48h = contacts.filter((c) => {
      if (c.comprou) return false
      const refTime = c.ultima_msg_em || c.criado_em
      return !refTime || nowMs - new Date(refTime).getTime() >= STAGNANT_MS
    }).length

    rows.sort(
      (a, b) =>
        b.convertidos - a.convertidos ||
        b.movimentacoes - a.movimentacoes ||
        b.ativos - a.ativos
    )

    const topConverterId =
      rows.find((r) => r.convertidos > 0)?.member.user_id || null
    const topActiveId =
      [...rows].sort((a, b) => b.movimentacoes - a.movimentacoes).find((r) => r.movimentacoes > 0)
        ?.member.user_id || null

    return {
      rows,
      aiConverted,
      totalConverted,
      totalRevenue,
      assignedCount,
      unassignedCount: unassignedContacts.length,
      totalContacts: contacts.length,
      totalAppts: appointments.filter((a) => a.status !== 'cancelado').length,
      totalMovimentacoes,
      totalParados48h,
      topConverterId,
      topActiveId,
    }
  }, [members, contacts, appointments, messages, activities])

  const axisColor = theme === 'dark' ? '#94A3B8' : '#64748B'
  const gridColor = theme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.07)'
  const tooltipBg = theme === 'dark' ? '#14161F' : '#FFFFFF'
  const tooltipBorder = theme === 'dark' ? '#272835' : '#DFE1E6'

  const inspectedRow = inspectMember
    ? metrics.rows.find((r) => r.member.user_id === inspectMember.user_id) || null
    : null

  const assignedPct =
    metrics.totalContacts > 0
      ? Math.round((metrics.assignedCount / metrics.totalContacts) * 100)
      : 0
  const teamConvPct =
    metrics.totalContacts > 0
      ? Math.round((metrics.totalConverted / metrics.totalContacts) * 100)
      : 0

  return (
    <div className="space-y-5">
      {/* Monthly Team Goal & Gamification Ranking */}
      <FintechCard className="p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-amber-500/12 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Award className="w-4.5 h-4.5" />
            </span>
            <div>
              <h3 className="text-[14.5px] font-semibold text-[var(--crm-text)]">
                Meta mensal do time e ranking
              </h3>
              <p className="text-[12px] text-[var(--crm-text-muted)]">
                {metrics.totalConverted} de {monthlyGoal} conversões atingidas ({Math.min(100, Math.round((metrics.totalConverted / Math.max(1, monthlyGoal)) * 100))}%)
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {editingGoal ? (
              <>
                <input
                  type="number"
                  min={1}
                  max={10000}
                  value={monthlyGoal}
                  onChange={(e) => setMonthlyGoal(Math.max(1, Number(e.target.value) || 1))}
                  className="w-20 h-8 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-2 text-[12.5px] text-[var(--crm-text)]"
                />
                <FintechButton
                  size="sm"
                  onClick={() => {
                    try {
                      window.localStorage.setItem(
                        `flowik:team-goal:${tenantId || 'default'}`,
                        String(monthlyGoal)
                      )
                    } catch {
                      // ignore
                    }
                    setEditingGoal(false)
                  }}
                >
                  Salvar
                </FintechButton>
              </>
            ) : (
              <FintechButton variant="secondary" size="sm" onClick={() => setEditingGoal(true)}>
                Editar meta
              </FintechButton>
            )}
          </div>
        </div>
        <div className="w-full h-2.5 rounded-full bg-[var(--crm-surface-3)] overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#2563EB] to-[#10B981] transition-all duration-500"
            style={{
              width: `${Math.min(100, Math.round((metrics.totalConverted / Math.max(1, monthlyGoal)) * 100))}%`,
            }}
          />
        </div>
        {metrics.rows.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
            {metrics.rows.slice(0, 3).map((r, idx) => {
              const medal = idx === 0 ? 'Ouro' : idx === 1 ? 'Prata' : 'Bronze'
              const badgeTone =
                idx === 0
                  ? 'border-amber-400/50 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                  : idx === 1
                    ? 'border-slate-400/50 bg-slate-500/10 text-slate-700 dark:text-slate-300'
                    : 'border-orange-400/50 bg-orange-500/10 text-orange-700 dark:text-orange-300'
              const award =
                r.member.user_id === metrics.topConverterId
                  ? 'Líder de conversão'
                  : r.member.user_id === metrics.topActiveId
                    ? 'Velocidade máxima'
                    : 'Destaque do mês'
              return (
                <div
                  key={r.member.user_id}
                  className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/60 p-3 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-[var(--crm-text)] truncate">
                      {idx + 1}º · {r.nomeCurto}
                    </p>
                    <p className="text-[11px] text-[var(--crm-text-muted)]">
                      {r.convertidos} venda(s) · {r.reunioesMes} reunião(ões)
                    </p>
                  </div>
                  <span className={`text-[10.5px] font-semibold rounded-md border px-2 py-0.5 shrink-0 ${badgeTone}`}>
                    {medal} · {award}
                  </span>
                </div>
              )
            })}
          </div>
        )}
      </FintechCard>

      {/* KPI Summary Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <FintechCard className="p-4 flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-[12px] text-[var(--crm-text-muted)]">Leads na carteira</p>
            <p className="text-[24px] font-bold tabular-nums text-[var(--crm-text)]">
              {metrics.totalContacts}
            </p>
            <p className="text-[11px] text-[var(--crm-text-subtle)]">
              {assignedPct}% atribuídos ({metrics.unassignedCount} com IA)
            </p>
          </div>
          <span className="w-9 h-9 rounded-xl bg-[#2563EB]/10 text-[#2563EB] flex items-center justify-center shrink-0">
            <Users className="w-4.5 h-4.5" />
          </span>
        </FintechCard>

        <FintechCard className="p-4 flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-[12px] text-[var(--crm-text-muted)]">Conversão & Receita</p>
            <p className="text-[24px] font-bold tabular-nums text-[var(--crm-text)]">
              {teamConvPct}%
            </p>
            <p className="text-[11px] text-[var(--crm-success-text)] font-medium">
              {metrics.totalConverted} venda(s) · {formatBrl(metrics.totalRevenue)}
            </p>
          </div>
          <span className="w-9 h-9 rounded-xl bg-[#10B981]/10 text-[#10B981] flex items-center justify-center shrink-0">
            <TrendingUp className="w-4.5 h-4.5" />
          </span>
        </FintechCard>

        <FintechCard className="p-4 flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-[12px] text-[var(--crm-text-muted)]">Movimentações (30d)</p>
            <p className="text-[24px] font-bold tabular-nums text-[var(--crm-text)]">
              {metrics.totalMovimentacoes}
            </p>
            <p className="text-[11px] text-[var(--crm-text-subtle)]">
              Mensagens, reuniões e transbordos
            </p>
          </div>
          <span className="w-9 h-9 rounded-xl bg-[#0EA5E9]/10 text-[#0EA5E9] flex items-center justify-center shrink-0">
            <Activity className="w-4.5 h-4.5" />
          </span>
        </FintechCard>

        <FintechCard className="p-4 flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-[12px] text-[var(--crm-text-muted)]">Reuniões no mês</p>
            <p className="text-[24px] font-bold tabular-nums text-[var(--crm-text)]">
              {metrics.totalAppts}
            </p>
            <p className="text-[11px] text-[var(--crm-warning-text)] font-medium">
              {metrics.totalParados48h} lead(s) parado(s) &gt;48h
            </p>
          </div>
          <span className="w-9 h-9 rounded-xl bg-[#F59E0B]/10 text-[#F59E0B] flex items-center justify-center shrink-0">
            <Calendar className="w-4.5 h-4.5" />
          </span>
        </FintechCard>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <FintechCard className="xl:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
                Performance por membro da equipe
              </h2>
              <p className="text-[12.5px] text-[var(--crm-text-muted)]">
                Comparativo proporcional de leads ativos, interações, conversões e reuniões no mês
              </p>
            </div>
          </div>

          <div className="h-[290px] w-full">
            {loading ? (
              <div className="h-full w-full rounded-xl crm-skeleton" />
            ) : metrics.rows.length === 0 ? (
              <div className="h-full flex items-center justify-center text-[13px] text-[var(--crm-text-muted)]">
                Convide membros para visualizar o ranking de performance.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={metrics.rows}
                  margin={{ top: 12, right: 16, left: -12, bottom: 4 }}
                  barGap={6}
                  barCategoryGap="28%"
                >
                  <defs>
                    <linearGradient id="perfAtivos" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#2563EB" stopOpacity={0.95} />
                      <stop offset="100%" stopColor="#60A5FA" stopOpacity={0.85} />
                    </linearGradient>
                    <linearGradient id="perfInteracoes" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#0EA5E9" stopOpacity={0.95} />
                      <stop offset="100%" stopColor="#7DD3FC" stopOpacity={0.85} />
                    </linearGradient>
                    <linearGradient id="perfConvertidos" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10B981" stopOpacity={0.95} />
                      <stop offset="100%" stopColor="#6EE7B7" stopOpacity={0.85} />
                    </linearGradient>
                    <linearGradient id="perfReunioes" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#F59E0B" stopOpacity={0.95} />
                      <stop offset="100%" stopColor="#FCD34D" stopOpacity={0.85} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis
                    dataKey="nomeCurto"
                    tick={{ fill: axisColor, fontSize: 12, fontWeight: 500 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: axisColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: gridColor }}
                    contentStyle={{
                      backgroundColor: tooltipBg,
                      borderColor: tooltipBorder,
                      borderRadius: 12,
                      fontSize: 12,
                      boxShadow: '0 10px 30px rgba(0,0,0,0.12)',
                    }}
                  />
                  <Legend
                    iconType="circle"
                    iconSize={8}
                    wrapperStyle={{ fontSize: 12, paddingTop: 10 }}
                  />
                  <Bar dataKey="ativos" name="Leads ativos" fill="url(#perfAtivos)" radius={[6, 6, 0, 0]} maxBarSize={28} />
                  <Bar dataKey="interacoes" name="Interações" fill="url(#perfInteracoes)" radius={[6, 6, 0, 0]} maxBarSize={28} />
                  <Bar dataKey="convertidos" name="Convertidos" fill="url(#perfConvertidos)" radius={[6, 6, 0, 0]} maxBarSize={28} />
                  <Bar dataKey="reunioesMes" name="Reuniões/mês" fill="url(#perfReunioes)" radius={[6, 6, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </FintechCard>

        <FintechCard className="xl:col-span-5 space-y-4">
          <div>
            <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
              Saúde e temperatura da carteira
            </h2>
            <p className="text-[12.5px] text-[var(--crm-text-muted)]">
              Distribuição de leads quentes, mornos, frios e parados há mais de 48h
            </p>
          </div>
          <div className="h-[290px] w-full">
            {loading ? (
              <div className="h-full w-full rounded-xl crm-skeleton" />
            ) : metrics.rows.length === 0 ? (
              <div className="h-full flex items-center justify-center text-[13px] text-[var(--crm-text-muted)]">
                Sem membros cadastrados.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={metrics.rows}
                  margin={{ top: 12, right: 12, left: -12, bottom: 4 }}
                  barCategoryGap="30%"
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis
                    dataKey="nomeCurto"
                    tick={{ fill: axisColor, fontSize: 12, fontWeight: 500 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: axisColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: gridColor }}
                    contentStyle={{
                      backgroundColor: tooltipBg,
                      borderColor: tooltipBorder,
                      borderRadius: 12,
                      fontSize: 12,
                    }}
                  />
                  <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 10 }} />
                  <Bar dataKey="quentes" name="Quentes" stackId="temp" fill="#EF4444" maxBarSize={36} />
                  <Bar dataKey="mornos" name="Mornos" stackId="temp" fill="#F59E0B" maxBarSize={36} />
                  <Bar dataKey="frios" name="Frios" stackId="temp" fill="#3B82F6" radius={[6, 6, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </FintechCard>
      </div>

      {/* Individual Development & Recognition Cards */}
      <div className="space-y-3">
        <div>
          <h3 className="text-[15.5px] font-semibold text-[var(--crm-text)]">
            Mapeamento de movimentação e desenvolvimento por membro
          </h3>
          <p className="text-[12.5px] text-[var(--crm-text-muted)]">
            Acompanhe entregas individuais, taxa de conversão, uso da IA e alertas de carteira para reconhecer ou orientar cada colaborador.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {metrics.rows.map((r) => {
            const badges: Array<{ label: string; tone: 'success' | 'info' | 'warning' | 'danger' }> = []
            if (metrics.topConverterId === r.member.user_id) {
              badges.push({ label: 'Destaque em Conversão', tone: 'success' })
            }
            if (metrics.topActiveId === r.member.user_id) {
              badges.push({ label: 'Alta Atividade no CRM', tone: 'info' })
            }
            if (r.quentes >= 2) {
              badges.push({ label: 'Carteira Aquecida', tone: 'warning' })
            }
            if (r.parados48h > 0) {
              badges.push({ label: `${r.parados48h} parado(s) >48h`, tone: 'danger' })
            }

            return (
              <FintechCard key={r.member.user_id} className="p-5 flex flex-col gap-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-[var(--crm-accent-soft)] text-[var(--crm-accent)] font-semibold text-[14px] flex items-center justify-center shrink-0">
                      {(r.member.nome || r.member.email || 'M').charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold text-[var(--crm-text)] truncate">
                        {r.member.nome || r.member.email}
                      </p>
                      <p className="text-[11.5px] text-[var(--crm-text-muted)] truncate">
                        {[r.member.cargo, r.member.especialidade].filter(Boolean).join(' · ') ||
                          r.member.role}
                      </p>
                    </div>
                  </div>
                  <FintechButton
                    size="sm"
                    variant="secondary"
                    onClick={() => setInspectMember(r.member)}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>CRM</span>
                  </FintechButton>
                </div>

                {badges.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {badges.map((b) => (
                      <StatusBadge key={b.label} tone={b.tone}>
                        {b.tone === 'success' && <Award className="w-3 h-3 mr-0.5 inline" />}
                        {b.tone === 'danger' && <AlertTriangle className="w-3 h-3 mr-0.5 inline" />}
                        {b.tone === 'warning' && <Flame className="w-3 h-3 mr-0.5 inline" />}
                        {b.label}
                      </StatusBadge>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-[var(--crm-surface-2)] border border-[var(--crm-border)] py-2.5 px-2">
                    <p className="text-[10.5px] text-[var(--crm-text-muted)]">Conversão</p>
                    <p className="text-[15px] font-bold tabular-nums text-[var(--crm-success-text)]">
                      {r.taxaConversao}%
                    </p>
                  </div>
                  <div className="rounded-xl bg-[var(--crm-surface-2)] border border-[var(--crm-border)] py-2.5 px-2">
                    <p className="text-[10.5px] text-[var(--crm-text-muted)]">Movimentos</p>
                    <p className="text-[15px] font-bold tabular-nums text-[var(--crm-text)]">
                      {r.movimentacoes}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[var(--crm-surface-2)] border border-[var(--crm-border)] py-2.5 px-2">
                    <p className="text-[10.5px] text-[var(--crm-text-muted)]">Receita</p>
                    <p className="text-[13px] font-bold tabular-nums text-[var(--crm-text)] truncate">
                      {formatBrl(r.receita)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[var(--crm-text-muted)] pt-2 border-t border-[var(--crm-border)]">
                  <span className="inline-flex items-center gap-1">
                    <MessageSquare className="w-3.5 h-3.5" />
                    {r.msgsHuman} humano · {r.msgsAi} IA
                  </span>
                  <span>
                    {r.reunioesMes} reunião(ões) · {r.transbordosResolvidos} transbordo(s)
                  </span>
                </div>
              </FintechCard>
            )
          })}
        </div>
      </div>

      {/* Detailed Ranking Table */}
      <FintechCard className="overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[var(--crm-text-muted)]">
                <th className="py-3 px-4 font-medium">Membro</th>
                <th className="py-3 px-4 font-medium text-right">Leads ativos</th>
                <th className="py-3 px-4 font-medium text-right">Interações</th>
                <th className="py-3 px-4 font-medium text-right">Convertidos</th>
                <th className="py-3 px-4 font-medium text-right">Taxa conv.</th>
                <th className="py-3 px-4 font-medium text-right">Parados &gt;48h</th>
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
                      {[r.member.cargo, r.member.especialidade].filter(Boolean).join(' · ') ||
                        r.member.role}
                    </p>
                  </td>
                  <td className="py-3 px-4 text-right tabular-nums font-medium">{r.ativos}</td>
                  <td className="py-3 px-4 text-right tabular-nums">{r.interacoes}</td>
                  <td className="py-3 px-4 text-right tabular-nums font-semibold text-[var(--crm-success-text)]">
                    {r.convertidos}
                  </td>
                  <td className="py-3 px-4 text-right tabular-nums">{r.taxaConversao}%</td>
                  <td className="py-3 px-4 text-right tabular-nums">
                    <span className={r.parados48h > 0 ? 'text-[var(--crm-danger-text)] font-semibold' : 'text-[var(--crm-text-muted)]'}>
                      {r.parados48h}
                    </span>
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
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-center justify-center p-4"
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
                <p className="text-[11px] text-[var(--crm-text-muted)]">Movimentações</p>
                <p className="text-[20px] font-bold tabular-nums">{inspectedRow.movimentacoes}</p>
              </div>
              <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] p-3">
                <p className="text-[11px] text-[var(--crm-text-muted)]">Convertidos</p>
                <p className="text-[20px] font-bold tabular-nums text-[var(--crm-success-text)]">
                  {inspectedRow.convertidos}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] p-3">
                <p className="text-[11px] text-[var(--crm-text-muted)]">Parados &gt;48h</p>
                <p className="text-[20px] font-bold tabular-nums text-[var(--crm-danger-text)]">
                  {inspectedRow.parados48h}
                </p>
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
                  {inspectedRow.contacts.slice(0, 15).map((c) => (
                    <div
                      key={c.id}
                      className="px-4 py-2.5 flex items-center justify-between gap-3 text-[12.5px]"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-[var(--crm-text)] truncate">
                          {c.nome || 'Lead sem nome'}
                        </p>
                        <p className="text-[11px] text-[var(--crm-text-muted)]">
                          {c.telefone || ''}
                        </p>
                      </div>
                      <StatusBadge
                        tone={
                          c.comprou
                            ? 'success'
                            : c.lead_temperature === 'quente'
                              ? 'danger'
                              : c.lead_temperature === 'morno'
                                ? 'warning'
                                : 'neutral'
                        }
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
