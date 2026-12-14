import { useState, useEffect } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { useTenant } from '@/contexts/TenantContext'
import { supabase } from '@/lib/supabase'
import {
  MessageSquare,
  UserPlus,
  Bot,
  PhoneCall,
  CalendarCheck,
  TrendingUp,
  DollarSign,
} from 'lucide-react'
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'

interface DashboardData {
  conversas_hoje: number
  leads_novos: number
  nao_lidas: number
  ia_pausada: number
  agendamentos_proximos: number
  msgs_ia: number
  funil: Array<{ stage_id: string; nome: string; cor: string; total: number }>
  mensagens_por_dia: Array<{ dia: string; recebidas: number; enviadas: number }>
}

interface StageRevenueItem {
  nome: string
  cor: string
  valor: number
  leads: number
}

export function DashboardPage() {
  const { profile, user } = useAuth()
  const { currentTenant } = useTenant()
  const [periodo, setPeriodo] = useState<number>(7)
  const [activeTab, setActiveTab] = useState<'overview' | 'omnichannel'>('overview')
  const [data, setData] = useState<DashboardData | null>(null)
  const [stageRevenue, setStageRevenue] = useState<StageRevenueItem[]>([])
  const [channelBreakdown, setChannelBreakdown] = useState<
    Array<{ name: string; value: number; color: string }>
  >([])

  const greetingName =
    profile?.nome || user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Admin'

  useEffect(() => {
    if (!currentTenant) return

    async function loadMetrics() {
      const [rpcRes, stagesRes, contactsRes] = await Promise.all([
        supabase.rpc('dashboard_metrics', {
          p_tenant: currentTenant!.id,
          p_dias: periodo,
        }),
        supabase
          .from('pipeline_stages')
          .select('id, nome, cor, ordem')
          .eq('tenant_id', currentTenant!.id)
          .order('ordem', { ascending: true }),
        supabase
          .from('contacts')
          .select('stage_id, valor_estimado, ia_pausada, canal')
          .eq('tenant_id', currentTenant!.id),
      ])

      if (rpcRes.data) {
        setData(rpcRes.data as unknown as DashboardData)
      }

      const stages = stagesRes.data || []
      const contacts = (contactsRes.data || []) as Array<{
        stage_id: string | null
        valor_estimado: number | null
        ia_pausada: boolean
        canal?: string | null
      }>

      setStageRevenue(
        stages.map((s) => {
          const inStage = contacts.filter((c) => c.stage_id === s.id)
          return {
            nome: s.nome,
            cor: s.cor,
            leads: inStage.length,
            valor: inStage.reduce((sum, c) => sum + Number(c.valor_estimado || 0), 0),
          }
        })
      )

      const byChannel: Record<string, number> = {}
      contacts.forEach((c) => {
        const ch = c.canal || 'WhatsApp'
        byChannel[ch] = (byChannel[ch] || 0) + 1
      })
      const palette = ['#246BFF', '#38BDF8', '#10B981', '#8B5CF6', '#F59E0B']
      const entries = Object.entries(byChannel)
      setChannelBreakdown(
        entries.length > 0
          ? entries.map(([name, value], idx) => ({
              name,
              value,
              color: palette[idx % palette.length],
            }))
          : [{ name: 'Sem contatos ainda', value: 1, color: '#246BFF' }]
      )
    }

    loadMetrics()
  }, [currentTenant, periodo])

  const totalContacts = stageRevenue.reduce((s, r) => s + r.leads, 0)
  const totalPipelineValue = stageRevenue.reduce((s, r) => s + r.valor, 0)
  const funilCards = (data?.funil || []).slice(0, 4)

  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-6">
      {/* Header Row — Inspired by Reference UI */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[26px] font-semibold tracking-tight text-white">
            Olá, {greetingName}
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-white/50 flex items-center gap-2">
            {profile?.is_super_admin && (
              <span className="font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-white/10 text-white/80">
                ADMIN
              </span>
            )}
            <span>Visão completa de atendimento omnichannel, agentes IA e pipeline.</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-xl border border-white/[0.08] bg-[#121319] p-1">
            {[7, 30, 90].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setPeriodo(d)}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono transition-colors cursor-pointer ${
                  periodo === d
                    ? 'bg-[#246BFF] text-white'
                    : 'text-white/55 hover:text-white'
                }`}
              >
                {d}d
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="inline-flex rounded-xl border border-white/[0.08] bg-[#121319] p-1">
        <button
          type="button"
          onClick={() => setActiveTab('overview')}
          className={`px-4 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
            activeTab === 'overview'
              ? 'bg-[#1E202B] text-white'
              : 'text-white/55 hover:text-white'
          }`}
        >
          Dashboard Executivo
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('omnichannel')}
          className={`px-4 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
            activeTab === 'omnichannel'
              ? 'bg-[#1E202B] text-white'
              : 'text-white/55 hover:text-white'
          }`}
        >
          Omnichannel &amp; Voz IA
        </button>
      </div>

      {/* Top 3 Large Minimalist KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-white/[0.07] bg-[#111217] p-5 flex items-start justify-between">
          <div>
            <p className="text-xs text-white/50">Conversas Hoje / Atendimentos</p>
            <p className="mt-2 text-3xl font-semibold tracking-tight text-white tabular-nums">
              {data?.conversas_hoje ?? 0}
            </p>
            <p className="mt-1.5 text-[11px] font-mono text-white/40">
              {data?.msgs_ia ?? 0} respostas automáticas de IA
            </p>
          </div>
          <MessageSquare className="w-4 h-4 text-white/35" />
        </div>

        <div className="rounded-2xl border border-white/[0.07] bg-[#111217] p-5 flex items-start justify-between">
          <div>
            <p className="text-xs text-white/50">Novos Leads ({periodo} dias)</p>
            <p className="mt-2 text-3xl font-semibold tracking-tight text-white tabular-nums">
              {data?.leads_novos ?? 0}
            </p>
            <p className="mt-1.5 text-[11px] font-mono text-white/40">
              {data?.agendamentos_proximos ?? 0} agendamentos próximos
            </p>
          </div>
          <UserPlus className="w-4 h-4 text-white/35" />
        </div>

        <div className="rounded-2xl border border-white/[0.07] bg-[#111217] p-5 flex items-start justify-between">
          <div>
            <p className="text-xs text-white/50">Pipeline Estimado</p>
            <p className="mt-2 text-3xl font-semibold tracking-tight text-white tabular-nums">
              R$ {totalPipelineValue.toLocaleString('pt-BR')}
            </p>
            <p className="mt-1.5 text-[11px] font-mono text-white/40">
              {totalContacts} contatos ativos no funil
            </p>
          </div>
          <DollarSign className="w-4 h-4 text-white/35" />
        </div>
      </div>

      {/* Stage Classification Breakdown Row (Resonaa Reference Style) */}
      {funilCards.length > 0 && (
        <div className="rounded-2xl border border-white/[0.07] bg-[#111217] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-white/75">
              Distribuição do Funil por Estágio
            </p>
            <span className="text-[11px] font-mono text-white/40">
              {funilCards.length} estágios principais
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {funilCards.map((st) => {
              const pct = totalContacts > 0 ? Math.round((st.total / totalContacts) * 100) : 0
              return (
                <div
                  key={st.stage_id}
                  className="rounded-xl border border-white/[0.06] bg-[#161820] p-4 space-y-2.5"
                >
                  <p className="text-xs text-white/55">{st.nome}</p>
                  <div className="flex items-baseline justify-between">
                    <span className="text-xl font-semibold text-white tabular-nums">
                      {st.total} <span className="text-xs font-normal text-white/40">leads</span>
                    </span>
                    <span className="text-xs font-mono text-[#38BDF8]">{pct}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-white/[0.07] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${Math.max(pct, 6)}%`,
                        backgroundColor: st.cor || '#246BFF',
                      }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Charts Grid */}
      {activeTab === 'overview' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Area / Trend Chart */}
          <div className="lg:col-span-8 rounded-2xl border border-white/[0.07] bg-[#111217] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-medium text-white">Volume de Mensagens</h2>
                <p className="text-xs text-white/45">Recebidas vs Enviadas no período</p>
              </div>
              <TrendingUp className="w-4 h-4 text-[#246BFF]" />
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data?.mensagens_por_dia || []}>
                  <defs>
                    <linearGradient id="flowikBlue" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#246BFF" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#246BFF" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="flowikCyan" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#38BDF8" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#38BDF8" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                  <XAxis dataKey="dia" stroke="#6B7280" fontSize={11} />
                  <YAxis stroke="#6B7280" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#161820',
                      borderColor: 'rgba(255,255,255,0.1)',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="recebidas"
                    name="Recebidas"
                    stroke="#246BFF"
                    strokeWidth={2}
                    fill="url(#flowikBlue)"
                  />
                  <Area
                    type="monotone"
                    dataKey="enviadas"
                    name="Enviadas"
                    stroke="#38BDF8"
                    strokeWidth={2}
                    fill="url(#flowikCyan)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Channel / Source Donut Chart */}
          <div className="lg:col-span-4 rounded-2xl border border-white/[0.07] bg-[#111217] p-5 space-y-4">
            <div>
              <h2 className="text-sm font-medium text-white">Origem por Canal</h2>
              <p className="text-xs text-white/45">Distribuição omnichannel</p>
            </div>
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={channelBreakdown}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={52}
                    outerRadius={76}
                    paddingAngle={3}
                  >
                    {channelBreakdown.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#161820',
                      borderColor: 'rgba(255,255,255,0.1)',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-1.5">
              {channelBreakdown.map((item) => (
                <div key={item.name} className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 text-white/70">
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    {item.name}
                  </span>
                  <span className="font-mono text-white">{item.value}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Revenue by Stage BarChart */}
          <div className="lg:col-span-12 rounded-2xl border border-white/[0.07] bg-[#111217] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-medium text-white">Receita Estimada por Estágio</h2>
                <p className="text-xs text-white/45">Valor acumulado no pipeline comercial</p>
              </div>
              <CalendarCheck className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stageRevenue}>
                  <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                  <XAxis dataKey="nome" stroke="#6B7280" fontSize={11} />
                  <YAxis stroke="#6B7280" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#161820',
                      borderColor: 'rgba(255,255,255,0.1)',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="valor" name="Valor (R$)" fill="#246BFF" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-white/[0.07] bg-[#111217] p-5 space-y-2">
            <Bot className="w-4 h-4 text-[#246BFF]" />
            <p className="text-sm font-medium text-white">Atendimento Híbrido IA</p>
            <p className="text-xs text-white/55">
              {data?.ia_pausada ?? 0} conversas atualmente transferidas para atendentes humanos.
            </p>
          </div>
          <div className="rounded-2xl border border-white/[0.07] bg-[#111217] p-5 space-y-2">
            <PhoneCall className="w-4 h-4 text-emerald-400" />
            <p className="text-sm font-medium text-white">Voz com IA (Vapi / Twilio)</p>
            <p className="text-xs text-white/55">
              Acesse o módulo Ligações IA na barra lateral para acompanhar transcrições e resumos.
            </p>
          </div>
          <div className="rounded-2xl border border-white/[0.07] bg-[#111217] p-5 space-y-2">
            <MessageSquare className="w-4 h-4 text-[#38BDF8]" />
            <p className="text-sm font-medium text-white">Mensagens Não Lidas</p>
            <p className="text-xs text-white/55">
              {data?.nao_lidas ?? 0} mensagens aguardando visualização no Inbox Omnichannel.
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
