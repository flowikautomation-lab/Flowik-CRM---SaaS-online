import { useEffect, useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { supabase } from '@/lib/supabase'
import { useTenant } from '@/contexts/TenantContext'
import type { Tables } from '@/types/database'
import { exportToExcel } from '@/lib/exportExcel'
import { formatBrl } from '@/lib/dashboard-helpers'
import { toast } from 'sonner'
import {
  EmptyStateCard,
  ErrorStateCard,
  FintechButton,
  FintechCard,
  PageHeader,
  SegmentedControl,
  SkeletonBlock,
  UnderlineTabs,
} from '@/components/ui/fintech'
import { BarChart3, Download } from 'lucide-react'

type Contact = Tables<'contacts'>
type Stage = Tables<'pipeline_stages'>
type Message = Tables<'messages'>
type Appointment = Tables<'appointments'>
type Product = Tables<'products'>
type ReportTab = 'comercial' | 'atendimento' | 'financeiro'

function RelatoriosSkeleton() {
  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-5" aria-busy="true" aria-label="Carregando relatórios">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <SkeletonBlock className="h-[31px] w-40" />
          <SkeletonBlock className="h-[20px] w-80" />
        </div>
        <div className="flex items-center gap-2">
          <SkeletonBlock className="h-9 w-9 rounded-full" />
          <SkeletonBlock className="h-9 w-9 rounded-full" />
          <SkeletonBlock className="h-9 w-36 rounded-lg" />
          <SkeletonBlock className="h-9 w-40 rounded-lg" />
        </div>
      </div>

      <SkeletonBlock className="h-10 w-96 rounded-lg" />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <SkeletonBlock key={i} className="h-[108px] rounded-2xl" />
        ))}
      </div>

      <SkeletonBlock className="h-[320px] rounded-2xl" />
      <SkeletonBlock className="h-[220px] rounded-2xl" />
    </div>
  )
}

