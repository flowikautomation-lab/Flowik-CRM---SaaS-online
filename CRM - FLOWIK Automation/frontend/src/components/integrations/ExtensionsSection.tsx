import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { useTenant } from '@/contexts/TenantContext'
import {
  FintechButton,
  FintechCard,
  StatusBadge,
} from '@/components/ui/fintech'
import {
  AlertTriangle,
  Bell,
  Check,
  Copy,
  ExternalLink,
  Link2,
  MapPin,
  PhoneCall,
  Trash2,
  Video,
  X,
} from 'lucide-react'

type ExtensionSlug = 'meet_assistant' | 'maps_leads'

interface ExtensionDevice {
  id: string
  extension_slug: ExtensionSlug
  device_name: string
  status: string
  last_seen_at: string | null
  created_at: string
  user_id: string
}

interface ExtensionStatusResponse {
  access: string
  devices: ExtensionDevice[]
  usage: {
    leads_maps: { usado: number; limite: number }
    meet_minutos: { usado: number; limite: number }
  }
  addons: {
    leads_500: boolean
  }
  waitlist: string[]
  installUrls: {
    meet_assistant: string
    maps_leads: string
  }
}

export function ExtensionsSection() {
  const { currentTenant, canManageWorkspace } = useTenant()
  const [data, setData] = useState<ExtensionStatusResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [pairingModal, setPairingModal] = useState<{
    slug: ExtensionSlug
    name: string
    code: string
    expiresAt: string
  } | null>(null)
  const [generatingSlug, setGeneratingSlug] = useState<ExtensionSlug | null>(null)
  const [waitlistSaving, setWaitlistSaving] = useState(false)
  const [checkoutLoading, setCheckoutLoading] = useState(false)

  const loadStatus = useCallback(async () => {
    if (!currentTenant?.id) return
    setLoading(true)
    try {
      const res = await fetch(
        `/api/extensions/status?tenant_id=${encodeURIComponent(currentTenant.id)}`,
        { cache: 'no-store', credentials: 'same-origin' }
      )
      if (res.ok) {
        setData((await res.json()) as ExtensionStatusResponse)
      }
    } finally {
      setLoading(false)
    }
  }, [currentTenant?.id])

  useEffect(() => {
    void loadStatus()
  }, [loadStatus])

  const handleConnect = async (slug: ExtensionSlug, name: string) => {
    if (!currentTenant?.id) return
    setGeneratingSlug(slug)
    try {
      const res = await fetch('/api/extensions/pairing-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ tenant_id: currentTenant.id, extension_slug: slug }),
      })
      const payload = (await res.json()) as {
        code?: string
        expiresAt?: string
        error?: string
      }
      if (!res.ok || !payload.code) {
        throw new Error(payload.error || 'Não foi possível gerar o código de pareamento.')
      }
      setPairingModal({
        slug,
        name,
        code: payload.code,
        expiresAt: payload.expiresAt || '',
      })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao gerar código.')
    } finally {
      setGeneratingSlug(null)
    }
  }

  const handleRevokeDevice = async (deviceId: string) => {
    if (!currentTenant?.id) return
    const res = await fetch(
      `/api/extensions/devices?id=${encodeURIComponent(deviceId)}&tenant_id=${encodeURIComponent(currentTenant.id)}`,
      { method: 'DELETE', credentials: 'same-origin' }
    )
    if (res.ok) {
      toast.success('Dispositivo revogado imediatamente.')
      await loadStatus()
    } else {
      toast.error('Não foi possível revogar o dispositivo.')
    }
  }

  const handleWaitlist = async () => {
    if (!currentTenant?.id) return
    setWaitlistSaving(true)
    try {
      const res = await fetch('/api/extensions/waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ tenant_id: currentTenant.id, feature_slug: 'ligacoes_ia' }),
      })
      if (!res.ok) throw new Error('Falha ao registrar interesse.')
      toast.success('Avisaremos você assim que Ligações com IA estiver disponível!')
      await loadStatus()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao registrar interesse.')
    } finally {
      setWaitlistSaving(false)
    }
  }

  const handleBuyLeads500 = async () => {
    if (!currentTenant?.id) return
    setCheckoutLoading(true)
    try {
      const { data: resData, error } = await supabase.functions.invoke('billing-checkout', {
        body: { tenant_id: currentTenant.id, addon: 'leads_500' },
      })
      if (error) throw error
      const parsed = resData as { checkoutUrl?: string; error?: string } | null
      if (parsed?.error) throw new Error(parsed.error)
      if (!parsed?.checkoutUrl) throw new Error('Checkout do adicional indisponível no momento.')
      window.location.assign(parsed.checkoutUrl)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao iniciar compra do adicional.')
    } finally {
      setCheckoutLoading(false)
    }
  }

  const meetDevices = (data?.devices || []).filter((d) => d.extension_slug === 'meet_assistant')
  const mapsDevices = (data?.devices || []).filter((d) => d.extension_slug === 'maps_leads')
  const isWaitlisted = Boolean(data?.waitlist?.includes('ligacoes_ia'))
  const meetUsage = data?.usage?.meet_minutos || { usado: 0, limite: 60 }
  const mapsUsage = data?.usage?.leads_maps || { usado: 0, limite: 50 }
  const hasLeads500 = Boolean(data?.addons?.leads_500)

  const renderDeviceList = (devices: ExtensionDevice[]) => {
    if (devices.length === 0) return null
    return (
      <div className="space-y-1.5 pt-2 border-t border-[var(--crm-border)]">
        <p className="text-[11px] font-medium text-[var(--crm-text-muted)]">
          Dispositivos conectados ({devices.length})
        </p>
        <div className="space-y-1.5">
          {devices.map((d) => (
            <div
              key={d.id}
              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--crm-surface-2)] border border-[var(--crm-border)] text-[12px]"
            >
              <span className="truncate text-[var(--crm-text)]">{d.device_name}</span>
              <button
                type="button"
                onClick={() => void handleRevokeDevice(d.id)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--crm-danger-text)] hover:underline cursor-pointer shrink-0"
              >
                <Trash2 className="w-3 h-3" />
                <span>Revogar</span>
              </button>
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <section className="space-y-4 pt-4 border-t border-[var(--crm-border)]">
      <div className="space-y-1">
        <h2 className="text-[18px] font-semibold text-[var(--crm-text)]">
          Extensões do Chrome e Canais em Breve
        </h2>
        <p className="text-[13px] text-[var(--crm-text-muted)]">
          Conecte suas extensões oficiais com código de pareamento único e aceite obrigatório de termo.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Card 1: Assistente de Reuniões (Google Meet) */}
        <FintechCard className="flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="w-11 h-11 rounded-xl bg-[#1A73E8] text-white flex items-center justify-center shrink-0">
                <Video className="w-5 h-5" />
              </div>
              <StatusBadge tone={meetDevices.length > 0 ? 'success' : 'neutral'}>
                {loading ? '...' : meetDevices.length > 0 ? 'Conectada' : 'Não conectada'}
              </StatusBadge>
            </div>
            <div className="space-y-1">
              <h3 className="text-[15px] font-semibold text-[var(--crm-text)]">
                Assistente de Reuniões (Google Meet)
              </h3>
              <p className="text-[13px] text-[var(--crm-text-muted)]">
                Transcrição ao vivo em português, cartões de objeção durante a reunião e relatório editável no CRM. Nenhum áudio é armazenado.
              </p>
            </div>
            <div className="rounded-lg bg-[var(--crm-surface-2)] border border-[var(--crm-border)] px-3 py-2 flex items-center justify-between text-[12px] tabular-nums">
              <span className="text-[var(--crm-text-muted)]">Uso do mês</span>
              <span className="font-semibold text-[var(--crm-text)]">
                {meetUsage.usado} / {meetUsage.limite} min
              </span>
            </div>
            {renderDeviceList(meetDevices)}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2">
            <a
              href={data?.installUrls?.meet_assistant || '/privacidade-extensoes#instalar-meet'}
              target="_blank"
              rel="noopener noreferrer"
              className="h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12px] font-semibold text-[var(--crm-text)] inline-flex items-center gap-1.5 hover:bg-[var(--crm-surface-3)]"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Instalar</span>
            </a>
            <FintechButton
              variant="contrast"
              size="sm"
              loading={generatingSlug === 'meet_assistant'}
              onClick={() =>
                void handleConnect('meet_assistant', 'Assistente de Reuniões (Google Meet)')
              }
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>Conectar</span>
            </FintechButton>
          </div>
        </FintechCard>

        {/* Card 2: Captação de Leads (Google Maps) */}
        <FintechCard className="flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="w-11 h-11 rounded-xl bg-[#0F9D58] text-white flex items-center justify-center shrink-0">
                <MapPin className="w-5 h-5" />
              </div>
              <StatusBadge tone={mapsDevices.length > 0 ? 'success' : 'neutral'}>
                {loading ? '...' : mapsDevices.length > 0 ? 'Conectada' : 'Não conectada'}
              </StatusBadge>
            </div>
            <div className="space-y-1">
              <h3 className="text-[15px] font-semibold text-[var(--crm-text)]">
                Captação de Leads (Google Maps)
              </h3>
              <p className="text-[13px] text-[var(--crm-text-muted)]">
                Extraia empresas do Google Maps, valide WhatsApp e envie cadências seguras com descadastro automático (SAIR).
              </p>
            </div>

            {/* Caixa de aviso fixa obrigatória */}
            <div className="rounded-lg border border-[rgba(255,189,76,0.35)] bg-[var(--crm-warning-soft)] p-2.5 flex items-start gap-2 text-[11px] leading-[15px] text-[var(--crm-warning-text)]">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Atenção: enviar muitas mensagens ou contatar quem não pediu pode fazer seu número ser bloqueado ou banido do WhatsApp. Comece devagar, personalize a mensagem e respeite quem pedir para não receber.
              </span>
            </div>

            <div className="rounded-lg bg-[var(--crm-surface-2)] border border-[var(--crm-border)] px-3 py-2 flex items-center justify-between text-[12px] tabular-nums">
              <span className="text-[var(--crm-text-muted)]">
                {data?.access === 'trial' ? 'Créditos no trial' : 'Uso do mês'}
              </span>
              <span className="font-semibold text-[var(--crm-text)]">
                {mapsUsage.usado} / {mapsUsage.limite} números
              </span>
            </div>

            {!hasLeads500 && canManageWorkspace && (
              <FintechButton
                type="button"
                variant={mapsUsage.usado >= 50 ? 'primary' : 'secondary'}
                size="sm"
                loading={checkoutLoading}
                onClick={() => void handleBuyLeads500()}
                className="w-full"
              >
                Liberar até 500 por R$ 150/mês
              </FintechButton>
            )}

            {renderDeviceList(mapsDevices)}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2">
            <a
              href={data?.installUrls?.maps_leads || '/privacidade-extensoes#instalar-maps'}
              target="_blank"
              rel="noopener noreferrer"
              className="h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12px] font-semibold text-[var(--crm-text)] inline-flex items-center gap-1.5 hover:bg-[var(--crm-surface-3)]"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Instalar</span>
            </a>
            <FintechButton
              variant="contrast"
              size="sm"
              loading={generatingSlug === 'maps_leads'}
              onClick={() =>
                void handleConnect('maps_leads', 'Captação de Leads (Google Maps)')
              }
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>Conectar</span>
            </FintechButton>
          </div>
        </FintechCard>

        {/* Card 3: Ligações com IA — Em breve (desabilitado) */}
        <FintechCard className="flex flex-col justify-between gap-4 opacity-80">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="w-11 h-11 rounded-xl bg-[var(--crm-surface-2)] border border-[var(--crm-border)] text-[var(--crm-text-muted)] flex items-center justify-center shrink-0">
                <PhoneCall className="w-5 h-5" />
              </div>
              <StatusBadge tone="neutral">Em breve</StatusBadge>
            </div>
            <div className="space-y-1">
              <h3 className="text-[15px] font-semibold text-[var(--crm-text)]">
                Ligações com IA
              </h3>
              <p className="text-[13px] text-[var(--crm-text-muted)]">
                Recurso em desenvolvimento. Registre seu interesse para ser avisado assim que estiver disponível.
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-2">
            <button
              type="button"
              disabled
              className="h-9 px-3 rounded-lg bg-[var(--crm-surface-2)] border border-[var(--crm-border)] text-[12px] font-semibold text-[var(--crm-text-subtle)] cursor-not-allowed"
            >
              Em breve
            </button>
            <FintechButton
              type="button"
              size="sm"
              variant={isWaitlisted ? 'secondary' : 'contrast'}
              loading={waitlistSaving}
              disabled={isWaitlisted}
              onClick={() => void handleWaitlist()}
            >
              {isWaitlisted ? <Check className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
              <span>{isWaitlisted ? 'Aviso ativo' : 'Me avise'}</span>
            </FintechButton>
          </div>
        </FintechCard>
      </div>

      {/* Pairing Code Modal */}
      {pairingModal && (
        <div
          className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4"
          onClick={() => setPairingModal(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-[17px] font-semibold text-[var(--crm-text)]">
                  Conectar extensão
                </h3>
                <p className="text-[12px] text-[var(--crm-text-muted)]">{pairingModal.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setPairingModal(null)}
                className="p-1 text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[13px] text-[var(--crm-text-muted)]">
              Cole este código de uso único na extensão do Chrome. Ele expira em <strong>10 minutos</strong>.
            </p>
            <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] py-4 px-5 text-center">
              <span className="text-[28px] font-bold tracking-[0.18em] text-[var(--crm-text)] tabular-nums">
                {pairingModal.code}
              </span>
            </div>
            <div className="flex justify-end gap-2">
              <FintechButton
                variant="secondary"
                onClick={() => {
                  void navigator.clipboard.writeText(pairingModal.code)
                  toast.success('Código copiado!')
                }}
              >
                <Copy className="w-4 h-4" />
                <span>Copiar código</span>
              </FintechButton>
              <FintechButton variant="contrast" onClick={() => setPairingModal(null)}>
                Fechar
              </FintechButton>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
