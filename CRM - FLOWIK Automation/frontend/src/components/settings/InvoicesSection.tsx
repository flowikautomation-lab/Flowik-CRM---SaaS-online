import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import {
  CheckCircle2,
  FileText,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  XCircle,
} from 'lucide-react'
import { FintechButton, FintechCard, StatusBadge } from '@/components/ui/fintech'

interface InvoiceSettings {
  tenant_id: string
  enabled: boolean
  provider: 'webhook' | 'focus_nfe' | 'enotas' | 'manual'
  ambiente: 'homologacao' | 'producao'
  cnpj: string | null
  razao_social: string | null
  inscricao_municipal: string | null
  codigo_servico: string | null
  serie: string | null
  aliquota_iss: number | null
  webhook_url: string | null
  api_token_masked: string | null
  auto_trigger_on_sale: boolean
  auto_trigger_on_appointment: boolean
  require_approval: boolean
  auto_send_whatsapp: boolean
  auto_send_email: boolean
  mensagem_envio: string
}

interface InvoiceRecord {
  id: string
  origem: 'venda' | 'consulta' | 'manual'
  status: 'pending_approval' | 'approved' | 'issued' | 'sent' | 'rejected' | 'failed'
  cliente_nome: string
  cliente_documento: string | null
  cliente_email: string | null
  cliente_telefone: string | null
  descricao_servico: string
  valor: number
  numero_nf: string | null
  pdf_url: string | null
  erro: string | null
  criado_em: string
}

const STATUS_META: Record<
  InvoiceRecord['status'],
  { label: string; tone: 'warning' | 'info' | 'success' | 'danger' | 'neutral' }
> = {
  pending_approval: { label: 'Aguardando aprovação', tone: 'warning' },
  approved: { label: 'Aprovada', tone: 'info' },
  issued: { label: 'Emitida', tone: 'success' },
  sent: { label: 'Enviada', tone: 'success' },
  rejected: { label: 'Recusada', tone: 'neutral' },
  failed: { label: 'Falha na emissão', tone: 'danger' },
}

