import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useTenant } from '@/contexts/TenantContext'
import type { Tables } from '@/types/database'
import { exportToExcel } from '@/lib/exportExcel'
import { toast } from 'sonner'
import {
  BarChart3,
  Download,
  DollarSign,
  MessageSquare,
  TrendingUp,
  Users,
  Bot,
  CalendarCheck,
  Briefcase,
  Package,
  Loader2,
} from 'lucide-react'

type Contact = Tables<'contacts'>
type Stage = Tables<'pipeline_stages'>
type Message = Tables<'messages'>
type Appointment = Tables<'appointments'>
type Product = Tables<'products'>

type ReportTab = 'comercial' | 'atendimento' | 'financeiro'

export function RelatoriosPage() {
  const { currentTenant } = useTenant()
  const [tab, setTab] = useState<ReportTab>('comercial')
  const [periodo, setPeriodo] = useState<number>(30)
  const [loading, setLoading] = useState(true)

  const [contacts, setContacts] = useState<Contact[]>([])
  const [stages, setStages] = useState<Stage[]>([])
  const [messages, setMessages] = useState<Message[]>([])
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [products, setProducts] = useState<Product[]>([])

  useEffect(() => {
    if (!currentTenant) return
    let active = true

    async function loadReportsData() {
      setLoading(true)
      const since =
        periodo > 0
          ? new Date(Date.now() - periodo * 24 * 60 * 60 * 1000).toISOString()
          : '1970-01-01T00:00:00.000Z'

      const [cRes, sRes, mRes, aRes, pRes] = await Promise.all([
        supabase
          .from('contacts')
          .select('*')
          .eq('tenant_id', currentTenant!.id)
          .order('criado_em', { ascending: false }),
        supabase
          .from('pipeline_stages')
          .select('*')
          .eq('tenant_id', currentTenant!.id)
          .order('ordem', { ascending: true }),
        supabase
          .from('messages')
          .select('*')
          .eq('tenant_id', currentTenant!.id)
          .gte('criado_em', since),
        supabase
          .from('appointments')
          .select('*')
          .eq('tenant_id', currentTenant!.id)
          .gte('data_hora', since),
        supabase
          .from('products')
          .select('*')
          .eq('tenant_id', currentTenant!.id),
      ])

      if (!active) return
      setContacts(cRes.data || [])
      setStages(sRes.data || [])
      setMessages(mRes.data || [])
      setAppointments(aRes.data || [])
      setProducts(pRes.data || [])
      setLoading(false)
    }

    loadReportsData()
    return () => {
      active = false
    }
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

  const formatMoney = (v: number) =>
    v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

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
      ['Nome', 'Numero / Telefone', 'Estagio', 'Valor Estimado (R$)', 'Tags', 'IA', 'Notas', 'Criado em'],
      rows
    )
    toast.success(`${contacts.length} contatos exportados para Excel!`)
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
        ['Estagio do Funil', 'Quantidade de Leads', 'Valor Total (R$)', 'Ticket Medio (R$)'],
        rows
      )
      toast.success('Relatório Comercial exportado para Excel!')
    } else if (tab === 'atendimento') {
      const rows: Array<Array<string | number>> = [
        ['Total de Mensagens', serviceMetrics.totalMsgs],
        ['Mensagens Recebidas', serviceMetrics.recebidas],
        ['Mensagens Enviadas', serviceMetrics.enviadas],
        ['Mensagens Enviadas pela IA', serviceMetrics.msgsIa],
        ['Mensagens Enviadas por Humanos', serviceMetrics.msgsHumano],
        ['Taxa de Automacao IA (%)', serviceMetrics.automacaoPct.toFixed(1)],
        ['Contatos com IA Pausada', serviceMetrics.iaPausadaCount],
        ['Total de Agendamentos', serviceMetrics.totalAgendamentos],
        ['Agendamentos Confirmados', serviceMetrics.agendamentosConfirmados],
        ['Agendamentos Concluidos', serviceMetrics.agendamentosConcluidos],
      ]
      exportToExcel(
        `relatorio-atendimento-${slug}`,
        'Atendimento',
        ['Indicador', 'Valor'],
        rows
      )
      toast.success('Relatório de Atendimento exportado para Excel!')
    } else {
      const rows: Array<Array<string | number>> = [
        ['Receita Ganha (R$)', financialMetrics.valorGanho.toFixed(2)],
        ['Pipeline em Aberto (R$)', financialMetrics.valorEmAberto.toFixed(2)],
        ['Valor Perdido (R$)', financialMetrics.valorPerdido.toFixed(2)],
        ['Produtos/Servicos Ativos', financialMetrics.activeProductsCount],
        ['Preco Medio do Catalogo (R$)', financialMetrics.avgProductPrice.toFixed(2)],
        ...stageBreakdown.map((item) => [
          `Estagio: ${item.stage.nome} (R$)`,
          item.valorTotal.toFixed(2),
        ]),
      ]
      exportToExcel(
        `relatorio-financeiro-${slug}`,
        'Financeiro',
        ['Indicador Financeiro', 'Valor'],
        rows
      )
      toast.success('Relatório Financeiro exportado para Excel!')
    }
  }

  return (
    <div className="h-full overflow-y-auto p-5 space-y-5">
      {/* Header Corporativo */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#D8E0EB] dark:border-[#343C4A]">
        <div>
          <h1 className="text-lg font-bold text-[#1E232B] dark:text-white tracking-tight flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-[#1D4ED8]" />
            Relatórios Gerenciais
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Indicadores comerciais, operacionais e financeiros de {currentTenant?.nome || 'sua empresa'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportContactsExcel}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-white dark:bg-[#272D37] hover:bg-slate-50 dark:hover:bg-[#2F3643] text-[#1E232B] dark:text-slate-100 text-xs font-semibold cursor-pointer transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-emerald-600" />
            Exportar Leads (Excel)
          </button>

          <button
            type="button"
            onClick={handleExportActiveReport}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold cursor-pointer transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar Relatório (Excel)
          </button>
        </div>
      </div>

      {/* Filtros de Aba e Período */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center bg-white dark:bg-[#272D37] rounded-md border border-[#D8E0EB] dark:border-[#343C4A] divide-x divide-[#D8E0EB] dark:divide-[#343C4A] overflow-hidden">
          {[
            { id: 'comercial' as const, label: 'Comercial', icon: Briefcase },
            { id: 'atendimento' as const, label: 'Atendimento', icon: MessageSquare },
            { id: 'financeiro' as const, label: 'Financeiro', icon: DollarSign },
          ].map((item) => {
            const Icon = item.icon
            const active = tab === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#1D4ED8] text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#2F3643]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            )
          })}
        </div>

        <div className="inline-flex items-center bg-white dark:bg-[#272D37] rounded-md border border-[#D8E0EB] dark:border-[#343C4A] divide-x divide-[#D8E0EB] dark:divide-[#343C4A] overflow-hidden">
          {[
            { d: 7, label: '7 dias' },
            { d: 30, label: '30 dias' },
            { d: 90, label: '90 dias' },
            { d: 0, label: 'Tudo' },
          ].map((p) => (
            <button
              key={p.d}
              type="button"
              onClick={() => setPeriodo(p.d)}
              className={`px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                periodo === p.d
                  ? 'bg-[#1D4ED8] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#2F3643]'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="p-12 flex items-center justify-center gap-2 text-xs text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin" /> Carregando dados do relatório...
        </div>
      ) : (
        <>
          {/* ── ABA COMERCIAL ── */}
          {tab === 'comercial' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-4 rounded-md bg-white dark:bg-[#272D37] border border-[#D8E0EB] dark:border-[#343C4A] border-t-2 border-t-[#1D4ED8]">
                  <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                    <span>Total de Leads</span>
                    <Users className="w-3.5 h-3.5 text-[#1D4ED8]" />
                  </div>
                  <p className="text-2xl font-bold text-[#1E232B] dark:text-white tabular-nums">
                    {commercialMetrics.totalLeads}
                  </p>
                </div>

                <div className="p-4 rounded-md bg-white dark:bg-[#272D37] border border-[#D8E0EB] dark:border-[#343C4A] border-t-2 border-t-emerald-600">
                  <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                    <span>Valor no Funil</span>
                    <DollarSign className="w-3.5 h-3.5 text-emerald-600" />
                  </div>
                  <p className="text-2xl font-bold text-[#1E232B] dark:text-white tabular-nums">
                    {formatMoney(commercialMetrics.valorPipeline)}
                  </p>
                </div>

                <div className="p-4 rounded-md bg-white dark:bg-[#272D37] border border-[#D8E0EB] dark:border-[#343C4A] border-t-2 border-t-indigo-500">
                  <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                    <span>Ticket Médio</span>
                    <TrendingUp className="w-3.5 h-3.5 text-indigo-500" />
                  </div>
                  <p className="text-2xl font-bold text-[#1E232B] dark:text-white tabular-nums">
                    {formatMoney(commercialMetrics.ticketMedio)}
                  </p>
                </div>

                <div className="p-4 rounded-md bg-white dark:bg-[#272D37] border border-[#D8E0EB] dark:border-[#343C4A] border-t-2 border-t-amber-500">
                  <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                    <span>Taxa de Conversão</span>
                    <Briefcase className="w-3.5 h-3.5 text-amber-500" />
                  </div>
                  <p className="text-2xl font-bold text-[#1E232B] dark:text-white tabular-nums">
                    {commercialMetrics.taxaConversao.toFixed(1)}%
                  </p>
                </div>
              </div>

              <div className="rounded-md bg-white dark:bg-[#272D37] border border-[#D8E0EB] dark:border-[#343C4A] overflow-hidden">
                <div className="px-4 py-2.5 bg-[#F8FAFC] dark:bg-[#222832] border-b border-[#D8E0EB] dark:border-[#343C4A]">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[#1E232B] dark:text-white">
                    Desempenho por Estágio do Funil
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F8FAFC] dark:bg-[#222832] border-b border-[#D8E0EB] dark:border-[#343C4A] text-[11px] text-slate-500 dark:text-slate-400 uppercase tracking-wider font-semibold">
                      <tr>
                        <th className="px-4 py-2.5">Estágio</th>
                        <th className="px-4 py-2.5">Leads</th>
                        <th className="px-4 py-2.5">Valor Total</th>
                        <th className="px-4 py-2.5">Ticket Médio</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-[#343C4A]">
                      {stageBreakdown.map((row) => (
                        <tr key={row.stage.id} className="hover:bg-slate-50 dark:hover:bg-[#2F3643]">
                          <td className="px-4 py-2.5 font-semibold text-[#1E232B] dark:text-white flex items-center gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-xs shrink-0"
                              style={{ backgroundColor: row.stage.cor }}
                            />
                            {row.stage.nome}
                          </td>
                          <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300 font-mono tabular-nums">
                            {row.quantidade}
                          </td>
                          <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300 font-semibold tabular-nums">
                            {formatMoney(row.valorTotal)}
                          </td>
                          <td className="px-4 py-2.5 text-slate-500 dark:text-slate-400 tabular-nums">
                            {formatMoney(row.ticketMedio)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ── ABA ATENDIMENTO ── */}
          {tab === 'atendimento' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-4 rounded-md bg-white dark:bg-[#272D37] border border-[#D8E0EB] dark:border-[#343C4A] border-t-2 border-t-[#1D4ED8]">
                  <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                    <span>Mensagens Totais</span>
                    <MessageSquare className="w-3.5 h-3.5 text-[#1D4ED8]" />
                  </div>
                  <p className="text-2xl font-bold text-[#1E232B] dark:text-white tabular-nums">
                    {serviceMetrics.totalMsgs}
                  </p>
                </div>

                <div className="p-4 rounded-md bg-white dark:bg-[#272D37] border border-[#D8E0EB] dark:border-[#343C4A] border-t-2 border-t-indigo-500">
                  <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                    <span>Respostas da IA</span>
                    <Bot className="w-3.5 h-3.5 text-indigo-500" />
                  </div>
                  <p className="text-2xl font-bold text-[#1E232B] dark:text-white tabular-nums">
                    {serviceMetrics.msgsIa}
                  </p>
                </div>

                <div className="p-4 rounded-md bg-white dark:bg-[#272D37] border border-[#D8E0EB] dark:border-[#343C4A] border-t-2 border-t-emerald-600">
                  <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                    <span>Automação IA</span>
                    <TrendingUp className="w-3.5 h-3.5 text-emerald-500" />
                  </div>
                  <p className="text-2xl font-bold text-[#1E232B] dark:text-white tabular-nums">
                    {serviceMetrics.automacaoPct.toFixed(1)}%
                  </p>
                </div>

                <div className="p-4 rounded-md bg-white dark:bg-[#272D37] border border-[#D8E0EB] dark:border-[#343C4A] border-t-2 border-t-purple-500">
                  <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                    <span>Agendamentos</span>
                    <CalendarCheck className="w-3.5 h-3.5 text-purple-500" />
                  </div>
                  <p className="text-2xl font-bold text-[#1E232B] dark:text-white tabular-nums">
                    {serviceMetrics.totalAgendamentos}
                  </p>
                </div>
              </div>

              <div className="rounded-md bg-white dark:bg-[#272D37] border border-[#D8E0EB] dark:border-[#343C4A] overflow-hidden">
                <div className="px-4 py-2.5 bg-[#F8FAFC] dark:bg-[#222832] border-b border-[#D8E0EB] dark:border-[#343C4A]">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[#1E232B] dark:text-white">
                    Detalhamento Operacional de Atendimento
                  </h2>
                </div>
                <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                  <div className="flex justify-between p-2.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-[#F8FAFC] dark:bg-[#1E232B]">
                    <span className="text-slate-600 dark:text-slate-300">Mensagens Recebidas</span>
                    <span className="font-bold text-[#1E232B] dark:text-white tabular-nums">{serviceMetrics.recebidas}</span>
                  </div>
                  <div className="flex justify-between p-2.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-[#F8FAFC] dark:bg-[#1E232B]">
                    <span className="text-slate-600 dark:text-slate-300">Mensagens Enviadas (Total)</span>
                    <span className="font-bold text-[#1E232B] dark:text-white tabular-nums">{serviceMetrics.enviadas}</span>
                  </div>
                  <div className="flex justify-between p-2.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-[#F8FAFC] dark:bg-[#1E232B]">
                    <span className="text-slate-600 dark:text-slate-300">Respostas Humanas</span>
                    <span className="font-bold text-[#1E232B] dark:text-white tabular-nums">{serviceMetrics.msgsHumano}</span>
                  </div>
                  <div className="flex justify-between p-2.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-[#F8FAFC] dark:bg-[#1E232B]">
                    <span className="text-slate-600 dark:text-slate-300">Contatos com IA Pausada</span>
                    <span className="font-bold text-[#1E232B] dark:text-white tabular-nums">{serviceMetrics.iaPausadaCount}</span>
                  </div>
                  <div className="flex justify-between p-2.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-[#F8FAFC] dark:bg-[#1E232B]">
                    <span className="text-slate-600 dark:text-slate-300">Agendamentos Confirmados</span>
                    <span className="font-bold text-[#1E232B] dark:text-white tabular-nums">{serviceMetrics.agendamentosConfirmados}</span>
                  </div>
                  <div className="flex justify-between p-2.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-[#F8FAFC] dark:bg-[#1E232B]">
                    <span className="text-slate-600 dark:text-slate-300">Agendamentos Concluídos</span>
                    <span className="font-bold text-[#1E232B] dark:text-white tabular-nums">{serviceMetrics.agendamentosConcluidos}</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ── ABA FINANCEIRO ── */}
          {tab === 'financeiro' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-4 rounded-md bg-white dark:bg-[#272D37] border border-[#D8E0EB] dark:border-[#343C4A] border-t-2 border-t-emerald-600">
                  <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                    <span>Receita Ganha</span>
                    <DollarSign className="w-3.5 h-3.5 text-emerald-600" />
                  </div>
                  <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {formatMoney(financialMetrics.valorGanho)}
                  </p>
                </div>

                <div className="p-4 rounded-md bg-white dark:bg-[#272D37] border border-[#D8E0EB] dark:border-[#343C4A] border-t-2 border-t-[#1D4ED8]">
                  <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                    <span>Em Negociação</span>
                    <TrendingUp className="w-3.5 h-3.5 text-[#1D4ED8]" />
                  </div>
                  <p className="text-2xl font-bold text-[#1E232B] dark:text-white tabular-nums">
                    {formatMoney(financialMetrics.valorEmAberto)}
                  </p>
                </div>

                <div className="p-4 rounded-md bg-white dark:bg-[#272D37] border border-[#D8E0EB] dark:border-[#343C4A] border-t-2 border-t-rose-500">
                  <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                    <span>Valor Perdido</span>
                    <DollarSign className="w-3.5 h-3.5 text-rose-500" />
                  </div>
                  <p className="text-2xl font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                    {formatMoney(financialMetrics.valorPerdido)}
                  </p>
                </div>

                <div className="p-4 rounded-md bg-white dark:bg-[#272D37] border border-[#D8E0EB] dark:border-[#343C4A] border-t-2 border-t-indigo-500">
                  <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                    <span>Catálogo Ativo ({financialMetrics.activeProductsCount})</span>
                    <Package className="w-3.5 h-3.5 text-indigo-500" />
                  </div>
                  <p className="text-2xl font-bold text-[#1E232B] dark:text-white tabular-nums">
                    {formatMoney(financialMetrics.avgProductPrice)}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">Preço médio dos produtos</p>
                </div>
              </div>

              <div className="rounded-md bg-white dark:bg-[#272D37] border border-[#D8E0EB] dark:border-[#343C4A] overflow-hidden">
                <div className="px-4 py-2.5 bg-[#F8FAFC] dark:bg-[#222832] border-b border-[#D8E0EB] dark:border-[#343C4A]">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[#1E232B] dark:text-white">
                    Distribuição Financeira por Estágio
                  </h2>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-[#343C4A]">
                  {stageBreakdown.map((item) => {
                    const pct =
                      commercialMetrics.valorPipeline > 0
                        ? (item.valorTotal / commercialMetrics.valorPipeline) * 100
                        : 0
                    return (
                      <div key={item.stage.id} className="px-4 py-3 space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[#1E232B] dark:text-slate-200 flex items-center gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-xs"
                              style={{ backgroundColor: item.stage.cor }}
                            />
                            {item.stage.nome} ({item.quantidade} leads)
                          </span>
                          <span className="font-bold text-[#1E232B] dark:text-white tabular-nums">
                            {formatMoney(item.valorTotal)} ({pct.toFixed(1)}%)
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-xs bg-slate-100 dark:bg-[#1E232B] overflow-hidden">
                          <div
                            className="h-full"
                            style={{ width: `${pct}%`, backgroundColor: item.stage.cor }}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
