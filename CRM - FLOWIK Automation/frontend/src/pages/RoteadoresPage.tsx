import { useState, useEffect, useCallback } from 'react'
import { supabase } from '@/lib/supabase'
import { useTenant } from '@/contexts/TenantContext'
import type { Tables, TablesInsert } from '@/types/database'
import {
  Bot,
  Plus,
  Trash2,
  Save,
  Clock,
  BookOpen,
  Wrench,
  UserCheck,
  Zap,
  GitMerge,
  User,
  MessageSquare,
  ToggleLeft,
  ToggleRight,
  Info,
  SlidersHorizontal,
  X,
  Loader2,
} from 'lucide-react'
import { toast } from 'sonner'

// ─── Types ───────────────────────────────────────────────────────────────────

type AgentRow = Tables<'ai_agents'>
type KnowledgeRow = Tables<'agent_knowledge'>
type SkillRow = Tables<'agent_skills'>
type RuleRow = Tables<'routing_rules'>

type AgentType = 'suporte' | 'atendimento'

interface Horario {
  dia: string
  ativo: boolean
  inicio: string
  fim: string
}

/** Agente enriquecido com arrays relacionados (apenas em memória) */
interface Agent extends AgentRow {
  conhecimentos: KnowledgeRow[]
  skills: SkillRow[]
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

const DIAS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']

function defaultHorarios(): Horario[] {
  return DIAS.map((dia, i) => ({
    dia,
    ativo: i < 5,
    inicio: '08:00',
    fim: '18:00',
  }))
}

function buildDefaultAgent(
  tipo: AgentType,
  tenantId: string
): TablesInsert<'ai_agents'> {
  return {
    tenant_id: tenantId,
    tipo,
    nome: tipo === 'suporte' ? 'Suporte Técnico' : 'Atendimento ao Cliente',
    ativo: true,
    personalidade:
      tipo === 'suporte'
        ? 'Profissional, direto e técnico. Foco em resolver problemas rapidamente.'
        : 'Amigável, empático e prestativo. Prioriza a satisfação do cliente.',
    prompt:
      tipo === 'suporte'
        ? 'Você é um especialista em suporte técnico. Sempre peça logs e detalhes do ambiente antes de sugerir soluções.'
        : 'Você é um atendente virtual. Sempre cumprimente o cliente pelo nome e confirme o pedido antes de agir.',
    horarios: defaultHorarios() as unknown as import('@/types/database').Json,
    transferir_apos_minutos: 10,
  }
}

// ─── Agent Card ───────────────────────────────────────────────────────────────

function AgentCard({
  agent,
  onToggleActive,
  onConfigure,
  onDelete,
  canDelete,
}: {
  agent: Agent
  onToggleActive: () => void
  onConfigure: () => void
  onDelete: () => void
  canDelete: boolean
}) {
  const isSuporte = agent.tipo === 'suporte'
  const horarios = (agent.horarios as unknown as Horario[]) || []
  const activeDays = horarios.filter((h) => h.ativo)
  const scheduleSummary =
    activeDays.length > 0
      ? `${activeDays[0].dia}–${activeDays[activeDays.length - 1].dia} · ${activeDays[0].inicio}–${activeDays[0].fim}`
      : 'Sem horário ativo'

  return (
    <div
      className={`rounded-md border border-[#D8E0EB] dark:border-[#343C4A] border-t-2 ${
        isSuporte ? 'border-t-[#1D4ED8]' : 'border-t-emerald-600'
      } bg-white dark:bg-[#272D37] transition-colors flex flex-col overflow-hidden`}
    >
      <div className="p-4 flex-1 flex flex-col justify-between space-y-3.5">
        <div className="space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-9 h-9 rounded-md flex items-center justify-center shrink-0 border ${isSuporte
                  ? 'bg-blue-50 border-blue-200 text-[#1D4ED8] dark:bg-blue-950/60 dark:border-blue-800 dark:text-blue-400'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-600 dark:bg-emerald-950/60 dark:border-emerald-800 dark:text-emerald-400'
                  }`}
              >
                {isSuporte ? <Wrench className="w-4 h-4" /> : <MessageSquare className="w-4 h-4" />}
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-[#1E232B] dark:text-white truncate">
                  {agent.nome}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isSuporte ? 'Agente de Suporte Técnico' : 'Agente de Atendimento ao Cliente'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onToggleActive}
              className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer transition-colors shrink-0 border ${agent.ativo
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-950/60 dark:border-emerald-800 dark:text-emerald-300'
                : 'bg-slate-100 border-slate-200 text-slate-500 dark:bg-slate-800 dark:border-[#343C4A] dark:text-slate-400'
                }`}
            >
              {agent.ativo ? <ToggleRight className="w-3.5 h-3.5" /> : <ToggleLeft className="w-3.5 h-3.5" />}
              {agent.ativo ? 'Ativo' : 'Inativo'}
            </button>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
            {agent.personalidade || 'Sem personalidade definida.'}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1">
          <div className="p-2 rounded-md bg-[#F8FAFC] dark:bg-[#1E232B] border border-[#D8E0EB] dark:border-[#343C4A]">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <Clock className="w-3 h-3 text-orange-500" />
              Horário
            </div>
            <p className="text-xs font-semibold text-[#1E232B] dark:text-slate-200 mt-0.5 truncate">
              {scheduleSummary}
            </p>
          </div>

