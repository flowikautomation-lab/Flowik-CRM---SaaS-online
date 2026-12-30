import React, { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Calendar, CheckCircle2, Clock, Loader2, Sparkles, X } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'

interface FreeSlot {
  startIso: string
  endIso: string
  dateKey: string
  dayLabel: string
  timeLabel: string
  fullLabel: string
}

const ROLE_OPTIONS = ['Dono / CEO', 'Diretor Comercial', 'Gerente', 'Marketing', 'Outro']
const NICHE_OPTIONS = [
  'Clínica / Saúde',
  'Imobiliária',
  'Infoproduto / Educação',
  'E-commerce',
  'Agência / Serviços',
  'Outro',
]

export function FreeAdvisoryPromoModal({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const { user, profile } = useAuth()
  const [step, setStep] = useState<'promo' | 'booking' | 'confirmed'>('promo')
  const [slotsLoading, setSlotsLoading] = useState(false)
  const [slots, setSlots] = useState<FreeSlot[]>([])
  const [slotsError, setSlotsError] = useState<string | null>(null)
  const [selectedDateKey, setSelectedDateKey] = useState('')
  const [selectedSlotIso, setSelectedSlotIso] = useState('')

  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [companyName, setCompanyName] = useState('')
  const [role, setRole] = useState(ROLE_OPTIONS[0])
  const [niche, setNiche] = useState(NICHE_OPTIONS[0])
  const [painPoint, setPainPoint] = useState(
    'Quero conhecer o Flowik CRM de ponta a ponta e configurar minha operação com IA'
  )
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [confirmedInfo, setConfirmedInfo] = useState<{ label: string; message: string } | null>(
    null
  )

  useEffect(() => {
    if (!open) return
    setStep('promo')
    setName((prev) => prev || profile?.nome || (user?.user_metadata?.full_name as string) || '')
    setEmail((prev) => prev || user?.email || '')
  }, [open, profile?.nome, user?.email, user?.user_metadata])

  useEffect(() => {
    if (!open || step !== 'booking') return
    let cancelled = false
    setSlotsLoading(true)
    setSlotsError(null)
    fetch('/api/public/demo-booking', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data: { slots?: FreeSlot[]; error?: string }) => {
        if (cancelled) return
        const list = Array.isArray(data.slots) ? data.slots : []
        setSlots(list)
        if (list.length > 0) {
          setSelectedDateKey((prev) =>
            prev && list.some((s) => s.dateKey === prev) ? prev : list[0].dateKey
          )
          setSelectedSlotIso((prev) =>
            prev && list.some((s) => s.startIso === prev) ? prev : list[0].startIso
          )
        } else if (data.error) {
          setSlotsError(data.error)
        }
      })
      .catch(() => {
        if (!cancelled) setSlotsError('Não foi possível carregar horários disponíveis.')
      })
      .finally(() => {
        if (!cancelled) setSlotsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [open, step])

  const groupedDates = useMemo(() => {
    const map = new Map<string, { dateKey: string; dayLabel: string; slots: FreeSlot[] }>()
    for (const slot of slots) {
      if (!map.has(slot.dateKey)) {
        map.set(slot.dateKey, { dateKey: slot.dateKey, dayLabel: slot.dayLabel, slots: [] })
      }
      map.get(slot.dateKey)!.slots.push(slot)
    }
    return Array.from(map.values())
  }, [slots])

  const activeDaySlots = useMemo(
    () => groupedDates.find((g) => g.dateKey === selectedDateKey)?.slots ?? [],
    [groupedDates, selectedDateKey]
  )

  const handleDismiss = () => {
    try {
      localStorage.setItem(
        `flowik:advisory-promo-seen:${user?.id || 'anonymous'}`,
        new Date().toISOString()
      )
    } catch {
      // ignore storage errors
    }
    void fetch('/api/onboarding/advisory-promo', { method: 'POST', credentials: 'include' }).catch(
      () => undefined
    )
    onClose()
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitError(null)
    if (!selectedSlotIso) {
      setSubmitError('Selecione uma data e horário disponível.')
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/public/demo-booking', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim(),
          companyName: companyName.trim(),
          role,
          niche,
          painPoint: painPoint.trim(),
          scheduledStart: selectedSlotIso,
          source: 'crm_advisory_promo',
        }),
      })
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        error?: string
        scheduledLabel?: string
        message?: string
      }
      if (!res.ok || !data.ok) {
        setSubmitError(data.error || 'Não foi possível confirmar sua assessoria.')
        return
      }
      try {
        localStorage.setItem(
          `flowik:advisory-promo-seen:${user?.id || 'anonymous'}`,
          new Date().toISOString()
        )
      } catch {
        // ignore storage errors
      }
      void fetch('/api/onboarding/advisory-promo', { method: 'POST', credentials: 'include' }).catch(
        () => undefined
      )
      setConfirmedInfo({
        label: data.scheduledLabel || '',
        message:
          data.message ||
          'Um dos nossos assessores de atendimento entrará em contato pelo WhatsApp em até 12h.',
      })
      setStep('confirmed')
    } catch {
      setSubmitError('Erro de conexão ao agendar. Tente novamente.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/55 backdrop-blur-md p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl bg-white dark:bg-[#111118] text-zinc-900 dark:text-zinc-100 shadow-[0_32px_90px_rgba(0,0,0,0.45)] border border-zinc-200 dark:border-white/10"
          >
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Fechar aviso de assessoria gratuita"
              className="absolute top-4 right-4 z-10 p-2 rounded-full bg-white/80 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 text-zinc-600 dark:text-zinc-300 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            {step === 'promo' && (
              <div>
                <div className="relative bg-gradient-to-br from-blue-50 via-violet-50 to-indigo-100 dark:from-violet-950/60 dark:via-indigo-950/40 dark:to-blue-950/50 px-6 pt-8 pb-4 text-center overflow-hidden">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-white/90 dark:bg-white/10 px-3 py-1 text-[11px] font-semibold text-violet-700 dark:text-violet-300 shadow-sm mb-3">
                    <Sparkles className="w-3.5 h-3.5" />
                    Presente de boas-vindas exclusivo
                  </div>
                  <img
                    src="/images/flowy/flowy-welcome.png"
                    alt="Flowy AI"
                    className="w-32 h-32 mx-auto object-contain drop-shadow-[0_12px_24px_rgba(124,58,237,0.28)]"
                  />
                </div>

                <div className="px-6 sm:px-8 pb-7 pt-5 text-center space-y-5">
                  <div className="space-y-2">
                    <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
                      Bem-vindo ao Flowik CRM!
                    </h2>
                    <p className="text-sm sm:text-base font-semibold text-blue-600 dark:text-violet-400">
                      Você ganhou uma Assessoria Gratuita 1:1 para conhecer o CRM de ponta a ponta.
                    </p>
                  </div>

                  <div className="rounded-2xl border border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-white/[0.03] px-5 py-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs sm:text-sm font-medium text-zinc-700 dark:text-zinc-200">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" />
                      1. Atendimento individual com especialista
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" />
                      2. Configuração guiada de IA e WhatsApp
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" />
                      3. Estratégia para seu funil de vendas
                    </span>
                  </div>

                  <div className="space-y-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setStep('booking')}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold py-3.5 px-6 text-sm shadow-lg shadow-blue-600/20 transition-colors cursor-pointer"
                    >
                      <Calendar className="w-4 h-4" />
                      Agendar Assessoria Gratuita
                    </button>
                    <button
                      type="button"
                      onClick={handleDismiss}
                      className="text-xs font-medium text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200 transition-colors cursor-pointer"
                    >
                      Explorar agora
                    </button>
                  </div>
                </div>
              </div>
            )}

            {step === 'booking' && (
              <form onSubmit={handleSubmit} className="p-6 sm:p-7 space-y-4">
                <div className="flex items-center gap-3 pr-8">
                  <img
                    src="/images/flowy/flowy-assistant.png"
                    alt="Flowy AI"
                    className="w-12 h-12 object-contain shrink-0"
                  />
                  <div>
                    <h3 className="text-base font-bold text-zinc-900 dark:text-white">
                      Escolha o melhor horário com o Flowy
                    </h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Horários sincronizados em tempo real com nossa agenda.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Seu nome *
                    </span>
                    <input
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full rounded-xl border border-zinc-300 dark:border-white/15 bg-white dark:bg-white/[0.05] px-3 py-2 text-xs focus:outline-none focus:border-blue-600"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      WhatsApp *
                    </span>
                    <input
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="(41) 99999-9999"
                      className="w-full rounded-xl border border-zinc-300 dark:border-white/15 bg-white dark:bg-white/[0.05] px-3 py-2 text-xs focus:outline-none focus:border-blue-600"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Empresa *
                    </span>
                    <input
                      required
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      className="w-full rounded-xl border border-zinc-300 dark:border-white/15 bg-white dark:bg-white/[0.05] px-3 py-2 text-xs focus:outline-none focus:border-blue-600"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      E-mail
                    </span>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full rounded-xl border border-zinc-300 dark:border-white/15 bg-white dark:bg-white/[0.05] px-3 py-2 text-xs focus:outline-none focus:border-blue-600"
                    />
                  </label>
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Função
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {ROLE_OPTIONS.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setRole(opt)}
                        className={`rounded-full px-2.5 py-1 text-[11px] border cursor-pointer ${
                          role === opt
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-zinc-50 dark:bg-white/5 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-white/10'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Nicho
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {NICHE_OPTIONS.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setNiche(opt)}
                        className={`rounded-full px-2.5 py-1 text-[11px] border cursor-pointer ${
                          niche === opt
                            ? 'bg-violet-600 text-white border-violet-600'
                            : 'bg-zinc-50 dark:bg-white/5 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-white/10'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    O que você quer priorizar na reunião?
                  </span>
                  <textarea
                    required
                    rows={2}
                    value={painPoint}
                    onChange={(e) => setPainPoint(e.target.value)}
                    className="w-full rounded-xl border border-zinc-300 dark:border-white/15 bg-white dark:bg-white/[0.05] px-3 py-2 text-xs focus:outline-none focus:border-blue-600"
                  />
                </label>

                <div className="rounded-2xl border border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-white/[0.03] p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-blue-600" />
                      Data e horário (BRT)
                    </span>
                    {slotsLoading && <Loader2 className="w-3.5 h-3.5 animate-spin text-zinc-400" />}
                  </div>
                  {slotsError && <p className="text-xs text-rose-600">{slotsError}</p>}
                  {groupedDates.length > 0 && (
                    <>
                      <div className="flex gap-1.5 overflow-x-auto pb-1">
                        {groupedDates.map((group) => (
                          <button
                            key={group.dateKey}
                            type="button"
                            onClick={() => {
                              setSelectedDateKey(group.dateKey)
                              if (group.slots[0]) setSelectedSlotIso(group.slots[0].startIso)
                            }}
                            className={`shrink-0 rounded-lg px-2.5 py-1.5 text-[11px] font-medium border cursor-pointer ${
                              selectedDateKey === group.dateKey
                                ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 border-transparent'
                                : 'bg-white dark:bg-white/5 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-white/10'
                            }`}
                          >
                            {group.dayLabel}
                          </button>
                        ))}
                      </div>
                      <div className="grid grid-cols-4 sm:grid-cols-5 gap-1.5">
                        {activeDaySlots.map((slot) => (
                          <button
                            key={slot.startIso}
                            type="button"
                            onClick={() => setSelectedSlotIso(slot.startIso)}
                            className={`rounded-lg py-1.5 text-[11px] font-medium border cursor-pointer ${
                              selectedSlotIso === slot.startIso
                                ? 'bg-blue-600 text-white border-blue-600'
                                : 'bg-white dark:bg-white/5 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-white/10'
                            }`}
                          >
                            {slot.timeLabel}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>

                {submitError && (
                  <p className="rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 px-3 py-2 text-xs text-rose-700 dark:text-rose-200">
                    {submitError}
                  </p>
                )}

                <div className="flex items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setStep('promo')}
                    className="text-xs font-medium text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
                  >
                    Voltar
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || !selectedSlotIso}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 px-5 py-2.5 text-xs font-semibold text-white cursor-pointer"
                  >
                    {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Confirmar agendamento
                  </button>
                </div>
              </form>
            )}

            {step === 'confirmed' && confirmedInfo && (
              <div className="p-8 text-center space-y-4">
                <img
                  src="/images/flowy/flowy-success.png"
                  alt="Assessoria agendada"
                  className="w-28 h-28 mx-auto object-contain"
                />
                <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 dark:bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Assessoria confirmada
                </div>
                <h3 className="text-xl font-bold text-zinc-900 dark:text-white">
                  Nos vemos em breve!
                </h3>
                {confirmedInfo.label && (
                  <p className="text-xs font-semibold text-blue-600 dark:text-violet-400">
                    {confirmedInfo.label}
                  </p>
                )}
                <p className="text-sm text-zinc-600 dark:text-zinc-300 max-w-md mx-auto">
                  {confirmedInfo.message}
                </p>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 px-6 py-2.5 text-xs font-semibold cursor-pointer"
                >
                  Começar a usar o CRM
                </button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
