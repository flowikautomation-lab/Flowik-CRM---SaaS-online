import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { QuickFunnelsSection } from '@/components/funnel/QuickFunnelsSection'
import { useTenant } from '@/contexts/TenantContext'
import type { Tables } from '@/types/database'
import { formatBrl } from '@/lib/dashboard-helpers'
import { toast } from 'sonner'
import {
  EmptyStateCard,
  ErrorStateCard,
  FintechButton,
  FintechCard,
  PageHeader,
  SkeletonBlock,
  StatusBadge,
} from '@/components/ui/fintech'
import {
  ArrowDown,
  ArrowUp,
  Eye,
  Plus,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react'

type StageRow = Tables<'pipeline_stages'>
type ContactLite = Pick<Tables<'contacts'>, 'id' | 'stage_id' | 'valor_estimado'>

const PRESETS: Record<
  'consultivo' | 'rapido' | 'agendamento',
  Array<{
    nome: string
    cor: string
    tipo: 'aberto' | 'ganho' | 'perdido'
    objetivo: string
    regras_ia: string
    criterio_avanco: string
    temperatura_padrao: 'quente' | 'morno' | 'frio'
    dias_esfriar: number
  }>
> = {
  consultivo: [
    {
      nome: 'Novo lead',
      cor: '#60A5FA',
      tipo: 'aberto',
      objetivo: 'Acolher o contato e descobrir a necessidade principal.',
      regras_ia: 'Cumprimente pelo nome, seja cordial e faça apenas uma pergunta aberta por vez.',
      criterio_avanco: 'Lead informou qual produto, serviço ou dor procura.',
      temperatura_padrao: 'morno',
      dias_esfriar: 3,
    },
    {
      nome: 'Qualificação',
      cor: '#F59E0B',
      tipo: 'aberto',
      objetivo: 'Confirmar perfil, urgência e faixa de orçamento.',
      regras_ia: 'Use o FAQ e as objeções cadastradas para responder dúvidas com clareza.',
      criterio_avanco: 'Lead demonstrou intenção de compra ou pediu valores/proposta.',
      temperatura_padrao: 'morno',
      dias_esfriar: 5,
    },
    {
      nome: 'Proposta enviada',
      cor: '#A855F7',
      tipo: 'aberto',
      objetivo: 'Tirar dúvidas da proposta e conduzir para fechamento.',
      regras_ia: 'Confirme recebimento, destaque diferenciais da empresa e pergunte se há algum ponto pendente.',
      criterio_avanco: 'Lead confirmou fechamento ou pagamento.',
      temperatura_padrao: 'quente',
      dias_esfriar: 7,
    },
    {
      nome: 'Ganho / Cliente',
      cor: '#40C4AA',
      tipo: 'ganho',
      objetivo: 'Confirmar compra e iniciar atendimento pós-venda.',
      regras_ia: 'Parabenize, confirme próximos passos e mantenha temperatura quente.',
      criterio_avanco: 'Etapa final.',
      temperatura_padrao: 'quente',
      dias_esfriar: 365,
    },
    {
      nome: 'Perdido',
      cor: '#DF1C41',
      tipo: 'perdido',
      objetivo: 'Registrar motivo e manter porta aberta para o futuro.',
      regras_ia: 'Agradeça com respeito e não insista.',
      criterio_avanco: 'Etapa final.',
      temperatura_padrao: 'frio',
      dias_esfriar: 30,
    },
  ],
  rapido: [
    {
      nome: 'Chegou no WhatsApp',
      cor: '#60A5FA',
      tipo: 'aberto',
      objetivo: 'Responder imediatamente e apresentar opções.',
      regras_ia: 'Seja direto, envie preços oficiais do catálogo quando perguntado.',
      criterio_avanco: 'Cliente escolheu produto ou pediu orçamento.',
      temperatura_padrao: 'morno',
      dias_esfriar: 2,
    },
    {
      nome: 'Orçamento / Negociação',
      cor: '#F59E0B',
      tipo: 'aberto',
      objetivo: 'Fechar o pedido e enviar formas de pagamento.',
      regras_ia: 'Informe formas de pagamento da aba Empresa e quebre objeções de preço.',
      criterio_avanco: 'Cliente enviou comprovante ou confirmou compra.',
      temperatura_padrao: 'quente',
      dias_esfriar: 3,
    },
    {
      nome: 'Venda concluída',
      cor: '#40C4AA',
      tipo: 'ganho',
      objetivo: 'Confirmar pedido e entrega.',
      regras_ia: 'Agradeça a compra e passe prazo oficial de entrega.',
      criterio_avanco: 'Etapa final.',
      temperatura_padrao: 'quente',
      dias_esfriar: 365,
    },
  ],
  agendamento: [
    {
      nome: 'Primeiro contato',
      cor: '#60A5FA',
      tipo: 'aberto',
      objetivo: 'Entender qual serviço o lead precisa agendar.',
      regras_ia: 'Faça triagem rápida e sugira os horários disponíveis na aba Horários.',
      criterio_avanco: 'Lead informou serviço e preferência de dia/horário.',
      temperatura_padrao: 'morno',
      dias_esfriar: 3,
    },
    {
      nome: 'Agendado',
      cor: '#A855F7',
      tipo: 'aberto',
      objetivo: 'Confirmar presença e enviar orientações.',
      regras_ia: 'Registre o evento na Agenda (e Google Calendar se conectado) com título e horário.',
      criterio_avanco: 'Atendimento realizado e fechado.',
      temperatura_padrao: 'quente',
      dias_esfriar: 7,
    },
    {
      nome: 'Compareceu / Fechou',
      cor: '#40C4AA',
      tipo: 'ganho',
      objetivo: 'Confirmar conclusão do atendimento.',
      regras_ia: 'Agradeça e ofereça acompanhamento.',
      criterio_avanco: 'Etapa final.',
      temperatura_padrao: 'quente',
      dias_esfriar: 365,
    },
  ],
}

function FunilSkeleton() {
  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-5" aria-busy="true" aria-label="Carregando funil">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <SkeletonBlock className="h-[31px] w-32" />
          <SkeletonBlock className="h-[20px] w-96" />
        </div>
        <SkeletonBlock className="h-10 w-36 rounded-lg" />
      </div>
      <SkeletonBlock className="h-48 rounded-2xl" />
      <div className="space-y-3">
        {[1, 2, 3].map((i) => (
          <SkeletonBlock key={i} className="h-44 rounded-2xl" />
        ))}
      </div>
    </div>
  )
}

