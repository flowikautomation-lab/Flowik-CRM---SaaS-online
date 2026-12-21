import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useTenant } from '@/contexts/TenantContext'
import type { Json } from '@/types/database'
import { toast } from 'sonner'
import {
  ErrorStateCard,
  FintechButton,
  FintechCard,
  PageHeader,
  SkeletonBlock,
  ToggleSwitch,
} from '@/components/ui/fintech'
import { Eye, Plus, Save, Trash2 } from 'lucide-react'

interface DaySchedule {
  day: number
  key: string
  label: string
  enabled: boolean
  start: string
  end: string
}

interface HolidayItem {
  date: string
  label: string
}

const DEFAULT_SCHEDULE: DaySchedule[] = [
  { day: 1, key: 'seg', label: 'Segunda-feira', enabled: true, start: '09:00', end: '18:00' },
  { day: 2, key: 'ter', label: 'Terça-feira', enabled: true, start: '09:00', end: '18:00' },
  { day: 3, key: 'qua', label: 'Quarta-feira', enabled: true, start: '09:00', end: '18:00' },
  { day: 4, key: 'qui', label: 'Quinta-feira', enabled: true, start: '09:00', end: '18:00' },
  { day: 5, key: 'sex', label: 'Sexta-feira', enabled: true, start: '09:00', end: '18:00' },
  { day: 6, key: 'sab', label: 'Sábado', enabled: false, start: '09:00', end: '13:00' },
  { day: 0, key: 'dom', label: 'Domingo', enabled: false, start: '09:00', end: '13:00' },
]

const DEFAULT_OUT_OF_HOURS =
  'Olá! Nosso atendimento humano funciona em horário comercial. Nossa IA já está analisando sua mensagem para te ajudar agora mesmo.'

const TIMEZONES = [
  'America/Sao_Paulo',
  'America/Manaus',
  'America/Fortaleza',
  'America/Cuiaba',
  'America/Lisbon',
  'UTC',
]

function HorariosSkeleton() {
  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-5" aria-busy="true" aria-label="Carregando horários">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <SkeletonBlock className="h-[31px] w-40" />
          <SkeletonBlock className="h-[20px] w-80" />
        </div>
        <SkeletonBlock className="h-10 w-36 rounded-lg" />
      </div>
      <SkeletonBlock className="h-[420px] rounded-2xl" />
      <SkeletonBlock className="h-[200px] rounded-2xl" />
    </div>
  )
}

