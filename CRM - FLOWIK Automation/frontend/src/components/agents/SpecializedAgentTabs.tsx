import { CheckCircle2, HeartHandshake, LifeBuoy, ShieldAlert, Sparkles, Star } from 'lucide-react'
import { FintechCard, SegmentedControl } from '@/components/ui/fintech'
import type { Json } from '@/types/database'

export interface SuporteConfig {
  sla_primeira_resposta_min: number
  sla_resolucao_horas: number
  pedir_print: boolean
  pedir_dispositivo: boolean
  pedir_mensagem_erro: boolean
  escalonar_bugs_criticos: boolean
  abrir_card_activities: boolean
  webhook_chamado_url: string
  checklist_extra: string
  mensagem_abertura_chamado: string
}

export interface PosVendasConfig {
  mensagem_boas_vindas: string
  link_guia_inicio: string
  checklist_onboarding: string
  nps_ativo: boolean
  nps_dias_apos_compra: number
  nps_nota_alerta: number
  link_avaliacao_promotores: string
  upsell_ativo: boolean
  upsell_oferta: string
  prazo_renovacao_dias: number
  incentivo_indicacao: string
}

export const DEFAULT_SUPORTE_CONFIG: SuporteConfig = {
  sla_primeira_resposta_min: 5,
  sla_resolucao_horas: 24,
  pedir_print: true,
  pedir_dispositivo: true,
  pedir_mensagem_erro: true,
  escalonar_bugs_criticos: true,
  abrir_card_activities: true,
  webhook_chamado_url: '',
  checklist_extra: '',
  mensagem_abertura_chamado:
    'Abri um chamado prioritário para nossa equipe técnica analisar o seu caso com máxima atenção.',
}

export const DEFAULT_POS_VENDAS_CONFIG: PosVendasConfig = {
  mensagem_boas_vindas:
    'Que ótima notícia ter você conosco! Estou aqui 24h para ajudar nos seus primeiros passos.',
  link_guia_inicio: '',
  checklist_onboarding: '1. Confirmar recebimento\n2. Enviar tutorial inicial\n3. Agendar validação de uso',
  nps_ativo: true,
  nps_dias_apos_compra: 7,
  nps_nota_alerta: 6,
  link_avaliacao_promotores: '',
  upsell_ativo: false,
  upsell_oferta: '',
  prazo_renovacao_dias: 30,
  incentivo_indicacao: '',
}

export function parseSuporteConfig(raw: Json | null | undefined): SuporteConfig {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return DEFAULT_SUPORTE_CONFIG
  const obj = raw as Record<string, unknown>
  const nested = obj.suporte && typeof obj.suporte === 'object' ? (obj.suporte as Record<string, unknown>) : {}
  return {
    ...DEFAULT_SUPORTE_CONFIG,
    ...nested,
  } as SuporteConfig
}

export function parsePosVendasConfig(raw: Json | null | undefined): PosVendasConfig {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return DEFAULT_POS_VENDAS_CONFIG
  const obj = raw as Record<string, unknown>
  const nested =
    obj.pos_vendas && typeof obj.pos_vendas === 'object' ? (obj.pos_vendas as Record<string, unknown>) : {}
  return {
    ...DEFAULT_POS_VENDAS_CONFIG,
    ...nested,
  } as PosVendasConfig
}

export function patchEmpresaNested(
  current: Json | null | undefined,
  key: 'suporte' | 'pos_vendas',
  value: SuporteConfig | PosVendasConfig
): Json {
  const base =
    current && typeof current === 'object' && !Array.isArray(current)
      ? ({ ...(current as Record<string, unknown>) } as Record<string, unknown>)
      : {}
  base[key] = value
  return base as unknown as Json
}

export function InheritedComercialBanner({ role }: { role: 'suporte' | 'pos_vendas' }) {
  return (
    <div className="rounded-xl border border-blue-500/25 bg-blue-500/5 px-4 py-3 flex items-start gap-2.5 text-[12.5px] text-[var(--crm-text-muted)]">
      <Sparkles className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
      <p>
        <strong className="text-[var(--crm-text)]">Foco 100% em {role === 'suporte' ? 'Suporte Técnico' : 'Pós-vendas'}:</strong>{' '}
        horários de atendimento, dados da empresa, objeções e catálogo do <strong>Atendimento Comercial</strong> são herdados automaticamente. Configure aqui apenas o que é exclusivo deste agente.
      </p>
    </div>
  )
}

