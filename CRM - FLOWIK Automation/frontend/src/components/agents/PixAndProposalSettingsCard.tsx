import { useCallback, useEffect, useState } from 'react'
import { ChevronDown, ChevronUp, CreditCard, FileText, Loader2, Pencil, Save, ShieldCheck, X } from 'lucide-react'
import { toast } from 'sonner'
import { FintechButton, FintechCard, ToggleSwitch } from '@/components/ui/fintech'
import { SensitiveValue } from '@/components/ui/SensitiveValue'

interface PaymentSettings {
  pix_key: string
  pix_key_type: 'cpf' | 'cnpj' | 'email' | 'telefone' | 'aleatoria' | 'link'
  pix_holder_name: string
  pix_link: string
  accepted_methods: string[]
  payment_notes: string
}

interface ProposalSettings {
  ai_enabled: boolean
  ai_consent_accepted: boolean
  seller_name: string
  company_name: string
  logo_url: string
  custom_route_prefix: string
  validity_days: number
  allow_discount: boolean
  primary_color: string
  accent_color: string
  bg_color: string
  default_notes: string
  footer_text: string
}

const DEFAULT_PAY: PaymentSettings = {
  pix_key: '',
  pix_key_type: 'aleatoria',
  pix_holder_name: '',
  pix_link: '',
  accepted_methods: ['Pix', 'Cartão de crédito'],
  payment_notes: '',
}

const DEFAULT_PROP: ProposalSettings = {
  ai_enabled: false,
  ai_consent_accepted: false,
  seller_name: '',
  company_name: '',
  logo_url: '',
  custom_route_prefix: '',
  validity_days: 7,
  allow_discount: true,
  primary_color: '#0D0D12',
  accent_color: '#2563EB',
  bg_color: '#f4f6f8',
  default_notes: '',
  footer_text: '',
}

const METHOD_OPTIONS = ['Pix', 'Cartão de crédito', 'Cartão de débito', 'Boleto', 'Transferência']