export function FunilPage() {
  const { currentTenant, canManageWorkspace } = useTenant()
  const [stages, setStages] = useState<StageRow[]>([])
  const [contacts, setContacts] = useState<ContactLite[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [savingId, setSavingId] = useState<string | null>(null)
  const [applyingPreset, setApplyingPreset] = useState(false)

  const loadData = useCallback(async () => {
    if (!currentTenant) return
    setLoading(true)
    setError(null)
    try {
      const [sRes, cRes] = await Promise.all([
        supabase
          .from('pipeline_stages')
          .select('*')
          .eq('tenant_id', currentTenant.id)
          .order('ordem', { ascending: true }),
        supabase
          .from('contacts')
          .select('id, stage_id, valor_estimado')
          .eq('tenant_id', currentTenant.id),
      ])
      if (sRes.error) throw sRes.error
      if (cRes.error) throw cRes.error
      setStages(sRes.data || [])
      setContacts(cRes.data || [])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar funil.')
    } finally {
      setLoading(false)
    }
  }, [currentTenant])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const updateLocal = (id: string, patch: Partial<StageRow>) => {
    setStages((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)))
  }

  const handleSaveStage = async (stage: StageRow) => {
    if (!currentTenant || !canManageWorkspace) return
    setSavingId(stage.id)
    try {
      const { error: uErr } = await supabase
        .from('pipeline_stages')
        .update({
          nome: stage.nome.trim() || 'Etapa',
          cor: stage.cor,
          tipo: stage.tipo,
          ordem: stage.ordem,
          objetivo: stage.objetivo?.trim() || null,
          regras_ia: stage.regras_ia?.trim() || null,
          criterio_avanco: stage.criterio_avanco?.trim() || null,
          temperatura_padrao: stage.temperatura_padrao || 'morno',
          dias_esfriar: Math.max(1, Number(stage.dias_esfriar) || 7),
        })
        .eq('id', stage.id)
        .eq('tenant_id', currentTenant.id)
      if (uErr) throw uErr
      toast.success(`Etapa "${stage.nome}" salva.`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar etapa.')
    } finally {
      setSavingId(null)
    }
  }

  const handleAddStage = async () => {
    if (!currentTenant || !canManageWorkspace) return
    const nextOrder = stages.length
    const { data, error: insErr } = await supabase
      .from('pipeline_stages')
      .insert({
        tenant_id: currentTenant.id,
        nome: `Etapa ${nextOrder + 1}`,
        cor: '#60A5FA',
        tipo: 'aberto',
        ordem: nextOrder,
        is_inicial: nextOrder === 0,
        objetivo: '',
        regras_ia: '',
        criterio_avanco: '',
        temperatura_padrao: 'morno',
        dias_esfriar: 7,
      })
      .select()
      .single()
    if (insErr || !data) {
      toast.error('Erro ao criar etapa.')
      return
    }
    setStages((prev) => [...prev, data])
    toast.success('Nova etapa adicionada ao funil.')
  }

  const handleDeleteStage = async (stage: StageRow) => {
    if (!currentTenant || !canManageWorkspace) return
    if (stages.length <= 1) {
      toast.error('O funil precisa de pelo menos 1 etapa.')
      return
    }
    const { error: dErr } = await supabase
      .from('pipeline_stages')
      .delete()
      .eq('id', stage.id)
      .eq('tenant_id', currentTenant.id)
    if (dErr) {
      toast.error('Erro ao remover etapa.')
      return
    }
    setStages((prev) => prev.filter((s) => s.id !== stage.id))
    toast.success('Etapa removida.')
  }

  const handleMove = async (index: number, delta: -1 | 1) => {
    if (!currentTenant || !canManageWorkspace) return
    const target = index + delta
    if (target < 0 || target >= stages.length) return
    const copy = [...stages]
    const [moved] = copy.splice(index, 1)
    copy.splice(target, 0, moved)
    const reordered = copy.map((s, idx) => ({ ...s, ordem: idx }))
    setStages(reordered)
    await Promise.all(
      reordered.map((s) =>
        supabase
          .from('pipeline_stages')
          .update({ ordem: s.ordem })
          .eq('id', s.id)
          .eq('tenant_id', currentTenant.id)
      )
    )
    toast.success('Ordem do funil atualizada.')
  }

  const handleApplyPreset = async (presetKey: keyof typeof PRESETS) => {
    if (!currentTenant || !canManageWorkspace) return
    setApplyingPreset(true)
    try {
      const tpl = PRESETS[presetKey]
      await supabase.from('pipeline_stages').delete().eq('tenant_id', currentTenant.id)
      const { error: insErr } = await supabase.from('pipeline_stages').insert(
        tpl.map((st, idx) => ({
          tenant_id: currentTenant.id,
          nome: st.nome,
          cor: st.cor,
          tipo: st.tipo,
          ordem: idx,
          is_inicial: idx === 0,
          objetivo: st.objetivo,
          regras_ia: st.regras_ia,
          criterio_avanco: st.criterio_avanco,
          temperatura_padrao: st.temperatura_padrao,
          dias_esfriar: st.dias_esfriar,
        }))
      )
      if (insErr) throw insErr
      toast.success('Modelo de funil aplicado com sucesso.')
      await loadData()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao aplicar modelo.')
    } finally {
      setApplyingPreset(false)
    }
  }

  if (loading) return <FunilSkeleton />

  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-6">
      <PageHeader
        title="Funil"
        subtitle="Configure as etapas e regras de vendas que o agente de IA deve seguir automaticamente"
        actions={
          canManageWorkspace ? (
            <FintechButton variant="contrast" onClick={() => void handleAddStage()}>
              <Plus className="w-4 h-4" />
              <span>Nova etapa</span>
            </FintechButton>
          ) : undefined
        }
      />

      {!canManageWorkspace && (
        <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] px-4 py-3 flex items-center gap-2.5 text-[13px] text-[var(--crm-text-muted)]">
          <Eye className="w-4 h-4 shrink-0" />
          <span>Modo visualização: somente Owner e Admin podem editar regras do funil.</span>
        </div>
      )}

      {error ? (
        <ErrorStateCard description={error} onRetry={() => void loadData()} />
      ) : (
        <>
          {/* Visualização progressiva do funil */}
          <FintechCard className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[15px] font-semibold text-[var(--crm-text)]">
                  Visão visual do funil
                </h2>
                <p className="text-[13px] text-[var(--crm-text-muted)]">
                  Acompanhe a distribuição dos leads e o valor por etapa.
                </p>
              </div>
              {canManageWorkspace && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[12px] text-[var(--crm-text-subtle)] inline-flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" />
                    Modelos:
                  </span>
                  <FintechButton
                    variant="secondary"
                    size="sm"
                    disabled={applyingPreset}
                    onClick={() => void handleApplyPreset('consultivo')}
                  >
                    Consultivo B2B
                  </FintechButton>
                  <FintechButton
                    variant="secondary"
                    size="sm"
                    disabled={applyingPreset}
                    onClick={() => void handleApplyPreset('rapido')}
                  >
                    Venda rápida
                  </FintechButton>
                  <FintechButton
                    variant="secondary"
                    size="sm"
                    disabled={applyingPreset}
                    onClick={() => void handleApplyPreset('agendamento')}
                  >
                    Agendamento
                  </FintechButton>
                </div>
              )}
            </div>

            {stages.length === 0 ? (
              <EmptyStateCard
                icon={Plus}
                title="Nenhuma etapa configurada"
                description="Adicione etapas manualmente ou escolha um dos modelos prontos acima."
              />
            ) : (
              <div className="space-y-2.5">
                {stages.map((stage, idx) => {
                  const stageContacts = contacts.filter((c) => c.stage_id === stage.id)
                  const totalValue = stageContacts.reduce(
                    (sum, c) => sum + Number(c.valor_estimado || 0),
                    0
                  )
                  const widthPct = Math.max(
                    38,
                    Math.round(100 - idx * (56 / Math.max(1, stages.length - 1)))
                  )
                  return (
                    <div key={stage.id} className="flex items-center gap-3">
                      <div className="flex-1 flex justify-center">
                        <div
                          className="h-11 rounded-xl px-4 flex items-center justify-between gap-3 border border-[var(--crm-border)] transition-all"
                          style={{
                            width: `${widthPct}%`,
                            backgroundColor: `${stage.cor}22`,
                            borderColor: `${stage.cor}66`,
                          }}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: stage.cor }}
                            />
                            <span className="text-[13px] font-semibold text-[var(--crm-text)] truncate">
                              {idx + 1}. {stage.nome}
                            </span>
                          </div>
                          <span className="text-[12px] font-medium text-[var(--crm-text)] shrink-0 tabular-nums">
                            {stageContacts.length} lead{stageContacts.length === 1 ? '' : 's'}
                            {totalValue > 0 ? ` · ${formatBrl(totalValue)}` : ''}
                          </span>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </FintechCard>

          {/* Especificações por etapa para o Agente de IA */}
          <div className="space-y-4">
            {stages.map((stage, idx) => (
              <FintechCard key={stage.id} className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <input
                      type="color"
                      aria-label={`Cor da etapa ${stage.nome}`}
                      value={stage.cor}
                      disabled={!canManageWorkspace}
                      onChange={(e) => updateLocal(stage.id, { cor: e.target.value })}
                      className="w-8 h-8 rounded-lg border border-[var(--crm-border)] bg-transparent cursor-pointer"
                    />
                    <input
                      type="text"
                      value={stage.nome}
                      disabled={!canManageWorkspace}
                      onChange={(e) => updateLocal(stage.id, { nome: e.target.value })}
                      className="h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] font-semibold text-[var(--crm-text)]"
                    />
                    <StatusBadge
                      tone={
                        stage.tipo === 'ganho'
                          ? 'success'
                          : stage.tipo === 'perdido'
                            ? 'danger'
                            : 'neutral'
                      }
                    >
                      Etapa {idx + 1}
                    </StatusBadge>
                  </div>

                  {canManageWorkspace && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleMove(idx, -1)}
                        disabled={idx === 0}
                        aria-label="Mover etapa para cima"
                        className="w-8 h-8 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] disabled:opacity-40 inline-flex items-center justify-center cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleMove(idx, 1)}
                        disabled={idx === stages.length - 1}
                        aria-label="Mover etapa para baixo"
                        className="w-8 h-8 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] disabled:opacity-40 inline-flex items-center justify-center cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <FintechButton
                        variant="contrast"
                        size="sm"
                        loading={savingId === stage.id}
                        onClick={() => void handleSaveStage(stage)}
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>Salvar</span>
                      </FintechButton>
                      <button
                        type="button"
                        onClick={() => void handleDeleteStage(stage)}
                        aria-label={`Remover etapa ${stage.nome}`}
                        className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--crm-danger-text)] hover:bg-[var(--crm-danger-soft)] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                      Tipo da etapa
                    </label>
                    <select
                      value={stage.tipo}
                      disabled={!canManageWorkspace}
                      onChange={(e) => updateLocal(stage.id, { tipo: e.target.value })}
                      className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
                    >
                      <option value="aberto">Aberta (em andamento)</option>
                      <option value="ganho">Ganho (venda concluída)</option>
                      <option value="perdido">Perdido</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                      Temperatura padrão
                    </label>
                    <select
                      value={stage.temperatura_padrao || 'morno'}
                      disabled={!canManageWorkspace}
                      onChange={(e) => updateLocal(stage.id, { temperatura_padrao: e.target.value })}
                      className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
                    >
                      <option value="quente">Quente</option>
                      <option value="morno">Morno</option>
                      <option value="frio">Frio</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                      Esfriar após (dias sem resposta)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={365}
                      disabled={!canManageWorkspace}
                      value={stage.dias_esfriar ?? 7}
                      onChange={(e) =>
                        updateLocal(stage.id, {
                          dias_esfriar: Math.max(1, parseInt(e.target.value, 10) || 7),
                        })
                      }
                      className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)] tabular-nums"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                      Objetivo da etapa
                    </label>
                    <input
                      type="text"
                      disabled={!canManageWorkspace}
                      value={stage.objetivo || ''}
                      onChange={(e) => updateLocal(stage.id, { objetivo: e.target.value })}
                      placeholder="Ex.: Descobrir a dor principal e volume de compra"
                      className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                      Critério para a IA avançar de etapa
                    </label>
                    <input
                      type="text"
                      disabled={!canManageWorkspace}
                      value={stage.criterio_avanco || ''}
                      onChange={(e) => updateLocal(stage.id, { criterio_avanco: e.target.value })}
                      placeholder="Ex.: Lead informou orçamento ou pediu proposta"
                      className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                    Especificações e regras que o Agente de IA deve obedecer nesta etapa
                  </label>
                  <textarea
                    rows={2}
                    disabled={!canManageWorkspace}
                    value={stage.regras_ia || ''}
                    onChange={(e) => updateLocal(stage.id, { regras_ia: e.target.value })}
                    placeholder="Ex.: Faça uma pergunta por vez, não passe desconto sem falar com humano..."
                    className="w-full p-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)] resize-none"
                  />
                </div>
              </FintechCard>
            ))}
          </div>
        </>
      )}

      <QuickFunnelsSection tenantId={currentTenant?.id} />
    </div>
  )
}

export default FunilPage
