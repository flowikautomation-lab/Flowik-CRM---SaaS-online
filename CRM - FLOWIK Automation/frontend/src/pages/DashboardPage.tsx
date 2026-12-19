import { useState, useEffect, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { useTenant } from '@/contexts/TenantContext'
import { supabase } from '@/lib/supabase'
import {
  FintechButton,
  FintechCard,
  PageHeader,
  SegmentedControl,
} from '@/components/ui/fintech'
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  BarChart2,
  Building2,
  Calendar,
  ChevronRight,
  Info,
  MessageSquare,
  PieChart as PieChartIcon,
  Radio,
  Wallet,
} from 'lucide-react'
import {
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

const CHANNEL_COLORS = ['#2563EB', '#40C4AA', '#33CFFF', '#A4ABB8', '#FFBD4C']

function formatBrl(value: number): string {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
  })
}

export function DashboardPage() {
  const { profile, user } = useAuth()
  const { currentTenant } = useTenant()
  const [periodo, setPeriodo] = useState<number>(30)
  const [cardTab, setCardTab] = useState<'hoje' | 'pendentes'>('hoje')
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
            cor: s.cor || '#2563EB',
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
      const entries = Object.entries(byChannel)
      setChannelBreakdown(
        entries.length > 0
          ? entries.map(([name, value], idx) => ({
              name,
              value,
              color: CHANNEL_COLORS[idx % CHANNEL_COLORS.length],
            }))
          : []
      )
    }

    loadMetrics()
  }, [currentTenant, periodo])

  const totalContacts = stageRevenue.reduce((s, r) => s + r.leads, 0)
  const totalPipelineValue = stageRevenue.reduce((s, r) => s + r.valor, 0)
  const totalRecebidas = useMemo(
    () => (data?.mensagens_por_dia || []).reduce((s, d) => s + Number(d.recebidas || 0), 0),
    [data]
  )
  const totalEnviadas = useMemo(
    () => (data?.mensagens_por_dia || []).reduce((s, d) => s + Number(d.enviadas || 0), 0),
    [data]
  )
  const chartData = useMemo(
    () =>
      (data?.mensagens_por_dia || []).map((d) => ({
        dia: d.dia.slice(5),
        Recebidas: Number(d.recebidas || 0),
        Enviadas: Number(d.enviadas || 0),
      })),
    [data]
  )
  const gaugeData =
    channelBreakdown.length > 0
      ? channelBreakdown
      : [{ name: 'Sem leads', value: 1, color: '#272835' }]

  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-6">
      {/* Header matching Figma Fintech Dashboard */}
      <PageHeader
        title="Painel Comercial"
        subtitle={`Bem-vindo de volta, ${greetingName}!`}
        actions={
          <>
            <span className="inline-flex items-center gap-2 rounded-lg border border-[#272835] bg-[#14161F] px-3 py-2 text-[12px] text-[#A4ABB8]">
              <Building2 className="w-3.5 h-3.5 text-[#808897]" />
              <span className="max-w-[180px] truncate">{currentTenant?.nome || 'Workspace'}</span>
            </span>
            <Link to="/conexoes">
              <FintechButton variant="secondary">
                <Radio className="w-3.5 h-3.5" />
                <span>Conexões</span>
              </FintechButton>
            </Link>
          </>
        }
      />

      {/* Period Filter Toolbar matching Figma 12M / 1M / 7D / 24H row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <SegmentedControl
          value={periodo}
          onChange={setPeriodo}
          options={[
            { value: 90, label: '90D' },
            { value: 30, label: '30D' },
            { value: 7, label: '7D' },
          ]}
        />

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-2 rounded-lg border border-[#272835] bg-[#14161F] px-3 py-1.5 text-[12px] text-[#A4ABB8] tabular-nums">
            <Calendar className="w-3.5 h-3.5 text-[#808897]" />
            Últimos {periodo} dias
          </span>
        </div>
      </div>

      {/* Row 1: 3 Equal Cards matching My Balance / My Cards / Spending Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Card 1: Pipeline Estimado (My Balance) */}
        <FintechCard className="flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Wallet className="w-4 h-4 text-[#A4ABB8]" />
                <h2 className="text-[14px] font-semibold text-[#F8F9FB]">Pipeline Estimado</h2>
              </div>
              <Link
                to="/contatos"
                className="text-[12px] text-[#A4ABB8] hover:text-[#F8F9FB] transition-colors"
              >
                Ver funil
              </Link>
            </div>

            <div>
              <p className="text-[12px] text-[#808897]">BRL · Real brasileiro</p>
              <p className="mt-1 text-[32px] leading-[40px] font-semibold tracking-[-0.02em] text-[#F8F9FB] tabular-nums">
                {formatBrl(totalPipelineValue)}
              </p>
              <p className="mt-2 inline-flex items-center gap-1.5 text-[12px] text-[#40C4AA]">
                <span className="w-2 h-2 rounded-full bg-[#40C4AA]" />
                <span className="tabular-nums">{totalContacts}</span>
                <span>contatos ativos no funil</span>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <Link to="/contatos">
              <FintechButton variant="contrast" className="w-full">
                <ArrowUpRight className="w-3.5 h-3.5" />
                <span>Abrir Funil</span>
              </FintechButton>
            </Link>
            <Link to="/inbox">
              <FintechButton variant="secondary" className="w-full">
                <ArrowDownLeft className="w-3.5 h-3.5" />
                <span>Abrir Inbox</span>
              </FintechButton>
            </Link>
          </div>
        </FintechCard>

        {/* Card 2: Atendimento & Conversas (My Cards) */}
        <FintechCard className="flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#A4ABB8]" />
              <h2 className="text-[14px] font-semibold text-[#F8F9FB]">Atendimento</h2>
            </div>
            <Link
              to="/inbox"
              className="text-[12px] text-[#A4ABB8] hover:text-[#F8F9FB] transition-colors"
            >
              + Conversas
            </Link>
          </div>

          <SegmentedControl
            value={cardTab}
            onChange={setCardTab}
            className="w-fit"
            options={[
              { value: 'hoje', label: 'Hoje' },
              { value: 'pendentes', label: 'Pendentes' },
            ]}
          />

          <div className="rounded-xl border border-[#272835] bg-[#0D0D12] p-4 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] uppercase tracking-wider text-[#808897]">
                {cardTab === 'hoje' ? 'Resumo do dia' : 'Fila operacional'}
              </span>
              <span className="text-[11px] font-medium text-[#40C4AA]">Tempo real</span>
            </div>

            {cardTab === 'hoje' ? (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-[12px] text-[#808897]">Conversas hoje</p>
                  <p className="text-[24px] font-semibold text-[#F8F9FB] tabular-nums mt-0.5">
                    {data?.conversas_hoje ?? 0}
                  </p>
                </div>
                <div>
                  <p className="text-[12px] text-[#808897]">Respostas automáticas</p>
                  <p className="text-[24px] font-semibold text-[#F8F9FB] tabular-nums mt-0.5">
                    {data?.msgs_ia ?? 0}
                  </p>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-[12px] text-[#808897]">Não lidas</p>
                  <p className="text-[24px] font-semibold text-[#FFBD4C] tabular-nums mt-0.5">
                    {data?.nao_lidas ?? 0}
                  </p>
                </div>
                <div>
                  <p className="text-[12px] text-[#808897]">Agendamentos</p>
                  <p className="text-[24px] font-semibold text-[#F8F9FB] tabular-nums mt-0.5">
                    {data?.agendamentos_proximos ?? 0}
                  </p>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between pt-2 border-t border-[#272835] text-[12px]">
              <span className="text-[#808897]">Leads novos ({periodo}d)</span>
              <span className="font-semibold text-[#F8F9FB] tabular-nums">
                {data?.leads_novos ?? 0}
              </span>
            </div>
          </div>
        </FintechCard>

        {/* Card 3: Origem por Canal (Spending Summary semi-circle gauge) */}
        <FintechCard className="flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <PieChartIcon className="w-4 h-4 text-[#A4ABB8]" />
              <h2 className="text-[14px] font-semibold text-[#F8F9FB]">Origem por Canal</h2>
            </div>
            <span className="text-[11px] text-[#808897]">Omnichannel</span>
          </div>

          <div className="relative h-[142px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={gaugeData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="92%"
                  startAngle={180}
                  endAngle={0}
                  innerRadius={62}
                  outerRadius={86}
                  paddingAngle={channelBreakdown.length > 1 ? 3 : 0}
                  stroke="none"
                >
                  {gaugeData.map((entry, idx) => (
                    <Cell key={`${entry.name}-${idx}`} fill={entry.color} />
                  ))}
                </Pie>
                {channelBreakdown.length > 0 && (
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#1A1B25',
                      border: '1px solid #353849',
                      borderRadius: '8px',
                      color: '#F8F9FB',
                      fontSize: '12px',
                    }}
                  />
                )}
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-x-0 bottom-2 text-center pointer-events-none">
              <p className="text-[11px] text-[#808897]">Total de leads</p>
              <p className="text-[22px] font-semibold text-[#F8F9FB] tabular-nums leading-tight">
                {totalContacts}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-[#A4ABB8]">
            {(channelBreakdown.length > 0
              ? channelBreakdown.slice(0, 3)
              : [{ name: 'Aguardando leads', value: 0, color: '#272835' }]
            ).map((item) => (
              <span key={item.name} className="inline-flex items-center gap-1.5">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: item.color }}
                />
                <span>{item.name}</span>
              </span>
            ))}
          </div>

          <div className="rounded-lg border border-[rgba(51,207,255,0.22)] bg-[rgba(51,207,255,0.08)] px-3 py-2 flex items-center justify-between gap-2 text-[12px] text-[#7EDCF1]">
            <span className="truncate">
              Automação pausada em{' '}
              <strong className="font-semibold tabular-nums">{data?.ia_pausada ?? 0}</strong>{' '}
              conversas
            </span>
            <Info className="w-3.5 h-3.5 shrink-0" />
          </div>
        </FintechCard>
      </div>

      {/* Row 2: 8-col Grouped BarChart (Budget Overview) + 4-col Stage List (Recent Transactions) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Volume de Mensagens */}
        <FintechCard className="lg:col-span-8 flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <BarChart2 className="w-4 h-4 text-[#A4ABB8]" />
              <h2 className="text-[14px] font-semibold text-[#F8F9FB]">Volume de Mensagens</h2>
            </div>
            <div className="flex items-center gap-4 text-[12px] text-[#A4ABB8]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#2563EB]" />
                Recebidas
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#40C4AA]" />
                Enviadas
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-8">
            <div>
              <p className="text-[12px] text-[#808897]">Recebidas no período</p>
              <p className="text-[20px] font-semibold text-[#F8F9FB] tabular-nums mt-0.5">
                {totalRecebidas.toLocaleString('pt-BR')}
              </p>
            </div>
            <div>
              <p className="text-[12px] text-[#808897]">Enviadas no período</p>
              <p className="text-[20px] font-semibold text-[#F8F9FB] tabular-nums mt-0.5">
                {totalEnviadas.toLocaleString('pt-BR')}
              </p>
            </div>
          </div>

          <div className="h-[260px] w-full">
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} barGap={6}>
                  <CartesianGrid vertical={false} stroke="#272835" strokeDasharray="3 3" />
                  <XAxis
                    dataKey="dia"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#808897', fontSize: 11 }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#808897', fontSize: 11 }}
                    allowDecimals={false}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(255,255,255,0.03)' }}
                    contentStyle={{
                      backgroundColor: '#1A1B25',
                      border: '1px solid #353849',
                      borderRadius: '8px',
                      color: '#F8F9FB',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="Recebidas" fill="#2563EB" radius={[6, 6, 0, 0]} maxBarSize={22} />
                  <Bar dataKey="Enviadas" fill="#40C4AA" radius={[6, 6, 0, 0]} maxBarSize={22} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center rounded-xl border border-dashed border-[#272835] text-[13px] text-[#808897]">
                Sem mensagens registradas no período selecionado.
              </div>
            )}
          </div>
        </FintechCard>

        {/* Right: Distribuição do Funil (Recent Transactions list pattern) */}
        <FintechCard className="lg:col-span-4 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[14px] font-semibold text-[#F8F9FB]">Distribuição do Funil</h2>
              <span className="text-[12px] text-[#808897] tabular-nums">
                {stageRevenue.length} estágios
              </span>
            </div>

            {stageRevenue.length === 0 ? (
              <div className="py-10 text-center text-[13px] text-[#808897]">
                Nenhum estágio configurado ainda.
              </div>
            ) : (
              <div className="divide-y divide-[#272835]">
                {stageRevenue.slice(0, 5).map((stage) => {
                  const pct =
                    totalContacts > 0 ? Math.round((stage.leads / totalContacts) * 100) : 0
                  return (
                    <Link
                      key={stage.nome}
                      to="/contatos"
                      className="flex items-center justify-between gap-3 py-3 hover:bg-[#1A1B25]/50 -mx-2 px-2 rounded-lg transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="w-9 h-9 rounded-lg border border-[#272835] bg-[#1A1B25] flex items-center justify-center shrink-0"
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: stage.cor }}
                          />
                        </span>
                        <div className="min-w-0">
                          <p className="text-[13px] font-semibold text-[#F8F9FB] truncate">
                            {stage.nome}
                          </p>
                          <p className="text-[11px] text-[#808897] tabular-nums">
                            {stage.leads} {stage.leads === 1 ? 'lead' : 'leads'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 text-right">
                        <div>
                          <p className="text-[13px] font-semibold text-[#F8F9FB] tabular-nums">
                            {formatBrl(stage.valor)}
                          </p>
                          <p className="text-[11px] text-[#808897] tabular-nums">{pct}%</p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[#808897]" />
                      </div>
                    </Link>
                  )
                })}
              </div>
            )}
          </div>

          <Link to="/contatos">
            <FintechButton variant="secondary" className="w-full">
              <span>Ver todos no Funil</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </FintechButton>
          </Link>
        </FintechCard>
      </div>
    </div>
  )
}