export function SuporteSlaTab({
  config,
  onChange,
}: {
  config: SuporteConfig
  onChange: (next: SuporteConfig) => void
}) {
  const patch = (p: Partial<SuporteConfig>) => onChange({ ...config, ...p })

  return (
    <div className="space-y-4">
      <InheritedComercialBanner role="suporte" />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
            Meta de 1ª resposta técnica (min)
          </label>
          <input
            type="number"
            min={1}
            max={120}
            value={config.sla_primeira_resposta_min}
            onChange={(e) => patch({ sla_primeira_resposta_min: Number(e.target.value) || 5 })}
            className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
            Prazo máximo de resolução / SLA (horas)
          </label>
          <input
            type="number"
            min={1}
            max={168}
            value={config.sla_resolucao_horas}
            onChange={(e) => patch({ sla_resolucao_horas: Number(e.target.value) || 24 })}
            className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
          />
        </div>
      </div>

      <FintechCard className="p-4 space-y-3">
        <div className="flex items-center gap-2 text-[13.5px] font-semibold text-[var(--crm-text)]">
          <LifeBuoy className="w-4 h-4 text-[var(--crm-accent)]" />
          <span>Triagem e Diagnóstico Técnico</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {[
            { key: 'pedir_print' as const, label: 'Solicitar print/vídeo' },
            { key: 'pedir_dispositivo' as const, label: 'Perguntar navegador/aparelho' },
            { key: 'pedir_mensagem_erro' as const, label: 'Pedir código/texto do erro' },
          ].map((item) => (
            <label
              key={item.key}
              className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/60 text-[12.5px] text-[var(--crm-text)] cursor-pointer"
            >
              <input
                type="checkbox"
                checked={Boolean(config[item.key])}
                onChange={(e) => patch({ [item.key]: e.target.checked })}
                className="w-4 h-4 accent-[var(--crm-accent)]"
              />
              <span>{item.label}</span>
            </label>
          ))}
        </div>
        <textarea
          rows={2}
          value={config.checklist_extra}
          onChange={(e) => patch({ checklist_extra: e.target.value })}
          placeholder="Perguntas extras de diagnóstico (ex.: qual plano do cliente, versão do app, horário do erro)..."
          className="w-full p-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
        />
      </FintechCard>

      <FintechCard className="p-4 space-y-3">
        <div className="flex items-center gap-2 text-[13.5px] font-semibold text-[var(--crm-text)]">
          <ShieldAlert className="w-4 h-4 text-amber-500" />
          <span>Escalonamento e Abertura de Chamado</span>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-[13px] font-medium text-[var(--crm-text)]">
              Criar card automático em Activities para bugs críticos
            </p>
            <p className="text-[11.5px] text-[var(--crm-text-muted)]">
              Quando o problema não for resolvido pelas soluções cadastradas, pausa e escala para o time técnico.
            </p>
          </div>
          <SegmentedControl
            value={config.abrir_card_activities ? 'sim' : 'nao'}
            onChange={(v) => patch({ abrir_card_activities: v === 'sim' })}
            options={[
              { value: 'sim', label: 'Sim' },
              { value: 'nao', label: 'Não' },
            ]}
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
            Mensagem ao abrir chamado / escalar
          </label>
          <textarea
            rows={2}
            value={config.mensagem_abertura_chamado}
            onChange={(e) => patch({ mensagem_abertura_chamado: e.target.value })}
            className="w-full p-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
            Webhook de Helpdesk externo (opcional: Zendesk, Freshdesk, Jira, n8n...)
          </label>
          <input
            type="url"
            value={config.webhook_chamado_url}
            onChange={(e) => patch({ webhook_chamado_url: e.target.value })}
            placeholder="https://..."
            className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12.5px] text-[var(--crm-text)]"
          />
        </div>
      </FintechCard>
    </div>
  )
}

export function PosVendasOnboardingTab({
  config,
  onChange,
}: {
  config: PosVendasConfig
  onChange: (next: PosVendasConfig) => void
}) {
  const patch = (p: Partial<PosVendasConfig>) => onChange({ ...config, ...p })
  return (
    <div className="space-y-4">
      <InheritedComercialBanner role="pos_vendas" />
      <FintechCard className="p-4 space-y-3">
        <div className="flex items-center gap-2 text-[13.5px] font-semibold text-[var(--crm-text)]">
          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          <span>Boas-vindas e Primeiros Passos (Onboarding)</span>
        </div>
        <div className="space-y-1.5">
          <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
            Mensagem inicial pós-compra
          </label>
          <textarea
            rows={3}
            value={config.mensagem_boas_vindas}
            onChange={(e) => patch({ mensagem_boas_vindas: e.target.value })}
            className="w-full p-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
            Link de tutorial, vídeo ou manual inicial (opcional)
          </label>
          <input
            type="url"
            value={config.link_guia_inicio}
            onChange={(e) => patch({ link_guia_inicio: e.target.value })}
            placeholder="https://..."
            className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12.5px] text-[var(--crm-text)]"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
            Checklist que a IA deve validar com o novo cliente
          </label>
          <textarea
            rows={4}
            value={config.checklist_onboarding}
            onChange={(e) => patch({ checklist_onboarding: e.target.value })}
            className="w-full p-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
          />
        </div>
      </FintechCard>
    </div>
  )
}