export function RelatoriosPage() {
  const { currentTenant } = useTenant()
  const [tab, setTab] = useState<ReportTab>('comercial')
  const [periodo, setPeriodo] = useState<number>(30)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [contacts, setContacts] = useState<Contact[]>([])
  const [stages, setStages] = useState<Stage[]>([])
  const [messages, setMessages] = useState<Message[]>([])
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [products, setProducts] = useState<Product[]>([])

  const loadReportsData = async () => {
    if (!currentTenant) return
    setLoading(true)
    setLoadError(null)
    try {
      const since =
        periodo > 0
          ? new Date(Date.now() - periodo * 24 * 60 * 60 * 1000).toISOString()
          : '1970-01-01T00:00:00.000Z'

      const [cRes, sRes, mRes, aRes, pRes] = await Promise.all([
        supabase
          .from('contacts')
          .select('*')
          .eq('tenant_id', currentTenant.id)
          .order('criado_em', { ascending: false }),
        supabase
          .from('pipeline_stages')
          .select('*')
          .eq('tenant_id', currentTenant.id)
          .order('ordem', { ascending: true }),
        supabase
          .from('messages')
          .select('*')
          .eq('tenant_id', currentTenant.id)
          .gte('criado_em', since),
        supabase
          .from('appointments')
          .select('*')
          .eq('tenant_id', currentTenant.id)
          .gte('inicio', since),
        supabase.from('products').select('*').eq('tenant_id', currentTenant.id),
      ])

      if (cRes.error) throw cRes.error
      if (sRes.error) throw sRes.error
      if (mRes.error) throw mRes.error
      if (aRes.error) throw aRes.error
      if (pRes.error) throw pRes.error

      setContacts(cRes.data || [])
      setStages(sRes.data || [])
      setMessages(mRes.data || [])
      setAppointments(aRes.data || [])
      setProducts(pRes.data || [])
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Erro ao carregar relatórios.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadReportsData()
  }, [currentTenant?.id, periodo])

  const filteredContacts = useMemo(() => {
    if (periodo === 0) return contacts
    const cutoff = Date.now() - periodo * 24 * 60 * 60 * 1000
    return contacts.filter((c) => new Date(c.criado_em).getTime() >= cutoff)
  }, [contacts, periodo])

  const stageBreakdown = useMemo(() => {
    return stages.map((st) => {
      const items = filteredContacts.filter((c) => c.stage_id === st.id)
      const valorTotal = items.reduce((acc, c) => acc + (Number(c.valor_estimado) || 0), 0)
      const ticketMedio = items.length > 0 ? valorTotal / items.length : 0
      return {
        stage: st,
        name: st.nome,
        quantidade: items.length,
        valorTotal,
        ticketMedio,
      }
    })
  }, [stages, filteredContacts])

  const commercialMetrics = useMemo(() => {
    const totalLeads = filteredContacts.length
    const valorPipeline = filteredContacts.reduce(
      (acc, c) => acc + (Number(c.valor_estimado) || 0),
      0
    )
    const ticketMedio = totalLeads > 0 ? valorPipeline / totalLeads : 0
    const ganhoStageIds = stages
      .filter((s) => s.nome.toLowerCase().includes('ganho'))
      .map((s) => s.id)
    const leadsGanhos = filteredContacts.filter(
      (c) => c.stage_id && ganhoStageIds.includes(c.stage_id)
    )
    const taxaConversao = totalLeads > 0 ? (leadsGanhos.length / totalLeads) * 100 : 0
    const valorGanho = leadsGanhos.reduce((acc, c) => acc + (Number(c.valor_estimado) || 0), 0)

    return {
      totalLeads,
      valorPipeline,
      ticketMedio,
      taxaConversao,
      leadsGanhosCount: leadsGanhos.length,
      valorGanho,
    }
  }, [filteredContacts, stages])

  const serviceMetrics = useMemo(() => {
    const totalMsgs = messages.length
    const recebidas = messages.filter((m) => m.direcao === 'in').length
    const enviadas = messages.filter((m) => m.direcao === 'out').length
    const msgsIa = messages.filter((m) => m.remetente === 'ia').length
    const msgsHumano = messages.filter((m) => m.remetente === 'humano').length
    const automacaoPct = enviadas > 0 ? (msgsIa / enviadas) * 100 : 0
    const iaPausadaCount = contacts.filter((c) => c.ia_pausada).length
    const agendamentosConfirmados = appointments.filter((a) => a.status === 'confirmado').length
    const agendamentosConcluidos = appointments.filter((a) => a.status === 'concluido').length

    return {
      totalMsgs,
      recebidas,
      enviadas,
      msgsIa,
      msgsHumano,
      automacaoPct,
      iaPausadaCount,
      totalAgendamentos: appointments.length,
      agendamentosConfirmados,
      agendamentosConcluidos,
    }
  }, [messages, contacts, appointments])

  const serviceChartData = useMemo(
    () => [
      {
        name: 'Mensagens',
        Recebidas: serviceMetrics.recebidas,
        Enviadas: serviceMetrics.enviadas,
      },
      {
        name: 'Atendimento',
        Recebidas: serviceMetrics.msgsIa,
        Enviadas: serviceMetrics.msgsHumano,
      },
      {
        name: 'Agendamentos',
        Recebidas: serviceMetrics.agendamentosConfirmados,
        Enviadas: serviceMetrics.agendamentosConcluidos,
      },
    ],
    [serviceMetrics]
  )

  const financialMetrics = useMemo(() => {
    const activeProducts = products.filter((p) => p.ativo)
    const avgProductPrice =
      activeProducts.length > 0
        ? activeProducts.reduce((acc, p) => acc + Number(p.preco || 0), 0) / activeProducts.length
        : 0
    const perdidoIds = stages
      .filter((s) => s.nome.toLowerCase().includes('perdido'))
      .map((s) => s.id)
    const valorPerdido = filteredContacts
      .filter((c) => c.stage_id && perdidoIds.includes(c.stage_id))
      .reduce((acc, c) => acc + (Number(c.valor_estimado) || 0), 0)
    const valorEmAberto = Math.max(
      0,
      commercialMetrics.valorPipeline - commercialMetrics.valorGanho - valorPerdido
    )

    return {
      valorEmAberto,
      valorGanho: commercialMetrics.valorGanho,
      valorPerdido,
      activeProductsCount: activeProducts.length,
      avgProductPrice,
    }
  }, [products, stages, filteredContacts, commercialMetrics])

  const handleExportContactsExcel = () => {
    const stageMap = new Map(stages.map((s) => [s.id, s.nome]))
    const rows = contacts.map((c) => [
      c.nome || 'Sem nome',
      c.telefone || c.chat_id,
      c.stage_id ? stageMap.get(c.stage_id) || 'Sem estágio' : 'Sem estágio',
      Number(c.valor_estimado || 0).toFixed(2),
      c.tags.join(', '),
      c.ia_pausada ? 'Pausada' : 'Ativa',
      c.notas || '',
      new Date(c.criado_em).toLocaleString('pt-BR'),
    ])

    exportToExcel(
      `leads-contatos-${currentTenant?.slug || 'crm'}`,
      'Contatos e Leads',
      [
        'Nome',
        'Número / Telefone',
        'Estágio',
        'Valor Estimado (R$)',
        'Tags',
        'IA',
        'Notas',
        'Criado em',
      ],
      rows
    )
    toast.success(`${contacts.length} contatos exportados.`)
  }

  const handleExportActiveReport = () => {
    const slug = currentTenant?.slug || 'empresa'
    if (tab === 'comercial') {
      const rows = stageBreakdown.map((item) => [
        item.stage.nome,
        item.quantidade,
        item.valorTotal.toFixed(2),
        item.ticketMedio.toFixed(2),
      ])
      exportToExcel(
        `relatorio-comercial-${slug}`,
        'Comercial',
        ['Estágio do Funil', 'Quantidade de Leads', 'Valor Total (R$)', 'Ticket Médio (R$)'],
        rows
      )
      toast.success('Relatório comercial exportado.')
    } else if (tab === 'atendimento') {
      const rows: Array<Array<string | number>> = [
        ['Total de Mensagens', serviceMetrics.totalMsgs],
        ['Mensagens Recebidas', serviceMetrics.recebidas],
        ['Mensagens Enviadas', serviceMetrics.enviadas],
        ['Mensagens Enviadas pela IA', serviceMetrics.msgsIa],
        ['Mensagens Enviadas por Humanos', serviceMetrics.msgsHumano],
        ['Taxa de Automação IA (%)', serviceMetrics.automacaoPct.toFixed(1)],
        ['Contatos com IA Pausada', serviceMetrics.iaPausadaCount],
        ['Total de Agendamentos', serviceMetrics.totalAgendamentos],
        ['Agendamentos Confirmados', serviceMetrics.agendamentosConfirmados],
        ['Agendamentos Concluídos', serviceMetrics.agendamentosConcluidos],
      ]
      exportToExcel(`relatorio-atendimento-${slug}`, 'Atendimento', ['Indicador', 'Valor'], rows)
      toast.success('Relatório de atendimento exportado.')
    } else {
      const rows: Array<Array<string | number>> = [
        ['Receita Ganha (R$)', financialMetrics.valorGanho.toFixed(2)],
        ['Pipeline em Aberto (R$)', financialMetrics.valorEmAberto.toFixed(2)],
        ['Valor Perdido (R$)', financialMetrics.valorPerdido.toFixed(2)],
        ['Produtos/Serviços Ativos', financialMetrics.activeProductsCount],
        ['Preço Médio do Catálogo (R$)', financialMetrics.avgProductPrice.toFixed(2)],
        ...stageBreakdown.map((item) => [
          `Estágio: ${item.stage.nome} (R$)`,
          item.valorTotal.toFixed(2),
        ]),
      ]
      exportToExcel(
        `relatorio-financeiro-${slug}`,
        'Financeiro',
        ['Indicador Financeiro', 'Valor'],
        rows
      )
      toast.success('Relatório financeiro exportado.')
    }
  }

  if (loading) {
    return <RelatoriosSkeleton />
  }

  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-6">
      <PageHeader
        title="Relatórios"
        subtitle="Indicadores comerciais, de atendimento e financeiros"
        actions={
          <>
            <FintechButton variant="secondary" onClick={handleExportContactsExcel}>
              <Download className="w-4 h-4" />
              <span>Exportar leads</span>
            </FintechButton>
            <FintechButton variant="contrast" onClick={handleExportActiveReport}>
              <Download className="w-4 h-4" />
              <span>Exportar relatório</span>
            </FintechButton>
          </>
        }
      />

      {loadError ? (
        <ErrorStateCard description={loadError} onRetry={() => void loadReportsData()} />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <UnderlineTabs
              className="flex-1 min-w-[260px]"
              tabs={[
                { id: 'comercial' as const, label: 'Comercial' },
                { id: 'atendimento' as const, label: 'Atendimento' },
                { id: 'financeiro' as const, label: 'Financeiro' },
              ]}
              activeId={tab}
              onChange={setTab}
            />

            <SegmentedControl
              options={[
                { value: 90, label: '90D' },
                { value: 30, label: '30D' },
                { value: 7, label: '7D' },
                { value: 0, label: 'Tudo' },
              ]}
              value={periodo}
              onChange={setPeriodo}
            />
          </div>

          {tab === 'comercial' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <FintechCard className="space-y-2">
                  <p className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                    Total de leads
                  </p>
                  <p className="text-[26px] leading-[32px] font-semibold text-[var(--crm-text)] tabular-nums">
                    {commercialMetrics.totalLeads}
                  </p>
                </FintechCard>

                <FintechCard className="space-y-2">
                  <p className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                    Valor no funil
                  </p>
                  <p className="text-[26px] leading-[32px] font-semibold text-[var(--crm-text)] tabular-nums">
                    {formatBrl(commercialMetrics.valorPipeline)}
                  </p>
                </FintechCard>

                <FintechCard className="space-y-2">
                  <p className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                    Ticket médio
                  </p>
                  <p className="text-[26px] leading-[32px] font-semibold text-[var(--crm-text)] tabular-nums">
                    {formatBrl(commercialMetrics.ticketMedio)}
                  </p>
                </FintechCard>

                <FintechCard className="space-y-2">
                  <p className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                    Taxa de conversão
                  </p>
                  <p className="text-[26px] leading-[32px] font-semibold text-[var(--crm-text)] tabular-nums">
                    {commercialMetrics.taxaConversao.toFixed(1)}%
                  </p>
                </FintechCard>
              </div>

              {stageBreakdown.length === 0 ? (
                <EmptyStateCard
                  icon={BarChart3}
                  title="Sem dados no período"
                  description="Não há estágios ou leads registrados para exibir no período selecionado."
                />
              ) : (
                <>
                  <FintechCard className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
                        Valor estimado por estágio
                      </h2>
                      <div className="flex items-center gap-4 text-[12px] text-[var(--crm-text-muted)]">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full bg-[var(--crm-text)]" />
                          Valor total
                        </span>
                      </div>
                    </div>
                    <div className="h-[260px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={stageBreakdown} barCategoryGap="30%">
                          <CartesianGrid strokeDasharray="3 3" stroke="var(--crm-border)" vertical={false} />
                          <XAxis
                            dataKey="name"
                            tick={{ fill: 'var(--crm-text-subtle)', fontSize: 12 }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <YAxis
                            tick={{ fill: 'var(--crm-text-subtle)', fontSize: 12 }}
                            axisLine={false}
                            tickLine={false}
                            tickFormatter={(v) => `R$ ${Math.round(Number(v) / 1000)}k`}
                          />
                          <Tooltip
                            cursor={{ fill: 'var(--crm-surface-2)' }}
                            contentStyle={{
                              backgroundColor: 'var(--crm-surface)',
                              border: '1px solid var(--crm-border)',
                              borderRadius: '10px',
                              color: 'var(--crm-text)',
                              fontSize: '12px',
                            }}
                            formatter={(val) => [formatBrl(Number(val)), 'Valor total']}
                          />
                          <Bar dataKey="valorTotal" fill="var(--crm-chart-primary)" radius={[6, 6, 0, 0]} maxBarSize={44} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </FintechCard>

                  <FintechCard padding="p-0 overflow-hidden">
                    <div className="px-5 py-4 border-b border-[var(--crm-border)]">
                      <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
                        Desempenho por estágio do funil
                      </h2>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12px] font-medium text-[var(--crm-text-muted)]">
                            <th className="py-3 pl-5 pr-4">Estágio</th>
                            <th className="py-3 px-4">Leads</th>
                            <th className="py-3 px-4">Valor total</th>
                            <th className="py-3 pl-4 pr-5">Ticket médio</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--crm-border)]">
                          {stageBreakdown.map((row) => (
                            <tr
                              key={row.stage.id}
                              className="h-[56px] hover:bg-[var(--crm-surface-2)]/60 transition-colors"
                            >
                              <td className="py-3 pl-5 pr-4 text-[14px] font-semibold text-[var(--crm-text)]">
                                <span className="inline-flex items-center gap-2.5">
                                  <span
                                    className="w-2.5 h-2.5 rounded-full shrink-0"
                                    style={{ backgroundColor: row.stage.cor }}
                                  />
                                  {row.stage.nome}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-[14px] text-[var(--crm-text-muted)] tabular-nums">
                                {row.quantidade}
                              </td>
                              <td className="py-3 px-4 text-[14px] font-semibold text-[var(--crm-text)] tabular-nums">
                                {formatBrl(row.valorTotal)}
                              </td>
                              <td className="py-3 pl-4 pr-5 text-[14px] text-[var(--crm-text-muted)] tabular-nums">
                                {formatBrl(row.ticketMedio)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </FintechCard>
                </>
              )}
            </div>
          )}

          {tab === 'atendimento' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <FintechCard className="space-y-2">
                  <p className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                    Mensagens totais
                  </p>
                  <p className="text-[26px] leading-[32px] font-semibold text-[var(--crm-text)] tabular-nums">
                    {serviceMetrics.totalMsgs}
                  </p>
                </FintechCard>

                <FintechCard className="space-y-2">
                  <p className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                    Respostas da IA
                  </p>
                  <p className="text-[26px] leading-[32px] font-semibold text-[var(--crm-text)] tabular-nums">
                    {serviceMetrics.msgsIa}
                  </p>
                </FintechCard>

                <FintechCard className="space-y-2">
                  <p className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                    Automação por IA
                  </p>
                  <p className="text-[26px] leading-[32px] font-semibold text-[var(--crm-text)] tabular-nums">
                    {serviceMetrics.automacaoPct.toFixed(1)}%
                  </p>
                </FintechCard>

                <FintechCard className="space-y-2">
                  <p className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                    Agendamentos
                  </p>
                  <p className="text-[26px] leading-[32px] font-semibold text-[var(--crm-text)] tabular-nums">
                    {serviceMetrics.totalAgendamentos}
                  </p>
                </FintechCard>
              </div>

              <FintechCard className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
                    Comparativo operacional
                  </h2>
                  <div className="flex items-center gap-4 text-[12px] text-[var(--crm-text-muted)]">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[var(--crm-chart-muted)]" />
                      Recebidas / IA / Confirmados
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[var(--crm-chart-primary)]" />
                      Enviadas / Humano / Concluídos
                    </span>
                  </div>
                </div>
                <div className="h-[260px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={serviceChartData} barGap={8}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--crm-border)" vertical={false} />
                      <XAxis
                        dataKey="name"
                        tick={{ fill: 'var(--crm-text-subtle)', fontSize: 12 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fill: 'var(--crm-text-subtle)', fontSize: 12 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        cursor={{ fill: 'var(--crm-surface-2)' }}
                        contentStyle={{
                          backgroundColor: 'var(--crm-surface)',
                          border: '1px solid var(--crm-border)',
                          borderRadius: '10px',
                          color: 'var(--crm-text)',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="Recebidas" fill="var(--crm-chart-muted)" radius={[6, 6, 0, 0]} maxBarSize={42} />
                      <Bar dataKey="Enviadas" fill="var(--crm-chart-primary)" radius={[6, 6, 0, 0]} maxBarSize={42} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </FintechCard>

              <FintechCard padding="p-0 overflow-hidden">
                <div className="px-5 py-4 border-b border-[var(--crm-border)]">
                  <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
                    Detalhamento de atendimento
                  </h2>
                </div>
                <div className="divide-y divide-[var(--crm-border)]">
                  {[
                    { label: 'Mensagens recebidas', value: serviceMetrics.recebidas },
                    { label: 'Mensagens enviadas (total)', value: serviceMetrics.enviadas },
                    { label: 'Respostas humanas', value: serviceMetrics.msgsHumano },
                    { label: 'Contatos com IA pausada', value: serviceMetrics.iaPausadaCount },
                    {
                      label: 'Agendamentos confirmados',
                      value: serviceMetrics.agendamentosConfirmados,
                    },
                    {
                      label: 'Agendamentos concluídos',
                      value: serviceMetrics.agendamentosConcluidos,
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="px-5 py-3.5 flex items-center justify-between gap-4 text-[14px]"
                    >
                      <span className="text-[var(--crm-text-muted)]">{item.label}</span>
                      <span className="font-semibold text-[var(--crm-text)] tabular-nums">
                        {item.value}
                      </span>
                    </div>
                  ))}
                </div>
              </FintechCard>
            </div>
          )}

          {tab === 'financeiro' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <FintechCard className="space-y-2">
                  <p className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                    Receita ganha
                  </p>
                  <p className="text-[26px] leading-[32px] font-semibold text-[var(--crm-success)] tabular-nums">
                    {formatBrl(financialMetrics.valorGanho)}
                  </p>
                </FintechCard>

                <FintechCard className="space-y-2">
                  <p className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                    Em negociação
                  </p>
                  <p className="text-[26px] leading-[32px] font-semibold text-[var(--crm-text)] tabular-nums">
                    {formatBrl(financialMetrics.valorEmAberto)}
                  </p>
                </FintechCard>

                <FintechCard className="space-y-2">
                  <p className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                    Valor perdido
                  </p>
                  <p className="text-[26px] leading-[32px] font-semibold text-[var(--crm-danger-text)] tabular-nums">
                    {formatBrl(financialMetrics.valorPerdido)}
                  </p>
                </FintechCard>

                <FintechCard className="space-y-2">
                  <p className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                    Preço médio ({financialMetrics.activeProductsCount} ativos)
                  </p>
                  <p className="text-[26px] leading-[32px] font-semibold text-[var(--crm-text)] tabular-nums">
                    {formatBrl(financialMetrics.avgProductPrice)}
                  </p>
                </FintechCard>
              </div>

              <FintechCard padding="p-0 overflow-hidden">
                <div className="px-5 py-4 border-b border-[var(--crm-border)]">
                  <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
                    Distribuição financeira por estágio
                  </h2>
                </div>
                <div className="divide-y divide-[var(--crm-border)]">
                  {stageBreakdown.map((item) => {
                    const pct =
                      commercialMetrics.valorPipeline > 0
                        ? (item.valorTotal / commercialMetrics.valorPipeline) * 100
                        : 0
                    return (
                      <div key={item.stage.id} className="px-5 py-4 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[14px]">
                          <span className="font-medium text-[var(--crm-text)] inline-flex items-center gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: item.stage.cor }}
                            />
                            {item.stage.nome}
                            <span className="text-[13px] text-[var(--crm-text-muted)] tabular-nums">
                              ({item.quantidade} leads)
                            </span>
                          </span>
                          <span className="font-semibold text-[var(--crm-text)] tabular-nums">
                            {formatBrl(item.valorTotal)} ({pct.toFixed(1)}%)
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-[var(--crm-surface-3)] overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${pct}%`, backgroundColor: item.stage.cor }}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              </FintechCard>
            </div>
          )}
        </>
      )}
    </div>
  )
}