export function InvoicesSection({ tenantId }: { tenantId: string }) {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [settings, setSettings] = useState<InvoiceSettings>({
    tenant_id: tenantId,
    enabled: false,
    provider: 'webhook',
    ambiente: 'homologacao',
    cnpj: '',
    razao_social: '',
    inscricao_municipal: '',
    codigo_servico: '',
    serie: '1',
    aliquota_iss: 0,
    webhook_url: '',
    api_token_masked: null,
    auto_trigger_on_sale: true,
    auto_trigger_on_appointment: true,
    require_approval: true,
    auto_send_whatsapp: true,
    auto_send_email: false,
    mensagem_envio:
      'Olá {nome}! Sua Nota Fiscal #{numero} no valor de {valor} foi emitida. Acesse aqui: {link}',
  })
  const [apiTokenInput, setApiTokenInput] = useState('')
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([])
  const [actingId, setActingId] = useState<string | null>(null)
  const [showNewForm, setShowNewForm] = useState(false)
  const [newInv, setNewInv] = useState({
    origem: 'venda' as 'venda' | 'consulta' | 'manual',
    cliente_nome: '',
    cliente_documento: '',
    cliente_email: '',
    cliente_telefone: '',
    descricao_servico: '',
    valor: '',
  })

  const loadAll = useCallback(async () => {
    setLoading(true)
    try {
      const [sRes, lRes] = await Promise.all([
        fetch(`/api/invoices/settings?tenant_id=${encodeURIComponent(tenantId)}`, {
          credentials: 'include',
          cache: 'no-store',
        }),
        fetch(`/api/invoices?tenant_id=${encodeURIComponent(tenantId)}`, {
          credentials: 'include',
          cache: 'no-store',
        }),
      ])
      if (sRes.ok) {
        const sJson = (await sRes.json()) as { settings?: InvoiceSettings | null }
        if (sJson.settings) {
          setSettings({
            ...sJson.settings,
            cnpj: sJson.settings.cnpj || '',
            razao_social: sJson.settings.razao_social || '',
            inscricao_municipal: sJson.settings.inscricao_municipal || '',
            codigo_servico: sJson.settings.codigo_servico || '',
            serie: sJson.settings.serie || '1',
            webhook_url: sJson.settings.webhook_url || '',
            aliquota_iss: Number(sJson.settings.aliquota_iss || 0),
          })
        }
      }
      if (lRes.ok) {
        const lJson = (await lRes.json()) as { invoices?: InvoiceRecord[] }
        setInvoices(lJson.invoices || [])
      }
    } finally {
      setLoading(false)
    }
  }, [tenantId])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await fetch('/api/invoices/settings', {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenant_id: tenantId,
          enabled: settings.enabled,
          provider: settings.provider,
          ambiente: settings.ambiente,
          cnpj: settings.cnpj || null,
          razao_social: settings.razao_social || null,
          inscricao_municipal: settings.inscricao_municipal || null,
          codigo_servico: settings.codigo_servico || null,
          serie: settings.serie || '1',
          aliquota_iss: Number(settings.aliquota_iss || 0),
          webhook_url: settings.webhook_url || null,
          ...(apiTokenInput.trim() ? { api_token: apiTokenInput.trim() } : {}),
          auto_trigger_on_sale: settings.auto_trigger_on_sale,
          auto_trigger_on_appointment: settings.auto_trigger_on_appointment,
          require_approval: settings.require_approval,
          auto_send_whatsapp: settings.auto_send_whatsapp,
          auto_send_email: settings.auto_send_email,
          mensagem_envio: settings.mensagem_envio,
        }),
      })
      const json = (await res.json().catch(() => ({}))) as { error?: string; settings?: InvoiceSettings }
      if (!res.ok) {
        toast.error(json.error || 'Erro ao salvar configurações fiscais.')
        return
      }
      if (json.settings) setSettings((prev) => ({ ...prev, api_token_masked: json.settings?.api_token_masked ?? prev.api_token_masked }))
      setApiTokenInput('')
      toast.success('Configurações de Nota Fiscal salvas com criptografia.')
    } finally {
      setSaving(false)
    }
  }

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault()
    const val = Number(String(newInv.valor).replace(',', '.'))
    if (!Number.isFinite(val) || val < 0) {
      toast.error('Informe um valor válido.')
      return
    }
    const res = await fetch('/api/invoices', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tenant_id: tenantId,
        origem: newInv.origem,
        cliente_nome: newInv.cliente_nome.trim(),
        cliente_documento: newInv.cliente_documento.trim() || null,
        cliente_email: newInv.cliente_email.trim() || null,
        cliente_telefone: newInv.cliente_telefone.trim() || null,
        descricao_servico: newInv.descricao_servico.trim(),
        valor: val,
      }),
    })
    const json = (await res.json().catch(() => ({}))) as { error?: string }
    if (!res.ok) {
      toast.error(json.error || 'Erro ao solicitar nota fiscal.')
      return
    }
    toast.success('Nota Fiscal criada e enviada para aprovação.')
    setShowNewForm(false)
    setNewInv({
      origem: 'venda',
      cliente_nome: '',
      cliente_documento: '',
      cliente_email: '',
      cliente_telefone: '',
      descricao_servico: '',
      valor: '',
    })
    await loadAll()
  }

  const handleApproveAction = async (inv: InvoiceRecord, action: 'approve' | 'reject') => {
    setActingId(inv.id)
    try {
      const res = await fetch(`/api/invoices/${inv.id}/approve`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenant_id: tenantId, action }),
      })
      const json = (await res.json().catch(() => ({}))) as { error?: string; ok?: boolean }
      if (!res.ok) {
        toast.error(json.error || 'Falha ao processar nota fiscal.')
      } else {
        toast.success(
          action === 'approve'
            ? 'Nota Fiscal aprovada, emitida e processada para envio automático.'
            : 'Solicitação de Nota Fiscal recusada.'
        )
      }
      await loadAll()
    } finally {
      setActingId(null)
    }
  }

  const pendingCount = invoices.filter((i) => i.status === 'pending_approval').length

  return (
    <div className="space-y-5 max-w-4xl">
      <FintechCard className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--crm-accent-soft)] text-[var(--crm-accent)] flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
                Emissão de Notas Fiscais (NF-e / NFS-e)
              </h2>
              <p className="text-[12.5px] text-[var(--crm-text-muted)]">
                Configure seu provedor fiscal e aprove cada emissão antes do envio automático ao cliente por WhatsApp ou e-mail.
              </p>
            </div>
          </div>
          <StatusBadge tone={settings.enabled ? 'success' : 'neutral'} dot>
            {settings.enabled ? 'Módulo ativo' : 'Desativado'}
          </StatusBadge>
        </div>

        <form onSubmit={(e) => void handleSaveSettings(e)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <label className="flex items-center gap-2 p-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] cursor-pointer">
              <input
                type="checkbox"
                checked={settings.enabled}
                onChange={(e) => setSettings((s) => ({ ...s, enabled: e.target.checked }))}
                className="accent-[var(--crm-accent)]"
              />
              <span>Ativar emissão de NF</span>
            </label>
            <label className="flex items-center gap-2 p-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] cursor-pointer">
              <input
                type="checkbox"
                checked={settings.require_approval}
                onChange={(e) => setSettings((s) => ({ ...s, require_approval: e.target.checked }))}
                className="accent-[var(--crm-accent)]"
              />
              <span>Exigir aprovação humana</span>
            </label>
            <label className="flex items-center gap-2 p-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] cursor-pointer">
              <input
                type="checkbox"
                checked={settings.auto_send_whatsapp}
                onChange={(e) => setSettings((s) => ({ ...s, auto_send_whatsapp: e.target.checked }))}
                className="accent-[var(--crm-accent)]"
              />
              <span>Enviar via WhatsApp</span>
            </label>
            <label className="flex items-center gap-2 p-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] cursor-pointer">
              <input
                type="checkbox"
                checked={settings.auto_send_email}
                onChange={(e) => setSettings((s) => ({ ...s, auto_send_email: e.target.checked }))}
                className="accent-[var(--crm-accent)]"
              />
              <span>Enviar via E-mail</span>
            </label>
            <label className="flex items-center gap-2 p-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] cursor-pointer">
              <input
                type="checkbox"
                checked={settings.auto_trigger_on_sale}
                onChange={(e) => setSettings((s) => ({ ...s, auto_trigger_on_sale: e.target.checked }))}
                className="accent-[var(--crm-accent)]"
              />
              <span>Sugerir ao fechar venda</span>
            </label>
            <label className="flex items-center gap-2 p-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] cursor-pointer">
              <input
                type="checkbox"
                checked={settings.auto_trigger_on_appointment}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, auto_trigger_on_appointment: e.target.checked }))
                }
                className="accent-[var(--crm-accent)]"
              />
              <span>Sugerir após consulta</span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">Provedor</label>
              <select
                value={settings.provider}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    provider: e.target.value as InvoiceSettings['provider'],
                  }))
                }
                className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
              >
                <option value="webhook">Webhook / API Fiscal própria</option>
                <option value="focus_nfe">Focus NFe</option>
                <option value="enotas">eNotas</option>
                <option value="manual">Somente aprovação manual</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">Ambiente</label>
              <select
                value={settings.ambiente}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    ambiente: e.target.value as 'homologacao' | 'producao',
                  }))
                }
                className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
              >
                <option value="homologacao">Homologação (testes)</option>
                <option value="producao">Produção</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">CNPJ</label>
              <input
                type="text"
                value={settings.cnpj || ''}
                onChange={(e) => setSettings((s) => ({ ...s, cnpj: e.target.value }))}
                placeholder="00.000.000/0001-00"
                className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">Razão Social</label>
              <input
                type="text"
                value={settings.razao_social || ''}
                onChange={(e) => setSettings((s) => ({ ...s, razao_social: e.target.value }))}
                placeholder="Sua Empresa LTDA"
                className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">Alíquota ISS (%)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="100"
                value={settings.aliquota_iss ?? 0}
                onChange={(e) => setSettings((s) => ({ ...s, aliquota_iss: Number(e.target.value) }))}
                className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                URL do Webhook / Endpoint Fiscal (HTTPS)
              </label>
              <input
                type="url"
                value={settings.webhook_url || ''}
                onChange={(e) => setSettings((s) => ({ ...s, webhook_url: e.target.value }))}
                placeholder="https://api.seuprovedorfiscal.com.br/emitir"
                className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[12px] font-medium text-[var(--crm-text-muted)] flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-[var(--crm-success)]" />
                <span>Token do Provedor</span>
              </label>
              <input
                type="password"
                value={apiTokenInput}
                onChange={(e) => setApiTokenInput(e.target.value)}
                placeholder={settings.api_token_masked || 'Token secreto (AES-256)'}
                className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
              Mensagem automática após aprovação ({'{nome}'}, {'{numero}'}, {'{valor}'}, {'{link}'})
            </label>
            <textarea
              rows={2}
              value={settings.mensagem_envio}
              onChange={(e) => setSettings((s) => ({ ...s, mensagem_envio: e.target.value }))}
              className="w-full p-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
            />
          </div>

          <div className="flex justify-end">
            <FintechButton variant="contrast" type="submit" loading={saving}>
              Salvar configuração fiscal
            </FintechButton>
          </div>
        </form>
      </FintechCard>

      <FintechCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-[15px] font-semibold text-[var(--crm-text)]">
              Notas Fiscais ({invoices.length}) {pendingCount > 0 ? `· ${pendingCount} pendente(s)` : ''}
            </h3>
            <p className="text-[12px] text-[var(--crm-text-muted)]">
              Nenhuma nota é emitida ou enviada ao cliente sem sua aprovação.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <FintechButton variant="secondary" size="sm" onClick={() => void loadAll()}>
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Atualizar</span>
            </FintechButton>
            <FintechButton variant="contrast" size="sm" onClick={() => setShowNewForm((v) => !v)}>
              <Plus className="w-3.5 h-3.5" />
              <span>Nova NF</span>
            </FintechButton>
          </div>
        </div>

        {showNewForm && (
          <form
            onSubmit={(e) => void handleCreateInvoice(e)}
            className="p-4 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <input
                type="text"
                required
                placeholder="Nome do cliente *"
                value={newInv.cliente_nome}
                onChange={(e) => setNewInv((n) => ({ ...n, cliente_nome: e.target.value }))}
                className="h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[13px]"
              />
              <input
                type="text"
                placeholder="CPF / CNPJ"
                value={newInv.cliente_documento}
                onChange={(e) => setNewInv((n) => ({ ...n, cliente_documento: e.target.value }))}
                className="h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[13px]"
              />
              <input
                type="text"
                required
                placeholder="Valor (ex: 350.00) *"
                value={newInv.valor}
                onChange={(e) => setNewInv((n) => ({ ...n, valor: e.target.value }))}
                className="h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[13px]"
              />
              <input
                type="text"
                placeholder="WhatsApp (5511999999999)"
                value={newInv.cliente_telefone}
                onChange={(e) => setNewInv((n) => ({ ...n, cliente_telefone: e.target.value }))}
                className="h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[13px]"
              />
              <input
                type="email"
                placeholder="E-mail do cliente"
                value={newInv.cliente_email}
                onChange={(e) => setNewInv((n) => ({ ...n, cliente_email: e.target.value }))}
                className="h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[13px]"
              />
              <select
                value={newInv.origem}
                onChange={(e) =>
                  setNewInv((n) => ({ ...n, origem: e.target.value as 'venda' | 'consulta' | 'manual' }))
                }
                className="h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[13px]"
              >
                <option value="venda">Final de venda</option>
                <option value="consulta">Final de consulta</option>
                <option value="manual">Lançamento manual</option>
              </select>
            </div>
            <input
              type="text"
              required
              placeholder="Descrição do serviço / produto *"
              value={newInv.descricao_servico}
              onChange={(e) => setNewInv((n) => ({ ...n, descricao_servico: e.target.value }))}
              className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[13px]"
            />
            <div className="flex justify-end gap-2">
              <FintechButton type="button" variant="secondary" size="sm" onClick={() => setShowNewForm(false)}>
                Cancelar
              </FintechButton>
              <FintechButton type="submit" variant="contrast" size="sm">
                Solicitar aprovação
              </FintechButton>
            </div>
          </form>
        )}

        {loading ? (
          <p className="text-[13px] text-[var(--crm-text-muted)] py-4">Carregando notas fiscais...</p>
        ) : invoices.length === 0 ? (
          <div className="py-10 text-center text-[13px] text-[var(--crm-text-muted)]">
            Nenhuma Nota Fiscal registrada ainda. Crie uma solicitação manual ou conclua uma venda/consulta.
          </div>
        ) : (
          <div className="divide-y divide-[var(--crm-border)]">
            {invoices.map((inv) => {
              const meta = STATUS_META[inv.status]
              return (
                <div key={inv.id} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[14px] font-semibold text-[var(--crm-text)]">
                        {inv.cliente_nome}
                      </p>
                      <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
                      {inv.numero_nf && (
                        <span className="text-[11.5px] text-[var(--crm-text-muted)] tabular-nums">
                          #{inv.numero_nf}
                        </span>
                      )}
                    </div>
                    <p className="text-[12.5px] text-[var(--crm-text-muted)] truncate">
                      {inv.descricao_servico} ·{' '}
                      <strong className="text-[var(--crm-text)] tabular-nums">
                        R$ {Number(inv.valor).toFixed(2).replace('.', ',')}
                      </strong>
                    </p>
                    {inv.erro && (
                      <p className="text-[11.5px] text-[var(--crm-danger-text)]">{inv.erro}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {inv.status === 'pending_approval' && (
                      <>
                        <FintechButton
                          size="sm"
                          variant="contrast"
                          loading={actingId === inv.id}
                          onClick={() => void handleApproveAction(inv, 'approve')}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Aprovar e emitir</span>
                        </FintechButton>
                        <FintechButton
                          size="sm"
                          variant="ghost"
                          disabled={actingId === inv.id}
                          onClick={() => void handleApproveAction(inv, 'reject')}
                        >
                          <XCircle className="w-3.5 h-3.5 text-[var(--crm-danger-text)]" />
                          <span className="text-[var(--crm-danger-text)]">Recusar</span>
                        </FintechButton>
                      </>
                    )}
                    {inv.status === 'sent' && (
                      <span className="inline-flex items-center gap-1 text-[12px] text-[var(--crm-success-text)]">
                        <Send className="w-3.5 h-3.5" />
                        Enviada
                      </span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </FintechCard>
    </div>
  )
}