export function PosVendasNpsTab({
  config,
  onChange,
}: {
  config: PosVendasConfig
  onChange: (next: PosVendasConfig) => void
}) {
  const patch = (p: Partial<PosVendasConfig>) => onChange({ ...config, ...p })
  return (
    <div className="space-y-4">
      <InheritedComercialBanner role="pos_vendas" />
      <FintechCard className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[13.5px] font-semibold text-[var(--crm-text)]">
            <Star className="w-4 h-4 text-amber-500" />
            <span>Pesquisa NPS e Monitoramento de Satisfação</span>
          </div>
          <SegmentedControl
            value={config.nps_ativo ? 'sim' : 'nao'}
            onChange={(v) => patch({ nps_ativo: v === 'sim' })}
            options={[
              { value: 'sim', label: 'Ativo' },
              { value: 'nao', label: 'Desligado' },
            ]}
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
              Pedir nota 0 a 10 após (dias da compra)
            </label>
            <input
              type="number"
              min={1}
              max={90}
              value={config.nps_dias_apos_compra}
              onChange={(e) => patch({ nps_dias_apos_compra: Number(e.target.value) || 7 })}
              className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
              Alertar em Activities se nota for até
            </label>
            <input
              type="number"
              min={0}
              max={9}
              value={config.nps_nota_alerta}
              onChange={(e) => patch({ nps_nota_alerta: Number(e.target.value) || 6 })}
              className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
            Link de avaliação pública para clientes promotores (nota 9 ou 10)
          </label>
          <input
            type="url"
            value={config.link_avaliacao_promotores}
            onChange={(e) => patch({ link_avaliacao_promotores: e.target.value })}
            placeholder="Link do Google Avaliações, ReclameAqui, Instagram..."
            className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12.5px] text-[var(--crm-text)]"
          />
        </div>
      </FintechCard>
    </div>
  )
}

export function PosVendasRetencaoTab({
  config,
  onChange,
}: {
  config: PosVendasConfig
  onChange: (next: PosVendasConfig) => void
}) {
  const patch = (p: Partial<PosVendasConfig>) => onChange({ ...config, ...p })
  return (
    <div className="space-y-4">
      <InheritedComercialBanner role="pos_vendas" />
      <FintechCard className="p-4 space-y-3">
        <div className="flex items-center gap-2 text-[13.5px] font-semibold text-[var(--crm-text)]">
          <HeartHandshake className="w-4 h-4 text-rose-500" />
          <span>Retenção, Renovação e Upsell</span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[13px] font-medium text-[var(--crm-text)]">
              Sugerir upgrades ou produtos complementares
            </p>
            <p className="text-[11.5px] text-[var(--crm-text-muted)]">
              A IA só oferece upsell quando o cliente demonstra satisfação.
            </p>
          </div>
          <SegmentedControl
            value={config.upsell_ativo ? 'sim' : 'nao'}
            onChange={(v) => patch({ upsell_ativo: v === 'sim' })}
            options={[
              { value: 'sim', label: 'Sim' },
              { value: 'nao', label: 'Não' },
            ]}
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
            Oferta de upgrade / produto complementar
          </label>
          <textarea
            rows={2}
            value={config.upsell_oferta}
            onChange={(e) => patch({ upsell_oferta: e.target.value })}
            placeholder="Descreva o produto complementar, pacote anual ou condição VIP..."
            className="w-full p-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
              Ciclo de acompanhamento / renovação (dias)
            </label>
            <input
              type="number"
              min={7}
              max={365}
              value={config.prazo_renovacao_dias}
              onChange={(e) => patch({ prazo_renovacao_dias: Number(e.target.value) || 30 })}
              className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
              Incentivo de indicação (opcional)
            </label>
            <input
              type="text"
              value={config.incentivo_indicacao}
              onChange={(e) => patch({ incentivo_indicacao: e.target.value })}
              placeholder="Ex.: 10% de desconto na próxima compra"
              className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
            />
          </div>
        </div>
      </FintechCard>
    </div>
  )
}
