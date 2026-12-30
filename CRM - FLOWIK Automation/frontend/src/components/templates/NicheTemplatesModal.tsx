import { useState } from 'react'
import { Building2, Car, Check, Loader2, Rocket, Scale, Smile, Sparkles, X } from 'lucide-react'
import { toast } from 'sonner'
import { FintechButton } from '@/components/ui/fintech'

interface NicheTemplatesModalProps {
  open: boolean
  tenantId: string | null | undefined
  onClose: () => void
  onApplied?: () => void
}

const NICHES = [
  { id: 'odonto', title: 'Clínica Odontológica', desc: 'Triagem de dor/estética, agenda de avaliação e follow-up 24h/48h.', icon: Smile, color: 'text-sky-500 bg-sky-500/10' },
  { id: 'imobiliaria', title: 'Imobiliária & Corretores', desc: 'Qualificação morar/investir, faixa de valor e convite para visita.', icon: Building2, color: 'text-blue-500 bg-blue-500/10' },
  { id: 'estetica', title: 'Clínica de Estética', desc: 'Abordagem leve, protocolo personalizado e lembrete de horários.', icon: Sparkles, color: 'text-pink-500 bg-pink-500/10' },
  { id: 'infoprodutor', title: 'Infoprodutor & Lançamento', desc: 'Quebra de objeções, garantia, checkout pendente e call.', icon: Rocket, color: 'text-indigo-500 bg-indigo-500/10' },
  { id: 'oficina', title: 'Oficina & Estética Auto', desc: 'Coleta modelo/ano, pré-orçamento e agendamento no box.', icon: Car, color: 'text-orange-500 bg-orange-500/10' },
  { id: 'advocacia', title: 'Escritório de Advocacia', desc: 'Triagem sigilosa por área, urgência/prazo e consulta.', icon: Scale, color: 'text-slate-500 bg-slate-500/10' },
] as const

export function NicheTemplatesModal({ open, tenantId, onClose, onApplied }: NicheTemplatesModalProps) {
  const [applyingId, setApplyingId] = useState<string | null>(null)
  const [appliedId, setAppliedId] = useState<string | null>(null)

  if (!open) return null

  const applyTemplate = async (niche: (typeof NICHES)[number]['id'], title: string) => {
    if (!tenantId || applyingId) return
    setApplyingId(niche)
    try {
      const res = await fetch('/api/templates/apply', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenantId, niche }),
      })
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; createdFunnels?: number }
      if (!res.ok || !json.ok) {
        toast.error(json.error || 'Erro ao aplicar template.')
        return
      }
      setAppliedId(niche)
      toast.success(`Template "${title}" instalado! Prompt da IA, estágios, funis e follow-up 24h/48h prontos.`)
      onApplied?.()
    } catch {
      toast.error('Erro de conexão ao aplicar template.')
    } finally {
      setApplyingId(null)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Templates prontos por nicho"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[var(--crm-border)] flex items-center justify-between gap-3">
          <div>
            <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
              Templates prontos por nicho (1 clique)
            </h2>
            <p className="text-[12px] text-[var(--crm-text-muted)]">
              Configura prompt da IA comercial, etapas do funil, sequências de disparo rápido e follow-ups 24h/48h.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[70vh] overflow-y-auto">
          {NICHES.map((n) => {
            const Icon = n.icon
            const isApplying = applyingId === n.id
            const isDone = appliedId === n.id
            return (
              <div
                key={n.id}
                className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/50 p-4 flex flex-col justify-between gap-3"
              >
                <div className="flex items-start gap-3">
                  <span className={`w-9 h-9 rounded-lg inline-flex items-center justify-center shrink-0 ${n.color}`}>
                    <Icon className="w-4 h-4" />
                  </span>
                  <div>
                    <p className="text-[14px] font-semibold text-[var(--crm-text)]">{n.title}</p>
                    <p className="text-[12px] text-[var(--crm-text-muted)] mt-0.5">{n.desc}</p>
                  </div>
                </div>
                <FintechButton
                  type="button"
                  size="sm"
                  variant={isDone ? 'secondary' : 'contrast'}
                  disabled={Boolean(applyingId)}
                  onClick={() => void applyTemplate(n.id, n.title)}
                >
                  {isApplying ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : isDone ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                  ) : null}
                  <span>{isDone ? 'Instalado' : 'Instalar em 1 clique'}</span>
                </FintechButton>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