          <div className="p-2 rounded-md bg-[#F8FAFC] dark:bg-[#1E232B] border border-[#D8E0EB] dark:border-[#343C4A]">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <UserCheck className="w-3 h-3 text-emerald-500" />
              Escalar Humano
            </div>
            <p className="text-xs font-semibold text-[#1E232B] dark:text-slate-200 mt-0.5 tabular-nums">
              Após {agent.transferir_apos_minutos} min
            </p>
          </div>

          <div className="p-2 rounded-md bg-[#F8FAFC] dark:bg-[#1E232B] border border-[#D8E0EB] dark:border-[#343C4A]">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <BookOpen className="w-3 h-3 text-purple-500" />
              Base RAG
            </div>
            <p className="text-xs font-semibold text-[#1E232B] dark:text-slate-200 mt-0.5 tabular-nums">
              {agent.conhecimentos.length}{' '}
              {agent.conhecimentos.length === 1 ? 'documento' : 'documentos'}
            </p>
          </div>

          <div className="p-2 rounded-md bg-[#F8FAFC] dark:bg-[#1E232B] border border-[#D8E0EB] dark:border-[#343C4A]">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <Zap className="w-3 h-3 text-amber-500" />
              Skills
            </div>
            <p className="text-xs font-semibold text-[#1E232B] dark:text-slate-200 mt-0.5 tabular-nums">
              {agent.skills.length} {agent.skills.length === 1 ? 'skill' : 'skills'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 pt-2 border-t border-[#D8E0EB] dark:border-[#343C4A]">
          <button
            type="button"
            onClick={onConfigure}
            className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-md text-xs font-semibold text-white cursor-pointer transition-colors ${isSuporte ? 'bg-[#1D4ED8] hover:bg-[#1E40AF]' : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Configurar Agente
          </button>

          {canDelete && (
            <button
              type="button"
              onClick={onDelete}
              className="p-1.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer transition-colors"
              title="Remover agente"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

// ─── Agent Config Modal ───────────────────────────────────────────────────────

function AgentConfigModal({
  agent,
  onChange,
  onClose,
  onSave,
  saving,
}: {
  agent: Agent
  onChange: (a: Agent) => void
  onClose: () => void
  onSave: () => void
  saving: boolean
}) {
  const [tab, setTab] = useState<'identidade' | 'horarios' | 'rag' | 'skills'>('identidade')
  const [newKnow, setNewKnow] = useState({ titulo: '', conteudo: '' })
  const [newSkill, setNewSkill] = useState({ nome: '', descricao: '' })

  const update = (patch: Partial<Agent>) => onChange({ ...agent, ...patch })

  const horarios = (agent.horarios as unknown as Horario[]) || []

  const addKnow = () => {
    if (!newKnow.titulo.trim()) return
    const entry: KnowledgeRow = {
      id: crypto.randomUUID(),
      agent_id: agent.id,
      tenant_id: agent.tenant_id,
      titulo: newKnow.titulo.trim(),
      conteudo: newKnow.conteudo.trim() || null,
      criado_em: new Date().toISOString(),
    }
    update({ conhecimentos: [...agent.conhecimentos, entry] })
    setNewKnow({ titulo: '', conteudo: '' })
  }

  const removeKnow = (id: string) =>
    update({ conhecimentos: agent.conhecimentos.filter((k) => k.id !== id) })

  const addSkill = () => {
    if (!newSkill.nome.trim()) return
    const entry: SkillRow = {
      id: crypto.randomUUID(),
      agent_id: agent.id,
      tenant_id: agent.tenant_id,
      nome: newSkill.nome.trim(),
      descricao: newSkill.descricao.trim() || null,
      webhook_url: null,
      criado_em: new Date().toISOString(),
    }
    update({ skills: [...agent.skills, entry] })
    setNewSkill({ nome: '', descricao: '' })
  }

  const removeSkill = (id: string) =>
    update({ skills: agent.skills.filter((s) => s.id !== id) })

  const toggleHorario = (idx: number) => {
    const h = [...horarios]
    h[idx] = { ...h[idx], ativo: !h[idx].ativo }
    update({ horarios: h as unknown as import('@/types/database').Json })
  }

  const setHorarioTime = (idx: number, field: 'inicio' | 'fim', val: string) => {
    const h = [...horarios]
    h[idx] = { ...h[idx], [field]: val }
    update({ horarios: h as unknown as import('@/types/database').Json })
  }

  const isSuporte = agent.tipo === 'suporte'

  const tabs = [
    { id: 'identidade' as const, label: 'Identidade & Prompt', icon: User },
    { id: 'horarios' as const, label: 'Horários', icon: Clock },
    { id: 'rag' as const, label: `Conhecimento (${agent.conhecimentos.length})`, icon: BookOpen },
    { id: 'skills' as const, label: `Skills (${agent.skills.length})`, icon: Zap },
  ]

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-[#272D37] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Header */}
        <div
          className={`flex items-center justify-between px-6 py-4 text-white shrink-0 ${isSuporte
            ? 'bg-gradient-to-r from-[#1D4ED8] to-blue-600'
            : 'bg-gradient-to-r from-emerald-700 to-emerald-600'
            }`}
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center">
              {isSuporte ? <Wrench className="w-5 h-5" /> : <MessageSquare className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="text-sm font-bold">{agent.nome}</h3>
              <p className="text-[11px] text-white/80">
                {isSuporte ? 'Agente de Suporte Técnico' : 'Agente de Atendimento ao Cliente'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#1E232B] px-4 overflow-x-auto shrink-0">
          {tabs.map((t) => {
            const Icon = t.icon
            const active = tab === t.id
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`flex items-center gap-1.5 px-3.5 py-3 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${active
                  ? 'border-[#1D4ED8] text-[#1D4ED8] dark:text-blue-400'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            )
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {tab === 'identidade' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Nome do Agente
                  </label>
                  <input
                    type="text"
                    value={agent.nome}
                    onChange={(e) => update({ nome: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#1E232B] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Transferir para humano após (min)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={agent.transferir_apos_minutos}
                    onChange={(e) =>
                      update({ transferir_apos_minutos: parseInt(e.target.value, 10) || 10 })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#1E232B] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Personalidade (resumo curto)
                </label>
                <input
                  type="text"
                  value={agent.personalidade || ''}
                  onChange={(e) => update({ personalidade: e.target.value })}
                  placeholder="Ex: Amigável, empático, objetivo..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#1E232B] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Prompt / Instruções do Agente
                  </label>
                  <span className="text-[11px] text-slate-400">{(agent.prompt || '').length} chars</span>
                </div>
                <textarea
                  rows={5}
                  value={agent.prompt || ''}
                  onChange={(e) => update({ prompt: e.target.value })}
                  placeholder="Descreva regras, tom de voz, o que deve e não deve fazer..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#1E232B] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40 resize-none"
                />
              </div>
            </>
          )}

          {tab === 'horarios' && (
            <div className="space-y-2.5">
              {horarios.map((h, idx) => (
                <div
                  key={h.dia}
                  className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-[#1E232B] border border-slate-100 dark:border-slate-800"
                >
                  <button
                    type="button"
                    onClick={() => toggleHorario(idx)}
                    className={`w-12 text-xs font-bold rounded-lg py-1.5 cursor-pointer transition-colors ${h.ativo
                      ? 'bg-[#1D4ED8] text-white'
                      : 'bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400'
                      }`}
                  >
                    {h.dia}
                  </button>
                  {h.ativo ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="time"
                        value={h.inicio}
                        onChange={(e) => setHorarioTime(idx, 'inicio', e.target.value)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#272D37] text-xs text-slate-800 dark:text-slate-200"
                      />
                      <span className="text-slate-400 text-xs">até</span>
                      <input
                        type="time"
                        value={h.fim}
                        onChange={(e) => setHorarioTime(idx, 'fim', e.target.value)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#272D37] text-xs text-slate-800 dark:text-slate-200"
                      />
                    </div>
                  ) : (
                    <span className="text-xs text-slate-400 italic">Sem atendimento neste dia</span>
                  )}
                </div>
              ))}
            </div>
          )}

          {tab === 'rag' && (
            <div className="space-y-4">
              <div className="space-y-2">
                {agent.conhecimentos.length === 0 && (
                  <p className="text-xs text-slate-400 italic">
                    Nenhuma entrada de conhecimento adicionada. Adicione FAQ, políticas, procedimentos...
                  </p>
                )}
                {agent.conhecimentos.map((k) => (
                  <div
                    key={k.id}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#1E232B] flex gap-3"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {k.titulo}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                        {k.conteudo}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeKnow(k.id)}
                      className="p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded cursor-pointer self-start"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#1E232B] border border-slate-200 dark:border-slate-700 space-y-2.5">
                <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Adicionar novo conhecimento
                </p>
                <input
                  type="text"
                  placeholder="Título (ex: Política de devolução)"
                  value={newKnow.titulo}
                  onChange={(e) => setNewKnow((n) => ({ ...n, titulo: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#272D37] text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500/40"
                />
                <textarea
                  rows={3}
                  placeholder="Conteúdo do conhecimento..."
                  value={newKnow.conteudo}
                  onChange={(e) => setNewKnow((n) => ({ ...n, conteudo: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#272D37] text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500/40 resize-none"
                />
                <button
                  type="button"
                  onClick={addKnow}
                  disabled={!newKnow.titulo.trim()}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" /> Adicionar Conhecimento
                </button>
              </div>
            </div>
          )}

          {tab === 'skills' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {agent.skills.length === 0 && (
                  <p className="text-xs text-slate-400 italic">
                    Nenhuma skill configurada. Adicione ações que o agente pode executar.
                  </p>
                )}
                {agent.skills.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-yellow-50 dark:bg-yellow-950/30 border border-yellow-200 dark:border-yellow-800/40"
                  >
                    <Zap className="w-3.5 h-3.5 text-yellow-600 dark:text-yellow-400 shrink-0" />
                    <div className="text-xs">
                      <span className="font-semibold text-yellow-800 dark:text-yellow-300">
                        {s.nome}
                      </span>
                      {s.descricao && (
                        <span className="text-yellow-700/70 dark:text-yellow-400/70 ml-1.5">
                          — {s.descricao}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => removeSkill(s.id)}
                      className="text-yellow-600 hover:text-rose-500 cursor-pointer ml-1 font-bold"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#1E232B] border border-slate-200 dark:border-slate-700 space-y-2.5">
                <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Adicionar nova skill
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="Nome (ex: Consultar pedido)"
                    value={newSkill.nome}
                    onChange={(e) => setNewSkill((n) => ({ ...n, nome: e.target.value }))}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#272D37] text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-yellow-500/40"
                  />
                  <input
                    type="text"
                    placeholder="Descrição da ação"
                    value={newSkill.descricao}
                    onChange={(e) => setNewSkill((n) => ({ ...n, descricao: e.target.value }))}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#272D37] text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-yellow-500/40"
                  />
                </div>
                <button
                  type="button"
                  onClick={addSkill}
                  disabled={!newSkill.nome.trim()}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-yellow-500 hover:bg-yellow-600 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" /> Adicionar Skill
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#1E232B] flex justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={saving}
            className="px-5 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold cursor-pointer transition-colors flex items-center gap-1.5 disabled:opacity-60"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Salvar Agente
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export function RoteadoresPage() {
  const { currentTenant } = useTenant()

  const [agents, setAgents] = useState<Agent[]>([])
  const [rules, setRules] = useState<RuleRow[]>([])
  const [humanTakeoverMsg, setHumanTakeoverMsg] = useState(
    'Estou transferindo você para um atendente humano. Aguarde um momento.'
  )
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [savingAgent, setSavingAgent] = useState(false)
  const [editingAgent, setEditingAgent] = useState<Agent | null>(null)

  // ── Carregar dados do Supabase ──────────────────────────────────────────────
  const loadData = useCallback(async () => {
    if (!currentTenant) return
    setLoading(true)

    const [agRes, knRes, skRes, ruRes, htRes] = await Promise.all([
      supabase.from('ai_agents').select('*').eq('tenant_id', currentTenant.id).order('criado_em'),
      supabase.from('agent_knowledge').select('*').eq('tenant_id', currentTenant.id),
      supabase.from('agent_skills').select('*').eq('tenant_id', currentTenant.id),
      supabase.from('routing_rules').select('*').eq('tenant_id', currentTenant.id).order('ordem'),
      supabase.from('human_takeover_config').select('*').eq('tenant_id', currentTenant.id).maybeSingle(),
    ])

    const agentRows: AgentRow[] = agRes.data || []
    const knowledge: KnowledgeRow[] = knRes.data || []
    const skills: SkillRow[] = skRes.data || []

    const enriched: Agent[] = agentRows.map((a) => ({
      ...a,
      conhecimentos: knowledge.filter((k) => k.agent_id === a.id),
      skills: skills.filter((s) => s.agent_id === a.id),
    }))

    setAgents(enriched)
    setRules(ruRes.data || [])
    if (htRes.data?.mensagem) setHumanTakeoverMsg(htRes.data.mensagem)

    setLoading(false)
  }, [currentTenant?.id])

  useEffect(() => {
    loadData()
  }, [loadData])

  // ── Adicionar novo agente ──────────────────────────────────────────────────
  const addAgent = async (tipo: AgentType) => {
    if (!currentTenant) return
    const payload = buildDefaultAgent(tipo, currentTenant.id)
    const { data, error } = await supabase.from('ai_agents').insert(payload).select().single()
    if (error || !data) {
      toast.error('Erro ao criar agente.')
      return
    }
    const newAgent: Agent = { ...data, conhecimentos: [], skills: [] }
    setAgents((prev) => [...prev, newAgent])
    setEditingAgent(newAgent)
    toast.success('Agente criado! Configure-o no painel.')
  }

  // ── Toggle ativo (otimista) ───────────────────────────────────────────────
  const toggleActive = async (agent: Agent) => {
    const nextAtivo = !agent.ativo
    setAgents((prev) => prev.map((a) => (a.id === agent.id ? { ...a, ativo: nextAtivo } : a)))
    const { error } = await supabase
      .from('ai_agents')
      .update({ ativo: nextAtivo })
      .eq('id', agent.id)
      .eq('tenant_id', agent.tenant_id)
    if (error) {
      toast.error('Erro ao atualizar status.')
      setAgents((prev) => prev.map((a) => (a.id === agent.id ? { ...a, ativo: agent.ativo } : a)))
    }
  }

  // ── Deletar agente ────────────────────────────────────────────────────────
  const removeAgent = async (agent: Agent) => {
    if (agents.length <= 1) {
      toast.error('É necessário ao menos 1 agente ativo.')
      return
    }
    setAgents((prev) => prev.filter((a) => a.id !== agent.id))
    await supabase.from('agent_knowledge').delete().eq('agent_id', agent.id)
    await supabase.from('agent_skills').delete().eq('agent_id', agent.id)
    const { error } = await supabase
      .from('ai_agents')
      .delete()
      .eq('id', agent.id)
      .eq('tenant_id', agent.tenant_id)
    if (error) {
      toast.error('Erro ao remover agente.')
      loadData()
    } else {
      toast.success('Agente removido.')
    }
  }

  // ── Salvar agente no modal ────────────────────────────────────────────────
  const saveAgent = async () => {
    if (!editingAgent || !currentTenant) return
    setSavingAgent(true)

    // Upsert agente principal
    const { error: agErr } = await supabase
      .from('ai_agents')
      .update({
        nome: editingAgent.nome,
        ativo: editingAgent.ativo,
        personalidade: editingAgent.personalidade,
        prompt: editingAgent.prompt,
        horarios: editingAgent.horarios,
        transferir_apos_minutos: editingAgent.transferir_apos_minutos,
      })
      .eq('id', editingAgent.id)

    if (agErr) {
      toast.error('Erro ao salvar agente.')
      setSavingAgent(false)
      return
    }

    // Substituir conhecimentos: delete + insert
    await supabase.from('agent_knowledge').delete().eq('agent_id', editingAgent.id)
    if (editingAgent.conhecimentos.length > 0) {
      await supabase.from('agent_knowledge').insert(
        editingAgent.conhecimentos.map((k) => ({
          agent_id: editingAgent.id,
          tenant_id: currentTenant.id,
          titulo: k.titulo,
          conteudo: k.conteudo,
        }))
      )
    }

    // Substituir skills: delete + insert
    await supabase.from('agent_skills').delete().eq('agent_id', editingAgent.id)
    if (editingAgent.skills.length > 0) {
      await supabase.from('agent_skills').insert(
        editingAgent.skills.map((s) => ({
          agent_id: editingAgent.id,
          tenant_id: currentTenant.id,
          nome: s.nome,
          descricao: s.descricao,
          webhook_url: s.webhook_url,
        }))
      )
    }

    // Atualizar estado local
    setAgents((prev) => prev.map((a) => (a.id === editingAgent.id ? editingAgent : a)))
    setSavingAgent(false)
    setEditingAgent(null)
    toast.success('Agente salvo com sucesso!')
  }

  // ── Salvar regras + human takeover ────────────────────────────────────────
  const handleSave = async () => {
    if (!currentTenant) return
    setSaving(true)

    // Regras: delete all + re-insert
    await supabase.from('routing_rules').delete().eq('tenant_id', currentTenant.id)
    if (rules.length > 0) {
      const { error } = await supabase.from('routing_rules').insert(
        rules.map((r, i) => ({
          tenant_id: currentTenant.id,
          condicao: r.condicao,
          valor: r.valor,
          destino: r.destino,
          agente_id: r.agente_id,
          ordem: i + 1,
        }))
      )
      if (error) {
        toast.error('Erro ao salvar regras.')
        setSaving(false)
        return
      }
    }

    // Human takeover config: upsert
    await supabase.from('human_takeover_config').upsert({
      tenant_id: currentTenant.id,
      mensagem: humanTakeoverMsg,
    })

    setSaving(false)
    toast.success('Roteadores salvos com sucesso!')
    loadData()
  }

  // ── Regras helpers ────────────────────────────────────────────────────────
  const addRule = () => {
    if (!currentTenant) return
    const newRule: RuleRow = {
      id: crypto.randomUUID(),
      tenant_id: currentTenant.id,
      condicao: 'palavra_chave',
      valor: '',
      destino: 'agente',
      agente_id: agents[0]?.id || null,
      ordem: rules.length + 1,
      criado_em: new Date().toISOString(),
    }
    setRules((prev) => [...prev, newRule])
  }

  const updateRule = (id: string, patch: Partial<RuleRow>) =>
    setRules((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)))

  const removeRule = (id: string) =>
    setRules((prev) => prev.filter((r) => r.id !== id))

  const condLabels: Record<RuleRow['condicao'], string> = {
    palavra_chave: 'Palavras-chave na mensagem',
    primeiro_contato: 'Primeiro contato do cliente',
    horario: 'Fora do horário de atendimento',
    sempre: 'Sempre (padrão/fallback)',
  }

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-[#1D4ED8]" />
      </div>
    )
  }

  return (
    <div className="h-full overflow-y-auto p-5 space-y-6">
      {/* Header Corporativo */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#D8E0EB] dark:border-[#343C4A]">
        <div>
          <h1 className="text-lg font-bold text-[#1E232B] dark:text-white tracking-tight flex items-center gap-2">
            <GitMerge className="w-5 h-5 text-[#1D4ED8]" />
            Roteadores de IA
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Configure agentes, regras de roteamento e transferência para atendimento humano
          </p>
        </div>
        <button
          onClick={handleSave}
          disabled={saving}
          className="flex items-center gap-1.5 px-4 py-1.5 rounded-md bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer transition-colors"
        >
          {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
          Salvar Regras
        </button>
      </div>

      {/* Info banner */}
      <div className="flex items-start gap-2.5 p-3.5 rounded-md bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/40">
        <Info className="w-4 h-4 text-[#1D4ED8] dark:text-blue-400 shrink-0 mt-0.5" />
        <div className="text-xs text-blue-900 dark:text-blue-200 leading-relaxed">
          <strong>Como funciona:</strong> Cada conversa é analisada pelas{' '}
          <strong>Regras de Roteamento</strong> (em ordem). A primeira regra que combinar define
          qual agente ou humano recebe a conversa. Clique em <strong>Configurar Agente</strong> nos
          cards abaixo para personalizar personalidade, horários, conhecimento (RAG) e skills.
        </div>
      </div>

      {/* ── Agentes de IA em CARDS ─── */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#1E232B] dark:text-slate-100 flex items-center gap-2">
            <Bot className="w-4 h-4 text-[#1D4ED8]" />
            Agentes de IA ({agents.length})
          </h2>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => addAgent('suporte')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-blue-50 dark:bg-blue-950/40 text-[#1D4ED8] dark:text-blue-300 border border-blue-200 dark:border-blue-800/50 hover:bg-blue-100 dark:hover:bg-blue-950/70 text-xs font-semibold cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5" /> Novo Suporte
            </button>
            <button
              type="button"
              onClick={() => addAgent('atendimento')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50 hover:bg-emerald-100 dark:hover:bg-emerald-950/70 text-xs font-semibold cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5" /> Novo Atendimento
            </button>
          </div>
        </div>

        {agents.length === 0 ? (
          <div className="p-10 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2">
            <Bot className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-sm font-bold text-slate-500">Nenhum agente criado ainda</p>
            <p className="text-xs text-slate-400">Crie seu primeiro agente de Suporte ou Atendimento acima.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {agents.map((agent) => (
              <AgentCard
                key={agent.id}
                agent={agent}
                onToggleActive={() => toggleActive(agent)}
                onConfigure={() => setEditingAgent({ ...agent })}
                onDelete={() => removeAgent(agent)}
                canDelete={agents.length > 1}
              />
            ))}
          </div>
        )}
      </section>

      {/* ── Regras de Roteamento ─── */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <GitMerge className="w-4 h-4 text-[#1D4ED8]" />
            Regras de Roteamento
          </h2>
          <button
            type="button"
            onClick={addRule}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-[#272D37] text-xs font-semibold cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" /> Nova Regra
          </button>
        </div>

        {rules.length === 0 ? (
          <p className="text-xs text-slate-400 italic p-4 text-center">
            Nenhuma regra configurada. Adicione regras para decidir qual agente recebe cada conversa.
          </p>
        ) : (
          <div className="space-y-3">
            {rules.map((rule, idx) => (
              <div
                key={rule.id}
                className="p-4 rounded-2xl bg-white dark:bg-[#272D37] border border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3"
              >
                <span className="w-6 h-6 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-[11px] font-bold flex items-center justify-center shrink-0">
                  {idx + 1}
                </span>

                <select
                  value={rule.condicao}
                  onChange={(e) =>
                    updateRule(rule.id, { condicao: e.target.value as RuleRow['condicao'] })
                  }
                  className="flex-1 min-w-[180px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#1E232B] text-xs text-slate-900 dark:text-slate-100"
                >
                  {Object.entries(condLabels).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>

                {rule.condicao === 'palavra_chave' && (
                  <input
                    type="text"
                    value={rule.valor || ''}
                    onChange={(e) => updateRule(rule.id, { valor: e.target.value })}
                    placeholder="Ex: erro, bug, falha..."
                    className="flex-1 min-w-[150px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#1E232B] text-xs text-slate-900 dark:text-slate-100"
                  />
                )}

                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-slate-500 shrink-0">Destino:</span>
                  <select
                    value={rule.destino === 'humano' ? 'humano' : rule.agente_id || ''}
                    onChange={(e) => {
                      if (e.target.value === 'humano') {
                        updateRule(rule.id, { destino: 'humano', agente_id: null })
                      } else {
                        updateRule(rule.id, { destino: 'agente', agente_id: e.target.value })
                      }
                    }}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#1E232B] text-xs text-slate-900 dark:text-slate-100"
                  >
                    {agents.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.nome}
                      </option>
                    ))}
                    <option value="humano">Atendente Humano</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => removeRule(rule.id)}
                  className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ── Transferência para Humano ─── */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
          <UserCheck className="w-4 h-4 text-emerald-600" />
          Transferência para Humano
        </h2>
        <div className="p-5 rounded-2xl bg-white dark:bg-[#272D37] border border-slate-200 dark:border-slate-800 space-y-3">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Mensagem enviada ao cliente quando a conversa é transferida para um humano.
          </p>
          <textarea
            rows={3}
            value={humanTakeoverMsg}
            onChange={(e) => setHumanTakeoverMsg(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#1E232B] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40 resize-none"
          />
        </div>
      </section>

      {/* Modal de configuração do agente */}
      {editingAgent && (
        <AgentConfigModal
          agent={editingAgent}
          onChange={setEditingAgent}
          onClose={() => setEditingAgent(null)}
          onSave={saveAgent}
          saving={savingAgent}
        />
      )}
    </div>
  )
}
