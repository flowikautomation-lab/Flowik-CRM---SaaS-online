import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import {
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  Mail,
  RefreshCw,
  Save,
  Trash2,
  X,
} from 'lucide-react'
import { useTenant } from '@/contexts/TenantContext'
import { FintechButton, FintechCard, StatusBadge } from '@/components/ui/fintech'

interface DnsRecord {
  record: string
  name: string
  type: string
  value: string
  status: string
  priority?: number
}

interface EmailDomainDto {
  id: string
  provider: 'resend' | 'smtp' | 'custom_http'
  domain_name: string
  from_email: string
  from_name: string
  reply_to_email: string | null
  signature_html: string | null
  spf_status: string
  dkim_status: string
  dmarc_status: string
  dns_records: DnsRecord[]
  verified: boolean
  secrets_masked: Record<string, string>
  smtp_host: string | null
  smtp_port: number | null
  smtp_user: string | null
  webhook_url: string | null
}

function statusTone(status: string): 'success' | 'warning' | 'danger' | 'neutral' {
  const s = (status || '').toLowerCase()
  if (s === 'verified' || s === 'manual') return 'success'
  if (s === 'error' || s === 'failed') return 'danger'
  if (s === 'pending' || s === 'recommended') return 'warning'
  return 'neutral'
}