export function HorariosPage() {
  const { currentTenant, canManageWorkspace } = useTenant()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [timezone, setTimezone] = useState('America/Sao_Paulo')
  const [schedule, setSchedule] = useState<DaySchedule[]>(DEFAULT_SCHEDULE)
  const [outOfHoursMessage, setOutOfHoursMessage] = useState(DEFAULT_OUT_OF_HOURS)
  const [aiHandlesOut, setAiHandlesOut] = useState(true)
  const [holidays, setHolidays] = useState<HolidayItem[]>([])
  const [holidayDate, setHolidayDate] = useState('')
  const [holidayLabel, setHolidayLabel] = useState('')

  const loadData = useCallback(async () => {
    if (!currentTenant) return
    setLoading(true)
    setError(null)
    try {
      const { data, error: qErr } = await supabase
        .from('business_hours')
        .select('*')
        .eq('tenant_id', currentTenant.id)
        .maybeSingle()
      if (qErr) throw qErr
      if (data) {
        setTimezone(data.timezone || 'America/Sao_Paulo')
        if (Array.isArray(data.schedule) && data.schedule.length > 0) {
          setSchedule(data.schedule as unknown as DaySchedule[])
        }
        setOutOfHoursMessage(data.out_of_hours_message || DEFAULT_OUT_OF_HOURS)
        setAiHandlesOut(Boolean(data.ai_handles_out_of_hours))
        if (Array.isArray(data.holidays)) {
          setHolidays(data.holidays as unknown as HolidayItem[])
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar horários.')
    } finally {
      setLoading(false)
    }
  }, [currentTenant])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const updateDay = (key: string, patch: Partial<DaySchedule>) => {
    setSchedule((prev) => prev.map((d) => (d.key === key ? { ...d, ...patch } : d)))
  }

  const handleAddHoliday = () => {
    if (!holidayDate || !holidayLabel.trim()) return
    if (holidays.some((h) => h.date === holidayDate)) {
      toast.error('Esta data já está cadastrada.')
      return
    }
    setHolidays((prev) =>
      [...prev, { date: holidayDate, label: holidayLabel.trim() }].sort((a, b) =>
        a.date.localeCompare(b.date)
      )
    )
    setHolidayDate('')
    setHolidayLabel('')
  }

  const handleSave = async () => {
    if (!currentTenant || !canManageWorkspace) return
    setSaving(true)
    try {
      const { error: uErr } = await supabase.from('business_hours').upsert(
        {
          tenant_id: currentTenant.id,
          timezone,
          schedule: schedule as unknown as NonNullable<Json>,
          out_of_hours_message: outOfHoursMessage.trim() || DEFAULT_OUT_OF_HOURS,
          ai_handles_out_of_hours: aiHandlesOut,
          holidays: holidays as unknown as NonNullable<Json>,
        },
        { onConflict: 'tenant_id' }
      )
      if (uErr) throw uErr
      toast.success('Horários de atendimento salvos.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar horários.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <HorariosSkeleton />

  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-5">
      <PageHeader
        title="Horários"
        subtitle="Defina quando a equipe atende e como a IA responde fora do expediente"
        actions={
          canManageWorkspace ? (
            <FintechButton variant="contrast" loading={saving} onClick={() => void handleSave()}>
              <Save className="w-4 h-4" />
              <span>Salvar horários</span>
            </FintechButton>
          ) : undefined
        }
      />

      {!canManageWorkspace && (
        <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] px-4 py-3 flex items-center gap-2.5 text-[13px] text-[var(--crm-text-muted)]">
          <Eye className="w-4 h-4 shrink-0" />
          <span>Modo visualização — somente Owner e Admin podem alterar os horários de atendimento.</span>
        </div>
      )}

      {error ? (
        <ErrorStateCard description={error} onRetry={() => void loadData()} />
      ) : (
        <div className="space-y-5 max-w-4xl">
          <FintechCard className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
                  Grade semanal de atendimento
                </h2>
                <p className="text-[13px] text-[var(--crm-text-muted)]">
                  Configure os dias úteis e horários em que sua equipe humana está disponível.
                </p>
              </div>
              <select
                value={timezone}
                disabled={!canManageWorkspace}
                onChange={(e) => setTimezone(e.target.value)}
                aria-label="Fuso horário"
                className="h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
              >
                {TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>

            <div className="divide-y divide-[var(--crm-border)]">
              {schedule.map((d) => (
                <div
                  key={d.key}
                  className="py-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-[180px]">
                    <ToggleSwitch
                      checked={d.enabled}
                      disabled={!canManageWorkspace}
                      onChange={(v) => updateDay(d.key, { enabled: v })}
                      label={d.label}
                    />
                    <span
                      className={`text-[14px] font-medium ${
                        d.enabled ? 'text-[var(--crm-text)]' : 'text-[var(--crm-text-subtle)]'
                      }`}
                    >
                      {d.label}
                    </span>
                  </div>

                  {d.enabled ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="time"
                        value={d.start}
                        disabled={!canManageWorkspace}
                        onChange={(e) => updateDay(d.key, { start: e.target.value })}
                        className="h-9 px-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)] tabular-nums"
                      />
                      <span className="text-[12px] text-[var(--crm-text-subtle)]">até</span>
                      <input
                        type="time"
                        value={d.end}
                        disabled={!canManageWorkspace}
                        onChange={(e) => updateDay(d.key, { end: e.target.value })}
                        className="h-9 px-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)] tabular-nums"
                      />
                    </div>
                  ) : (
                    <span className="text-[13px] text-[var(--crm-text-subtle)]">Fechado</span>
                  )}
                </div>
              ))}
            </div>
          </FintechCard>

          <FintechCard className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div className="space-y-0.5">
                <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
                  Fora do expediente
                </h2>
                <p className="text-[13px] text-[var(--crm-text-muted)]">
                  Deixe a IA atender automaticamente quando a equipe estiver offline.
                </p>
              </div>
              <ToggleSwitch
                checked={aiHandlesOut}
                disabled={!canManageWorkspace}
                onChange={setAiHandlesOut}
                label="IA atende fora do expediente"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[13px] font-medium text-[var(--crm-text)]">
                Mensagem fora do horário
              </label>
              <textarea
                rows={3}
                disabled={!canManageWorkspace}
                value={outOfHoursMessage}
                onChange={(e) => setOutOfHoursMessage(e.target.value)}
                className="w-full p-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] focus:outline-none focus:border-[var(--crm-accent)]"
              />
            </div>
          </FintechCard>

          <FintechCard className="space-y-4">
            <div>
              <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">Feriados</h2>
              <p className="text-[13px] text-[var(--crm-text-muted)]">
                Datas em que o atendimento segue a regra de fora do expediente.
              </p>
            </div>

            {canManageWorkspace && (
              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  type="date"
                  value={holidayDate}
                  onChange={(e) => setHolidayDate(e.target.value)}
                  className="h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
                />
                <input
                  type="text"
                  value={holidayLabel}
                  onChange={(e) => setHolidayLabel(e.target.value)}
                  placeholder="Descrição (ex.: Natal)"
                  className="flex-1 min-w-[200px] h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
                />
                <FintechButton type="button" variant="secondary" size="sm" onClick={handleAddHoliday}>
                  <Plus className="w-3.5 h-3.5" />
                  <span>Adicionar</span>
                </FintechButton>
              </div>
            )}

            {holidays.length === 0 ? (
              <p className="text-[13px] text-[var(--crm-text-subtle)]">Nenhum feriado cadastrado.</p>
            ) : (
              <div className="divide-y divide-[var(--crm-border)]">
                {holidays.map((h) => (
                  <div key={h.date} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="text-[13px] font-medium text-[var(--crm-text)] tabular-nums">
                        {h.date}
                      </span>
                      <span className="text-[13px] text-[var(--crm-text-muted)]">{h.label}</span>
                    </div>
                    {canManageWorkspace && (
                      <button
                        type="button"
                        onClick={() => setHolidays((prev) => prev.filter((x) => x.date !== h.date))}
                        className="p-1.5 rounded-lg text-[var(--crm-danger-text)] hover:bg-[var(--crm-danger-soft)] cursor-pointer"
                        aria-label={`Remover feriado ${h.label}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </FintechCard>
        </div>
      )}
    </div>
  )
}

export default HorariosPage
