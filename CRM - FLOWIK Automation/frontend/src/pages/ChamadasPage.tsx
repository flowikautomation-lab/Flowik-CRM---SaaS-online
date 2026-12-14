import { useState, useEffect } from 'react'
import { useTenant } from '@/contexts/TenantContext'
import { supabase } from '@/lib/supabase'
import {
  PhoneCall,
  PhoneIncoming,
  PhoneOutgoing,
  Clock,
  FileText,
  UserCheck,
  Sparkles,
} from 'lucide-react'

interface CallActivityRow {
  id: string
  activity_type: string
  description: string
  created_at: string
}

export function ChamadasPage() {
  const { currentTenant } = useTenant()
  const [calls, setCalls] = useState<CallActivityRow[]>([])
  const [filter, setFilter] = useState<'all' | 'inbound' | 'outbound'>('all')
  const [selected, setSelected] = useState<CallActivityRow | null>(null)

  useEffect(() => {
    if (!currentTenant?.organization_id) return
    ;(supabase as unknown as {
      from: (t: string) => {
        select: (s: string) => {
          eq: (c: string, v: string) => {
            in: (c: string, vals: string[]) => {
              order: (c: string, o: { ascending: boolean }) => Promise<{ data: CallActivityRow[] | null }>
            }
          }
        }
      }
    })
      .from('activities')
      .select('id, activity_type, description, created_at')
      .eq('organization_id', currentTenant.organization_id)
      .in('activity_type', ['call', 'ai_voice_inbound', 'ai_voice_outbound'])
      .order('created_at', { ascending: false })
      .then(({ data }) => {
        setCalls(data || [])
        if (data?.length) setSelected(data[0])
      })
  }, [currentTenant?.organization_id])

  const filtered = calls.filter((c) => {
    if (filter === 'inbound') return c.activity_type === 'ai_voice_inbound'
    if (filter === 'outbound') return c.activity_type === 'ai_voice_outbound'
    return true
  })

  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Atendimento Telefônico com IA
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-white/55">
            Chamadas recebidas e realizadas por agentes de voz IA (Vapi / Twilio), transcrições e
            transferência humana.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-white/[0.08] bg-[#121319] p-1 self-start">
          {[
            { id: 'all', label: 'Todas' },
            { id: 'inbound', label: 'Recebidas' },
            { id: 'outbound', label: 'Realizadas' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id as 'all' | 'inbound' | 'outbound')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                filter === t.id ? 'bg-[#246BFF] text-white' : 'text-white/55 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Top Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-white/[0.07] bg-[#111217] p-5 flex items-start justify-between">
          <div>
            <p className="text-xs text-white/50">Total de Ligações Registradas</p>
            <p className="mt-2 text-3xl font-semibold text-white tabular-nums">{calls.length}</p>
          </div>
          <PhoneCall className="w-4 h-4 text-[#246BFF]" />
        </div>
        <div className="rounded-2xl border border-white/[0.07] bg-[#111217] p-5 flex items-start justify-between">
          <div>
            <p className="text-xs text-white/50">Agente de Voz IA</p>
            <p className="mt-2 text-lg font-medium text-white">Vapi + Twilio</p>
            <p className="text-[11px] font-mono text-white/40 mt-1">
              Transcrição e resumo automáticos
            </p>
          </div>
          <Sparkles className="w-4 h-4 text-emerald-400" />
        </div>
        <div className="rounded-2xl border border-white/[0.07] bg-[#111217] p-5 flex items-start justify-between">
          <div>
            <p className="text-xs text-white/50">Transferência Humana</p>
            <p className="mt-2 text-lg font-medium text-white">Híbrida em tempo real</p>
            <p className="text-[11px] font-mono text-white/40 mt-1">
              Escalonamento por intenção detectada
            </p>
          </div>
          <UserCheck className="w-4 h-4 text-[#38BDF8]" />
        </div>
      </div>

      {/* Call List + Transcript/Summary Detail */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 rounded-2xl border border-white/[0.07] bg-[#111217] p-4 space-y-2.5">
          <p className="text-xs font-mono uppercase tracking-wider text-white/40 px-2">
            Histórico de Ligações
          </p>
          {filtered.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <PhoneCall className="w-6 h-6 text-white/25 mx-auto" />
              <p className="text-xs text-white/50">
                Nenhuma ligação registrada ainda. Conecte Twilio/Vapi em Conexões para iniciar
                chamadas com IA.
              </p>
            </div>
          ) : (
            filtered.map((call) => {
              const isSelected = selected?.id === call.id
              return (
                <button
                  key={call.id}
                  type="button"
                  onClick={() => setSelected(call)}
                  className={`w-full text-left rounded-xl border p-3.5 transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-[#246BFF]/50 bg-[#171923]'
                      : 'border-white/[0.06] bg-[#14161D] hover:border-white/15'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[#9ec0ff]">
                      {call.activity_type === 'ai_voice_outbound' ? (
                        <PhoneOutgoing className="w-3.5 h-3.5" />
                      ) : (
                        <PhoneIncoming className="w-3.5 h-3.5" />
                      )}
                      {call.activity_type}
                    </span>
                    <span className="text-white/40 font-mono flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {new Date(call.created_at).toLocaleDateString('pt-BR')}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-white/80 line-clamp-2">{call.description}</p>
                </button>
              )
            })
          )}
        </div>

        <div className="lg:col-span-7 rounded-2xl border border-white/[0.07] bg-[#111217] p-6 space-y-4">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-white/45 pb-3 border-b border-white/[0.06]">
            <FileText className="w-4 h-4 text-[#246BFF]" />
            <span>Transcrição &amp; Resumo Inteligente</span>
          </div>
          {selected ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-white/[0.06] bg-[#161820] p-4">
                <p className="text-[11px] font-mono text-[#9ec0ff] uppercase mb-1">
                  Resumo da Ligação
                </p>
                <p className="text-sm text-white/85 leading-relaxed">{selected.description}</p>
              </div>
              <p className="text-xs text-white/45 font-mono">
                Registrado em {new Date(selected.created_at).toLocaleString('pt-BR')}
              </p>
            </div>
          ) : (
            <div className="py-16 text-center text-xs text-white/45">
              Selecione uma ligação ao lado para visualizar resumo, intenção e transcrição.
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