export function PixAndProposalSettingsCard({ tenantId }: { tenantId: string | null | undefined }) {
  const [pay, setPay] = useState<PaymentSettings>(DEFAULT_PAY)
  const [prop, setProp] = useState<ProposalSettings>(DEFAULT_PROP)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [designOpen, setDesignOpen] = useState(false)
  const [consentModalOpen, setConsentModalOpen] = useState(false)
  const [consentChecked, setConsentChecked] = useState(false)

  const load = useCallback(async () => {
    if (!tenantId) return
    setLoading(true)
    try {
      const res = await fetch(`/api/proposals/settings?tenantId=${tenantId}`, {
        credentials: 'same-origin',
      })
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        tenantName?: string
        payment_settings?: Partial<PaymentSettings>
        proposal_settings?: Partial<ProposalSettings>
      }
      if (json.ok) {
        setPay({ ...DEFAULT_PAY, ...(json.payment_settings || {}) })
        setProp({
          ...DEFAULT_PROP,
          company_name: json.tenantName || '',
          ...(json.proposal_settings || {}),
        })
      }
    } finally {
      setLoading(false)
    }
  }, [tenantId])

  useEffect(() => {
    void load()
  }, [load])

  const save = async (nextPay = pay, nextProp = prop) => {
    if (!tenantId) return
    setSaving(true)
    try {
      const res = await fetch('/api/proposals/settings', {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenantId,
          payment_settings: nextPay,
          proposal_settings: nextProp,
        }),
      })
      if (!res.ok) {
        toast.error('Erro ao salvar configurações de Pix e Proposta.')
        return
      }
      toast.success('Pix e Proposta Comercial Customizada salvos!')
    } finally {
      setSaving(false)
    }
  }

  const toggleMethod = (method: string) => {
    setPay((prev) => ({
      ...prev,
      accepted_methods: prev.accepted_methods.includes(method)
        ? prev.accepted_methods.filter((m) => m !== method)
        : [...prev.accepted_methods, method],
    }))
  }

  const handleToggleAi = (next: boolean) => {
    if (!next) {
      const updated = { ...prop, ai_enabled: false }
      setProp(updated)
      void save(pay, updated)
      return
    }
    if (prop.ai_consent_accepted) {
      const updated = { ...prop, ai_enabled: true }
      setProp(updated)
      void save(pay, updated)
      return
    }
    setConsentChecked(false)
    setConsentModalOpen(true)
  }

  if (loading) return <div className="h-32 rounded-2xl crm-skeleton" />

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* Seção 1: Pix e Formas de Pagamento */}
      <FintechCard className="p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 inline-flex items-center justify-center shrink-0">
              <CreditCard className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-[15px] font-semibold text-[var(--crm-text)]">
                Pix e Formas de Pagamento
              </h3>
              <p className="text-[12px] text-[var(--crm-text-muted)]">
                Incluído automaticamente nas propostas geradas por você e pela IA.
              </p>
            </div>
          </div>
          <FintechButton size="sm" variant="contrast" disabled={saving} onClick={() => void save()}>
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Salvar
          </FintechButton>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <select
            value={pay.pix_key_type}
            onChange={(e) => setPay((p) => ({ ...p, pix_key_type: e.target.value as PaymentSettings['pix_key_type'] }))}
            className="h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12.5px] text-[var(--crm-text)]"
          >
            <option value="aleatoria">Chave aleatória</option>
            <option value="cpf">CPF</option>
            <option value="cnpj">CNPJ</option>
            <option value="email">E-mail</option>
            <option value="telefone">Telefone</option>
            <option value="link">Link Pix</option>
          </select>
          <input
            type="text"
            placeholder="Chave Pix ou número"
            value={pay.pix_key}
            onChange={(e) => setPay((p) => ({ ...p, pix_key: e.target.value }))}
            className="sm:col-span-2 h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12.5px] text-[var(--crm-text)]"
          />
        </div>

        {pay.pix_key && (
          <div className="text-[11.5px] text-[var(--crm-text-muted)] flex items-center gap-2">
            <span>Chave cadastrada:</span>
            <SensitiveValue value={pay.pix_key} className="font-medium text-[var(--crm-text)]" />
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <input
            type="text"
            placeholder="Nome do titular / favorecido"
            value={pay.pix_holder_name}
            onChange={(e) => setPay((p) => ({ ...p, pix_holder_name: e.target.value }))}
            className="h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12.5px] text-[var(--crm-text)]"
          />
          <input
            type="url"
            placeholder="Link de pagamento Pix (opcional)"
            value={pay.pix_link}
            onChange={(e) => setPay((p) => ({ ...p, pix_link: e.target.value }))}
            className="h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12.5px] text-[var(--crm-text)]"
          />
        </div>

        <div className="space-y-1.5">
          <p className="text-[11.5px] font-medium text-[var(--crm-text-muted)]">Formas aceitas</p>
          <div className="flex flex-wrap gap-1.5">
            {METHOD_OPTIONS.map((m) => {
              const active = pay.accepted_methods.includes(m)
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => toggleMethod(m)}
                  className={`px-2.5 py-1 rounded-full text-[11.5px] font-medium border cursor-pointer transition-colors ${
                    active
                      ? 'bg-[var(--crm-primary-pill)] text-[var(--crm-primary-pill-fg)] border-transparent'
                      : 'bg-[var(--crm-surface-2)] text-[var(--crm-text-muted)] border-[var(--crm-border)]'
                  }`}
                >
                  {m}
                </button>
              )
            })}
          </div>
        </div>

        <textarea
          rows={2}
          placeholder="Instruções extras (ex.: enviar comprovante após o Pix)"
          value={pay.payment_notes}
          onChange={(e) => setPay((p) => ({ ...p, payment_notes: e.target.value }))}
          className="w-full p-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12.5px] text-[var(--crm-text)]"
        />
      </FintechCard>

      {/* Seção 2: Proposta Comercial Customizada */}
      <FintechCard className="p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-blue-500/10 text-blue-600 inline-flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-[15px] font-semibold text-[var(--crm-text)]">
                Proposta Comercial Customizada
              </h3>
              <p className="text-[12px] text-[var(--crm-text-muted)]">
                Personalize logo, cores, vendedor, rota e permissão da IA.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDesignOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-3)] cursor-pointer shrink-0"
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>Editar</span>
            {designOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>

        <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/60 p-3.5 flex items-center justify-between gap-3">
          <div>
            <p className="text-[13px] font-semibold text-[var(--crm-text)]">
              Permitir que a IA gere propostas
            </p>
            <p className="text-[11.5px] text-[var(--crm-text-muted)]">
              Quando aceita, delega automaticamente para Activities confirmar o pagamento.
            </p>
          </div>
          <ToggleSwitch
            checked={prop.ai_enabled}
            onChange={handleToggleAi}
            label="Permitir que a IA gere propostas comerciais"
          />
        </div>

        {/* Live mini preview */}
        <div
          className="rounded-xl p-3.5 text-white flex items-center gap-3"
          style={{ backgroundColor: prop.primary_color }}
        >
          {prop.logo_url && (
            <img
              src={prop.logo_url}
              alt="Logo"
              className="w-9 h-9 rounded-lg bg-white object-contain p-0.5 shrink-0"
            />
          )}
          <div className="min-w-0 flex-1">
            <p className="text-[11px] uppercase tracking-wider opacity-70">Proposta Comercial</p>
            <p className="text-[13.5px] font-semibold truncate">
              {prop.company_name || 'Sua Empresa'}
              {prop.seller_name ? ` | ${prop.seller_name}` : ''}
            </p>
          </div>
          <span
            className="px-2 py-1 rounded-md text-[10.5px] font-semibold shrink-0"
            style={{ backgroundColor: prop.accent_color }}
          >
            Pix
          </span>
        </div>

        {designOpen && (
          <div className="space-y-2.5 pt-2 border-t border-[var(--crm-border)]">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                placeholder="Nome da empresa"
                value={prop.company_name}
                onChange={(e) => setProp((p) => ({ ...p, company_name: e.target.value }))}
                className="h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12.5px] text-[var(--crm-text)]"
              />
              <input
                type="text"
                placeholder="Nome do vendedor / consultor"
                value={prop.seller_name}
                onChange={(e) => setProp((p) => ({ ...p, seller_name: e.target.value }))}
                className="h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12.5px] text-[var(--crm-text)]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="url"
                placeholder="URL da logo da empresa (https://...)"
                value={prop.logo_url}
                onChange={(e) => setProp((p) => ({ ...p, logo_url: e.target.value }))}
                className="h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12.5px] text-[var(--crm-text)]"
              />
              <input
                type="text"
                placeholder="Rota personalizada (ex.: minha-oferta)"
                value={prop.custom_route_prefix}
                onChange={(e) => setProp((p) => ({ ...p, custom_route_prefix: e.target.value }))}
                className="h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12.5px] text-[var(--crm-text)]"
              />
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <label className="space-y-1 text-[11px] text-[var(--crm-text-muted)]">
                <span>Cor principal</span>
                <input
                  type="color"
                  value={prop.primary_color}
                  onChange={(e) => setProp((p) => ({ ...p, primary_color: e.target.value }))}
                  className="w-full h-9 rounded-lg border border-[var(--crm-border)] cursor-pointer"
                />
              </label>
              <label className="space-y-1 text-[11px] text-[var(--crm-text-muted)]">
                <span>Cor destaque</span>
                <input
                  type="color"
                  value={prop.accent_color}
                  onChange={(e) => setProp((p) => ({ ...p, accent_color: e.target.value }))}
                  className="w-full h-9 rounded-lg border border-[var(--crm-border)] cursor-pointer"
                />
              </label>
              <label className="space-y-1 text-[11px] text-[var(--crm-text-muted)]">
                <span>Cor de fundo</span>
                <input
                  type="color"
                  value={prop.bg_color}
                  onChange={(e) => setProp((p) => ({ ...p, bg_color: e.target.value }))}
                  className="w-full h-9 rounded-lg border border-[var(--crm-border)] cursor-pointer"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2.5 items-center">
              <label className="flex items-center gap-2 text-[12.5px] text-[var(--crm-text)]">
                <span>Validade (dias):</span>
                <input
                  type="number"
                  min={1}
                  max={90}
                  value={prop.validity_days}
                  onChange={(e) => setProp((p) => ({ ...p, validity_days: Number(e.target.value) || 7 }))}
                  className="w-20 h-9 px-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12.5px]"
                />
              </label>
              <label className="flex items-center justify-end gap-2 text-[12.5px] text-[var(--crm-text)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={prop.allow_discount}
                  onChange={(e) => setProp((p) => ({ ...p, allow_discount: e.target.checked }))}
                />
                <span>Permitir desconto</span>
              </label>
            </div>

            <textarea
              rows={2}
              placeholder="Condições padrão, garantia e detalhes..."
              value={prop.default_notes}
              onChange={(e) => setProp((p) => ({ ...p, default_notes: e.target.value }))}
              className="w-full p-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12.5px] text-[var(--crm-text)]"
            />
            <input
              type="text"
              placeholder="Texto do rodapé personalizado"
              value={prop.footer_text}
              onChange={(e) => setProp((p) => ({ ...p, footer_text: e.target.value }))}
              className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12.5px] text-[var(--crm-text)]"
            />
            <div className="flex justify-end">
              <FintechButton size="sm" variant="contrast" disabled={saving} onClick={() => void save()}>
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                Salvar design da proposta
              </FintechButton>
            </div>
          </div>
        )}
      </FintechCard>

      {/* Consent Modal when enabling AI proposal generation */}
      {consentModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setConsentModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2 text-[var(--crm-text)]">
                <ShieldCheck className="w-5 h-5 text-[var(--crm-accent)]" />
                <h3 className="text-[15px] font-semibold">Autorizar IA a gerar propostas</h3>
              </div>
              <button
                type="button"
                onClick={() => setConsentModalOpen(false)}
                className="p-1 rounded hover:bg-[var(--crm-surface-2)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[13px] leading-relaxed text-[var(--crm-text-muted)]">
              Ao ativar, seu Agente de IA terá acesso à página <strong>Proposta Comercial Customizada</strong> para montar e enviar propostas com seus produtos e dados de Pix conforme o pedido do cliente. Quando uma proposta for aceita, a IA pausa e delega em <strong>Activities</strong> para você confirmar o pagamento antes de retomar.
            </p>
            <label className="flex items-start gap-2.5 text-[12.5px] text-[var(--crm-text)] cursor-pointer">
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(e) => setConsentChecked(e.target.checked)}
                className="mt-0.5"
              />
              <span>Li e aceito permitir que o Agente de IA gere e envie propostas comerciais usando minhas configurações.</span>
            </label>
            <div className="flex justify-end gap-2">
              <FintechButton variant="secondary" size="sm" onClick={() => setConsentModalOpen(false)}>
                Cancelar
              </FintechButton>
              <FintechButton
                variant="contrast"
                size="sm"
                disabled={!consentChecked}
                onClick={() => {
                  const updated = { ...prop, ai_enabled: true, ai_consent_accepted: true }
                  setProp(updated)
                  setConsentModalOpen(false)
                  void save(pay, updated)
                }}
              >
                Confirmar e ativar
              </FintechButton>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
