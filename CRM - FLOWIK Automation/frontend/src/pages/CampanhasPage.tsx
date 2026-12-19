import { useState, useEffect } from 'react'
import { useTenant } from '@/contexts/TenantContext'
import { supabase } from '@/lib/supabase'
import { toast } from 'sonner'
import { Megaphone, Mail, Smartphone, CalendarClock, Plus, Loader2 } from 'lucide-react'

interface CampaignActivity {
  id: string
  activity_type: string
  description: string
  created_at: string
}

export function CampanhasPage() {
  const { currentTenant } = useTenant()
  const [campaigns, setCampaigns] = useState<CampaignActivity[]>([])
  const [channel, setChannel] = useState<'email' | 'sms' | 'followup'>('email')
  const [nome, setNome] = useState('')
  const [mensagem, setMensagem] = useState('')
  const [saving, setSaving] = useState(false)

  const loadCampaigns = async () => {
    if (!currentTenant?.organization_id) return
    const { data } = await (supabase as unknown as {
      from: (t: string) => {
        select: (s: string) => {
          eq: (c: string, v: string) => {
            in: (c: string, vals: string[]) => {
              order: (c: string, o: { ascending: boolean }) => Promise<{ data: CampaignActivity[] | null }>
            }
          }
        }
      }
    })
      .from('activities')
      .select('id, activity_type, description, created_at')
      .eq('organization_id', currentTenant.organization_id)
      .in('activity_type', ['campaign_email', 'campaign_sms', 'campaign_followup'])
      .order('created_at', { ascending: false })

    setCampaigns(data || [])
  }

  useEffect(() => {
    loadCampaigns()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTenant?.organization_id])

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!currentTenant?.organization_id || !nome.trim()) return
    setSaving(true)
    const activityType =
      channel === 'email'
        ? 'campaign_email'
        : channel === 'sms'
        ? 'campaign_sms'
        : 'campaign_followup'

    const { error } = await (supabase as unknown as {
      from: (t: string) => {
        insert: (row: Record<string, unknown>) => Promise<{ error: { message: string } | null }>
      }
    })
      .from('activities')
      .insert({
        organization_id: currentTenant.organization_id,
        activity_type: activityType,
        description: `[${nome.trim()}] ${mensagem.trim()}`,
      })

    if (error) {
      toast.error(error.message)
    } else {
      toast.success('Campanha registrada no workspace!')
      setNome('')
      setMensagem('')
      await loadCampaigns()
    }
    setSaving(false)
  }

  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-white">
          Campanhas e Comunicação Automatizada
        </h1>
        <p className="mt-1 text-xs sm:text-sm text-white/55">
          Campanhas por e-mail (Resend), SMS com consentimento (Twilio), sequências de follow-up e
          recuperação de oportunidades.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form
          onSubmit={handleCreate}
          className="lg:col-span-5 rounded-2xl border border-white/[0.07] bg-[#111217] p-6 space-y-4 self-start"
        >
          <h2 className="text-sm font-medium text-white flex items-center gap-2">
            <Plus className="w-4 h-4 text-[#2563EB]" />
            <span>Nova Sequência / Campanha</span>
          </h2>

          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'email', label: 'E-mail', icon: Mail },
              { id: 'sms', label: 'SMS', icon: Smartphone },
              { id: 'followup', label: 'Follow-up', icon: CalendarClock },
            ].map((item) => {
              const Icon = item.icon
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setChannel(item.id as 'email' | 'sms' | 'followup')}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs cursor-pointer transition-colors ${
                    channel === item.id
                      ? 'border-[#2563EB] bg-[#2563EB]/15 text-white'
                      : 'border-white/[0.08] bg-[#161820] text-white/60 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              )
            })}
          </div>

          <div>
            <label className="block text-xs font-mono text-white/55 mb-1.5">Nome da Campanha</label>
            <input
              required
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex: Recuperação de Leads Qualificados"
              className="w-full rounded-xl border border-white/[0.08] bg-[#090A0F] px-3.5 py-2.5 text-sm text-white focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-mono text-white/55 mb-1.5">
              Mensagem / Regra de Disparo
            </label>
            <textarea
              required
              rows={3}
              value={mensagem}
              onChange={(e) => setMensagem(e.target.value)}
              placeholder="Ex: Enviar follow-up automático 24h após qualificação sem resposta..."
              className="w-full rounded-xl border border-white/[0.08] bg-[#090A0F] px-3.5 py-2.5 text-sm text-white focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] py-2.5 text-sm font-semibold text-white cursor-pointer"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>Salvar Campanha</span>
          </button>
        </form>

        <div className="lg:col-span-7 rounded-2xl border border-white/[0.07] bg-[#111217] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium text-white">Campanhas &amp; Jornadas Ativas</h2>
            <Megaphone className="w-4 h-4 text-[#2563EB]" />
          </div>

          {campaigns.length === 0 ? (
            <p className="py-12 text-center text-xs text-white/50">
              Nenhuma campanha registrada ainda. Crie sua primeira jornada automatizada ao lado.
            </p>
          ) : (
            <div className="space-y-3">
              {campaigns.map((c) => (
                <div
                  key={c.id}
                  className="rounded-xl border border-white/[0.06] bg-[#161820] p-4 flex items-start justify-between gap-4"
                >
                  <div>
                    <span className="text-[10px] font-mono uppercase text-[#A4ABB8]">
                      {c.activity_type.replace('campaign_', '')}
                    </span>
                    <p className="mt-1 text-sm text-white/90">{c.description}</p>
                  </div>
                  <span className="text-[11px] font-mono text-white/40 shrink-0">
                    {new Date(c.created_at).toLocaleDateString('pt-BR')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
