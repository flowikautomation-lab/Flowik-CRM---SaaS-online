import { useCallback, useEffect, useState } from 'react'
import { Loader2, Play, Save, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { FintechButton, FintechCard, ToggleSwitch } from '@/components/ui/fintech'

interface AutomationSettings {
  hot_lead_alert_enabled: boolean
  hot_lead_score_threshold: number
  hot_lead_sla_minutes: number
  hot_lead_notify_phone: string
  agenda_reminders_enabled: boolean
  agenda_remind_24h: boolean
  agenda_remind_2h: boolean
  agenda_remind_15m: boolean
  weekly_report_enabled: boolean
  weekly_report_phone: string
  nps_enabled: boolean
  nps_delay_days: number
  nps_google_review_url: string
  winback_enabled: boolean
  winback_days: number
  cnpj_auto_enrich: boolean
  meta_capi_enabled: boolean
  meta_capi_pixel_id: string
  meta_capi_access_token: string
  has_meta_capi_token?: boolean
}

const DEFAULT_SETTINGS: AutomationSettings = {
  hot_lead_alert_enabled: false,
  hot_lead_score_threshold: 75,
  hot_lead_sla_minutes: 5,
  hot_lead_notify_phone: '',
  agenda_reminders_enabled: false,
  agenda_remind_24h: true,
  agenda_remind_2h: true,
  agenda_remind_15m: true,
  weekly_report_enabled: false,
  weekly_report_phone: '',
  nps_enabled: false,
  nps_delay_days: 3,
  nps_google_review_url: '',
  winback_enabled: false,
  winback_days: 30,
  cnpj_auto_enrich: true,
  meta_capi_enabled: false,
  meta_capi_pixel_id: '',
  meta_capi_access_token: '',
}

export function GrowthAutomationsPanel({ tenantId }: { tenantId: string | null | undefined }) {
  const [settings, setSettings] = useState<AutomationSettings>(DEFAULT_SETTINGS)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [running, setRunning] = useState(false)

  const load = useCallback(async () => {
    if (!tenantId) return
    setLoading(true)
    try {
      const res = await fetch(`/api/automations/settings?tenantId=${tenantId}`, { credentials: 'same-origin' })
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; settings?: Partial<AutomationSettings> }
      if (json.ok && json.settings) {
        setSettings({ ...DEFAULT_SETTINGS, ...json.settings })
      }
    } finally {
      setLoading(false)
    }
  }, [tenantId])

  useEffect(() => {
    void load()
  }, [load])

  const save = async () => {
    if (!tenantId) return
    setSaving(true)
    try {
      const res = await fetch('/api/automations/settings', {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenantId, ...settings }),
      })
      if (!res.ok) {
        toast.error('Erro ao salvar automações.')
        return
      }
      toast.success('Automações salvas com sucesso!')
      await load()
    } finally {
      setSaving(false)
    }
  }

  const runNow = async () => {
    if (!tenantId) return
    setRunning(true)
    try {
      const res = await fetch('/api/automations/run', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenantId }),
      })
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        summary?: Record<string, number>
      }
      if (!res.ok || !json.ok) {
        toast.error('Erro ao executar automações.')
        return
      }
      const s = json.summary || {}
      toast.success(
        `Verificação concluída: ${s.hotLeadAlerts || 0} alertas, ${s.agendaReminders || 0} lembretes, ${s.npsSent || 0} NPS, ${s.winbacksSent || 0} win-backs.`
      )
    } finally {
      setRunning(false)
    }
  }

  if (loading) return <div className="h-40 rounded-2xl crm-skeleton" />

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[18px] font-semibold text-[var(--crm-text)]">
            Automações Inteligentes & Enriquecimento
          </h2>
          <p className="text-[13px] text-[var(--crm-text-muted)]">
            Alertas de SLA, anti-no-show, relatório semanal no WhatsApp, NPS pós-venda, win-back, BrasilAPI CNPJ e Meta CAPI.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <FintechButton variant="secondary" size="sm" onClick={() => void runNow()} disabled={running}>
            {running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
            Executar agora
          </FintechButton>
          <FintechButton variant="contrast" size="sm" onClick={() => void save()} disabled={saving}>
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Salvar tudo
          </FintechButton>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <FintechCard className="p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[14px] font-semibold text-[var(--crm-text)]">Alerta de Lead Quente (SLA)</p>
              <p className="text-[12px] text-[var(--crm-text-muted)]">Cria card em Lembretes e avisa no WhatsApp do gestor.</p>
            </div>
            <ToggleSwitch
              checked={settings.hot_lead_alert_enabled}
              onChange={(v) => setSettings((s) => ({ ...s, hot_lead_alert_enabled: v }))}
              label="Ativar alerta de lead quente"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              placeholder="WhatsApp do gestor (5511...)"
              value={settings.hot_lead_notify_phone || ''}
              onChange={(e) => setSettings((s) => ({ ...s, hot_lead_notify_phone: e.target.value }))}
              className="h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12.5px] text-[var(--crm-text)]"
            />
            <input
              type="number"
              min={1}
              max={180}
              placeholder="SLA (min)"
              value={settings.hot_lead_sla_minutes}
              onChange={(e) => setSettings((s) => ({ ...s, hot_lead_sla_minutes: Number(e.target.value) || 5 }))}
              className="h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12.5px] text-[var(--crm-text)]"
            />
          </div>
        </FintechCard>

        <FintechCard className="p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[14px] font-semibold text-[var(--crm-text)]">Confirmação + Anti-no-show</p>
              <p className="text-[12px] text-[var(--crm-text-muted)]">Dispara lembrete automático 24h, 2h e 15 min antes.</p>
            </div>
            <ToggleSwitch
              checked={settings.agenda_reminders_enabled}
              onChange={(v) => setSettings((s) => ({ ...s, agenda_reminders_enabled: v }))}
              label="Ativar lembretes de agenda"
            />
          </div>
          <div className="flex flex-wrap gap-3 text-[12px] text-[var(--crm-text)]">
            {[
              { key: 'agenda_remind_24h' as const, label: '24h antes' },
              { key: 'agenda_remind_2h' as const, label: '2h antes' },
              { key: 'agenda_remind_15m' as const, label: '15 min antes' },
            ].map((item) => (
              <label key={item.key} className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings[item.key]}
                  onChange={(e) => setSettings((s) => ({ ...s, [item.key]: e.target.checked }))}
                />
                <span>{item.label}</span>
              </label>
            ))}
          </div>
        </FintechCard>

        <FintechCard className="p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[14px] font-semibold text-[var(--crm-text)]">Relatório Semanal no WhatsApp</p>
              <p className="text-[12px] text-[var(--crm-text-muted)]">Toda segunda às 08h com leads, agendamentos e vendas.</p>
            </div>
            <ToggleSwitch
              checked={settings.weekly_report_enabled}
              onChange={(v) => setSettings((s) => ({ ...s, weekly_report_enabled: v }))}
              label="Ativar relatório semanal"
            />
          </div>
          <input
            type="text"
            placeholder="WhatsApp do dono (ex.: 5541999999999)"
            value={settings.weekly_report_phone || ''}
            onChange={(e) => setSettings((s) => ({ ...s, weekly_report_phone: e.target.value }))}
            className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12.5px] text-[var(--crm-text)]"
          />
        </FintechCard>

        <FintechCard className="p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[14px] font-semibold text-[var(--crm-text)]">NPS Pós-venda + Google Reviews</p>
              <p className="text-[12px] text-[var(--crm-text-muted)]">Pede nota 0 a 10 após a compra e direciona notas 9-10.</p>
            </div>
            <ToggleSwitch
              checked={settings.nps_enabled}
              onChange={(v) => setSettings((s) => ({ ...s, nps_enabled: v }))}
              label="Ativar NPS pós-venda"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <input
              type="number"
              min={1}
              max={30}
              placeholder="Dias"
              value={settings.nps_delay_days}
              onChange={(e) => setSettings((s) => ({ ...s, nps_delay_days: Number(e.target.value) || 3 }))}
              className="h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12.5px] text-[var(--crm-text)]"
            />
            <input
              type="url"
              placeholder="Link de avaliação do Google"
              value={settings.nps_google_review_url || ''}
              onChange={(e) => setSettings((s) => ({ ...s, nps_google_review_url: e.target.value }))}
              className="col-span-2 h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12.5px] text-[var(--crm-text)]"
            />
          </div>
        </FintechCard>

        <FintechCard className="p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[14px] font-semibold text-[var(--crm-text)]">Reativação de Base Fria (Win-back)</p>
              <p className="text-[12px] text-[var(--crm-text-muted)]">Retoma leads frios após 30 ou 60 dias com mensagem leve.</p>
            </div>
            <ToggleSwitch
              checked={settings.winback_enabled}
              onChange={(v) => setSettings((s) => ({ ...s, winback_enabled: v }))}
              label="Ativar win-back"
            />
          </div>
          <select
            value={settings.winback_days}
            onChange={(e) => setSettings((s) => ({ ...s, winback_days: Number(e.target.value) }))}
            className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12.5px] text-[var(--crm-text)]"
          >
            <option value={30}>Reativar após 30 dias sem contato</option>
            <option value={60}>Reativar após 60 dias sem contato</option>
            <option value={90}>Reativar após 90 dias sem contato</option>
          </select>
        </FintechCard>

        <FintechCard className="p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[14px] font-semibold text-[var(--crm-text)] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-blue-500" />
                Meta Conversions API (CAPI server-side)
              </p>
              <p className="text-[12px] text-[var(--crm-text-muted)]">Token armazenado apenas no servidor. Hash SHA-256 automático.</p>
            </div>
            <ToggleSwitch
              checked={settings.meta_capi_enabled}
              onChange={(v) => setSettings((s) => ({ ...s, meta_capi_enabled: v }))}
              label="Ativar Meta CAPI"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              placeholder="Pixel ID"
              value={settings.meta_capi_pixel_id || ''}
              onChange={(e) => setSettings((s) => ({ ...s, meta_capi_pixel_id: e.target.value }))}
              className="h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12.5px] text-[var(--crm-text)]"
            />
            <input
              type="password"
              autoComplete="new-password"
              placeholder={settings.has_meta_capi_token ? 'Token salvo (digite para trocar)' : 'Access Token CAPI'}
              value={settings.meta_capi_access_token || ''}
              onChange={(e) => setSettings((s) => ({ ...s, meta_capi_access_token: e.target.value }))}
              className="h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12.5px] text-[var(--crm-text)]"
            />
          </div>
        </FintechCard>
      </div>
    </div>
  )
}