export function CustomEmailPanel({ onClose }: { onClose: () => void }) {
  const { currentTenant } = useTenant()
  const orgId = currentTenant?.organization_id

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [domain, setDomain] = useState<EmailDomainDto | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const [provider, setProvider] = useState<'resend' | 'smtp'>('resend')
  const [domainName, setDomainName] = useState('')
  const [fromEmail, setFromEmail] = useState('')
  const [fromName, setFromName] = useState('')
  const [replyTo, setReplyTo] = useState('')
  const [signatureHtml, setSignatureHtml] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [smtpHost, setSmtpHost] = useState('')
  const [smtpPort, setSmtpPort] = useState('587')
  const [smtpUser, setSmtpUser] = useState('')
  const [smtpPassword, setSmtpPassword] = useState('')

  const authHeaders = useCallback(() => {
    const h: Record<string, string> = { 'Content-Type': 'application/json' }
    if (orgId) h['x-organization-id'] = orgId
    return h
  }, [orgId])

  const loadDomain = useCallback(async () => {
    if (!orgId) {
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const res = await fetch('/api/email/domain', {
        credentials: 'same-origin',
        headers: authHeaders(),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const json = (await res.json()) as { domain: EmailDomainDto | null }
      setDomain(json.domain)
      if (json.domain) {
        setProvider(json.domain.provider === 'smtp' ? 'smtp' : 'resend')
        setDomainName(json.domain.domain_name || '')
        setFromEmail(json.domain.from_email || '')
        setFromName(json.domain.from_name || '')
        setReplyTo(json.domain.reply_to_email || '')
        setSignatureHtml(json.domain.signature_html || '')
        setSmtpHost(json.domain.smtp_host || '')
        setSmtpPort(json.domain.smtp_port ? String(json.domain.smtp_port) : '587')
        setSmtpUser(json.domain.smtp_user || '')
      }
    } catch {
      toast.error('Erro ao carregar configuração de e-mail personalizado.')
    } finally {
      setLoading(false)
    }
  }, [orgId, authHeaders])

  useEffect(() => {
    void loadDomain()
  }, [loadDomain])

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!domainName.trim() || !fromEmail.trim() || !fromName.trim()) {
      toast.error('Preencha domínio, e-mail e nome do remetente.')
      return
    }
    setSaving(true)
    try {
      const res = await fetch('/api/email/domain', {
        method: 'POST',
        credentials: 'same-origin',
        headers: authHeaders(),
        body: JSON.stringify({
          provider,
          domain_name: domainName.trim(),
          from_email: fromEmail.trim(),
          from_name: fromName.trim(),
          reply_to_email: replyTo.trim() || null,
          signature_html: signatureHtml || null,
          api_key: apiKey.trim() || '',
          smtp_host: smtpHost.trim() || null,
          smtp_port: smtpPort ? Number(smtpPort) : null,
          smtp_user: smtpUser.trim() || null,
          smtp_password: smtpPassword.trim() || '',
        }),
      })
      const json = (await res.json()) as {
        ok?: boolean
        domain?: EmailDomainDto
        verifyError?: string | null
        error?: string
      }
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'Erro ao salvar domínio.')
      }
      setDomain(json.domain || null)
      setApiKey('')
      setSmtpPassword('')
      window.dispatchEvent(new Event('flowik:integrations-changed'))
      if (json.verifyError) {
        toast.warning(`Configuração salva, mas verificação DNS retornou: ${json.verifyError}`)
      } else {
        toast.success('E-mail personalizado salvo e DNS consultado!')
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar.')
    } finally {
      setSaving(false)
    }
  }

  const handleDisconnect = async () => {
    if (!window.confirm('Remover configuração de e-mail personalizado?')) return
    const res = await fetch('/api/email/domain', {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: authHeaders(),
    })
    if (res.ok) {
      setDomain(null)
      window.dispatchEvent(new Event('flowik:integrations-changed'))
      toast.success('Configuração removida.')
      onClose()
    }
  }

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedId(id)
      toast.success('Copiado!')
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800)
    } catch {
      toast.error('Falha ao copiar.')
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-[var(--crm-border)]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#2563EB] text-white flex items-center justify-center shrink-0">
              <Mail className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
                E-mail Personalizado (Domínio Próprio)
              </h2>
              <p className="text-[12px] text-[var(--crm-text-muted)]">
                Credenciais criptografadas no servidor com verificação SPF, DKIM e DMARC.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="p-2 rounded-lg text-[var(--crm-text-subtle)] hover:text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {loading ? (
            <div className="flex items-center justify-center py-10 gap-2 text-[var(--crm-text-muted)]">
              <Loader2 className="w-5 h-5 animate-spin" /> Carregando configuração...
            </div>
          ) : (
            <>
              <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                      Provedor
                    </label>
                    <select
                      value={provider}
                      onChange={(e) => setProvider(e.target.value as 'resend' | 'smtp')}
                      className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                    >
                      <option value="resend">Resend (Recomendado — DNS + Webhooks)</option>
                      <option value="smtp">SMTP Próprio</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                      Domínio *
                    </label>
                    <input
                      type="text"
                      required
                      value={domainName}
                      onChange={(e) => setDomainName(e.target.value)}
                      placeholder="Ex.: suaempresa.com.br"
                      className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                      Nome do remetente *
                    </label>
                    <input
                      type="text"
                      required
                      value={fromName}
                      onChange={(e) => setFromName(e.target.value)}
                      placeholder="Ex.: Equipe Flowik"
                      className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                      E-mail remetente *
                    </label>
                    <input
                      type="email"
                      required
                      value={fromEmail}
                      onChange={(e) => setFromEmail(e.target.value)}
                      placeholder="contato@suaempresa.com.br"
                      className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                      Responder para (Reply-To)
                    </label>
                    <input
                      type="email"
                      value={replyTo}
                      onChange={(e) => setReplyTo(e.target.value)}
                      placeholder="comercial@suaempresa.com.br"
                      className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                    />
                  </div>
                  {provider === 'resend' ? (
                    <div>
                      <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                        Resend API Key {domain?.secrets_masked?.apiKey ? `(${domain.secrets_masked.apiKey})` : ''}
                      </label>
                      <input
                        type="password"
                        value={apiKey}
                        onChange={(e) => setApiKey(e.target.value)}
                        placeholder={domain?.secrets_masked?.apiKey ? 'Deixe vazio para manter a atual' : 're_...'}
                        className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                      />
                    </div>
                  ) : (
                    <>
                      <div>
                        <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                          SMTP Host
                        </label>
                        <input
                          type="text"
                          value={smtpHost}
                          onChange={(e) => setSmtpHost(e.target.value)}
                          placeholder="smtp.seuprovedor.com"
                          className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                        />
                      </div>
                      <div>
                        <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                          Porta SMTP
                        </label>
                        <input
                          type="number"
                          value={smtpPort}
                          onChange={(e) => setSmtpPort(e.target.value)}
                          className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                        />
                      </div>
                      <div>
                        <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                          Usuário SMTP
                        </label>
                        <input
                          type="text"
                          value={smtpUser}
                          onChange={(e) => setSmtpUser(e.target.value)}
                          className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                        />
                      </div>
                      <div>
                        <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                          Senha SMTP
                        </label>
                        <input
                          type="password"
                          value={smtpPassword}
                          onChange={(e) => setSmtpPassword(e.target.value)}
                          className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                        />
                      </div>
                    </>
                  )}
                </div>

                <div>
                  <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                    Assinatura padrão (HTML ou texto)
                  </label>
                  <textarea
                    rows={2}
                    value={signatureHtml}
                    onChange={(e) => setSignatureHtml(e.target.value)}
                    placeholder="<p>Atenciosamente,<br/><strong>Equipe Comercial</strong></p>"
                    className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[12px] font-mono text-[var(--crm-text)]"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  {domain ? (
                    <FintechButton type="button" variant="dangerOutline" size="sm" onClick={() => void handleDisconnect()}>
                      <Trash2 className="w-3.5 h-3.5" /> Desconectar
                    </FintechButton>
                  ) : (
                    <span />
                  )}
                  <FintechButton type="submit" variant="primary" size="sm" loading={saving}>
                    {domain ? <RefreshCw className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
                    {domain ? 'Salvar e verificar DNS' : 'Salvar e verificar DNS'}
                  </FintechButton>
                </div>
              </form>

              {domain && (
                <>
                  <FintechCard className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
                        Status DNS (SPF, DKIM e DMARC)
                      </h3>
                      <StatusBadge tone={domain.verified ? 'success' : 'warning'}>
                        {domain.verified ? (
                          <span className="inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" /> Domínio verificado
                          </span>
                        ) : (
                          'Aguardando DNS'
                        )}
                      </StatusBadge>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <StatusBadge tone={statusTone(domain.spf_status)}>SPF: {domain.spf_status}</StatusBadge>
                      <StatusBadge tone={statusTone(domain.dkim_status)}>DKIM: {domain.dkim_status}</StatusBadge>
                      <StatusBadge tone={statusTone(domain.dmarc_status)}>DMARC: {domain.dmarc_status}</StatusBadge>
                    </div>

                    {Array.isArray(domain.dns_records) && domain.dns_records.length > 0 && (
                      <div className="overflow-x-auto pt-2">
                        <table className="w-full text-left border-collapse text-[11px]">
                          <thead>
                            <tr className="border-b border-[var(--crm-border)] text-[var(--crm-text-subtle)] uppercase">
                              <th className="py-1.5 pr-2">Tipo</th>
                              <th className="py-1.5 px-2">Nome</th>
                              <th className="py-1.5 px-2">Valor</th>
                              <th className="py-1.5 pl-2">Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {domain.dns_records.map((rec, i) => (
                              <tr key={`${rec.name}-${i}`} className="border-b border-[var(--crm-border)]/50">
                                <td className="py-1.5 pr-2 font-mono font-semibold text-[var(--crm-text)]">
                                  {rec.type}
                                </td>
                                <td className="py-1.5 px-2 font-mono text-[var(--crm-text-muted)] break-all">
                                  {rec.name}
                                </td>
                                <td className="py-1.5 px-2 font-mono text-[var(--crm-text-muted)] break-all max-w-[260px]">
                                  {rec.value}
                                </td>
                                <td className="py-1.5 pl-2">
                                  <StatusBadge tone={statusTone(rec.status)}>{rec.status}</StatusBadge>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </FintechCard>

                  {domain.webhook_url && (
                    <FintechCard className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h3 className="text-[13px] font-semibold text-[var(--crm-text)]">
                            Webhook (E-mails recebidos & status de entrega)
                          </h3>
                          <p className="text-[11px] text-[var(--crm-text-muted)]">
                            Configure no Resend (delivered, opened, clicked, bounced, complained ou Inbound).
                          </p>
                        </div>
                        <FintechButton
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => void copyText('wh', domain.webhook_url!)}
                        >
                          {copiedId === 'wh' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          Copiar
                        </FintechButton>
                      </div>
                      <pre className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] p-2.5 text-[11px] font-mono text-[var(--crm-text)] overflow-x-auto break-all whitespace-pre-wrap">
                        {domain.webhook_url}
                      </pre>
                    </FintechCard>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
