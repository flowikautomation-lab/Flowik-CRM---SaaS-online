import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { useTenant } from '@/contexts/TenantContext'
import { BrandLogo } from '@/components/BrandLogo'
import { toast } from 'sonner'
import {
  Loader2,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Sparkles,
  MessageSquare,
  Users,
  GitMerge,
} from 'lucide-react'

const SEGMENTS = [
  'SaaS B2B & Tecnologia',
  'Agência & Serviços',
  'Imobiliário & Construção',
  'Financeiro & Seguros',
  'Saúde & Clínicas',
  'E-commerce & Varejo',
  'Educação & EdTech',
  'Outro',
]

const TEAM_SIZES = ['1–5 membros', '6–15 membros', '16–50 membros', '51+ membros']

export function OnboardingPage() {
  const { currentTenant, refreshTenants, switchTenant } = useTenant()
  const navigate = useNavigate()

  const [step, setStep] = useState<number>(currentTenant?.onboarding_step || 1)
  const [nome, setNome] = useState(currentTenant?.nome || '')
  const [segmento, setSegmento] = useState(currentTenant?.business_segment || '')
  const [teamSize, setTeamSize] = useState(currentTenant?.team_size || '')
  const [canalPrincipal, setCanalPrincipal] = useState('WhatsApp + Web')
  const [metaMensal, setMetaMensal] = useState('')
  const [iaAtiva, setIaAtiva] = useState(currentTenant?.ia_ativa ?? true)
  const [timezone, setTimezone] = useState(currentTenant?.timezone || 'America/Sao_Paulo')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (currentTenant) {
      if (currentTenant.onboarding_completed) {
        navigate('/dashboard', { replace: true })
        return
      }
      if (!nome && currentTenant.nome) setNome(currentTenant.nome)
      if (!segmento && currentTenant.business_segment) setSegmento(currentTenant.business_segment)
      if (!teamSize && currentTenant.team_size) setTeamSize(currentTenant.team_size)
      if (currentTenant.onboarding_step) setStep(currentTenant.onboarding_step)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTenant?.id])

  const saveStep = async (nextStep: number, finalize: boolean) => {
    setLoading(true)
    try {
      let tenantId = currentTenant?.id

      if (!tenantId) {
        const { data: createdId, error: createErr } = await supabase.rpc('create_tenant', {
          p_nome: nome.trim() || 'Minha Organização FLOWIK',
        })
        if (createErr) throw createErr
        tenantId = createdId
      }

      if (tenantId) {
        const updates: Record<string, unknown> = {
          nome: nome.trim() || currentTenant?.nome || 'Minha Organização FLOWIK',
          business_segment: segmento || null,
          team_size: teamSize || null,
          ia_ativa: iaAtiva,
          timezone,
          onboarding_step: Math.min(Math.max(nextStep, 1), 7),
          onboarding_completed: finalize,
          commercial_info: { canalPrincipal, metaMensal },
          crm_preferences: { iaAtiva, timezone },
        }

        const { error: updErr } = await (supabase as unknown as {
          from: (t: string) => {
            update: (u: Record<string, unknown>) => {
              eq: (c: string, v: string) => Promise<{ error: { message: string } | null }>
            }
          }
        })
          .from('tenants')
          .update(updates)
          .eq('id', tenantId)

        if (updErr) throw new Error(updErr.message)

        await refreshTenants()
        switchTenant(tenantId)
      }

      if (finalize) {
        toast.success('Workspace configurado com sucesso!')
        navigate('/dashboard', { replace: true })
      } else {
        setStep(nextStep)
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao salvar progresso.'
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center bg-[#08090D] text-[#F5F5F5] p-4 sm:p-8 relative overflow-hidden">
      <div className="absolute inset-0 flowik-ambient-blue pointer-events-none" />

      <div className="relative w-full max-w-2xl space-y-6">
        <div className="flex items-center justify-between">
          <BrandLogo />
          <span className="text-xs font-mono text-[#9ec0ff] bg-[#246BFF]/10 border border-[#246BFF]/25 px-3 py-1 rounded-full">
            Etapa {step} de 7
          </span>
        </div>

        {/* 7-step progress bar */}
        <div className="grid grid-cols-7 gap-1.5">
          {[1, 2, 3, 4, 5, 6, 7].map((i) => (
            <div
              key={i}
              className={`h-1.5 rounded-full transition-colors ${
                i <= step ? 'bg-[#246BFF]' : 'bg-white/10'
              }`}
            />
          ))}
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#111214] p-7 sm:p-9 shadow-2xl space-y-6">
          {step === 1 && (
            <div className="space-y-4">
              <h1 className="text-2xl font-semibold text-white">1. Nome da empresa</h1>
              <p className="text-sm text-white/60">
                Defina como sua organização aparecerá no workspace FLOWIK CRM.
              </p>
              <input
                type="text"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex: Flowik Comercial Ltda"
                className="w-full rounded-xl border border-white/12 bg-[#08090D] px-4 py-3 text-sm text-white focus:border-[#246BFF] focus:outline-none"
              />
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <h1 className="text-2xl font-semibold text-white">2. Segmento de atuação</h1>
              <p className="text-sm text-white/60">
                Selecione o setor principal da sua operação comercial.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {SEGMENTS.map((seg) => (
                  <button
                    key={seg}
                    type="button"
                    onClick={() => setSegmento(seg)}
                    className={`text-left rounded-xl border px-4 py-3 text-sm transition-colors cursor-pointer ${
                      segmento === seg
                        ? 'border-[#246BFF] bg-[#246BFF]/15 text-white font-medium'
                        : 'border-white/10 bg-[#08090D] text-white/70 hover:border-white/25'
                    }`}
                  >
                    {seg}
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <h1 className="text-2xl font-semibold text-white">3. Tamanho da equipe</h1>
              <p className="text-sm text-white/60">
                Quantos colaboradores irão operar no CRM?
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {TEAM_SIZES.map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setTeamSize(sz)}
                    className={`text-left rounded-xl border px-4 py-3.5 text-sm transition-colors cursor-pointer ${
                      teamSize === sz
                        ? 'border-[#246BFF] bg-[#246BFF]/15 text-white font-medium'
                        : 'border-white/10 bg-[#08090D] text-white/70 hover:border-white/25'
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <h1 className="text-2xl font-semibold text-white">
                4. Informações comerciais básicas
              </h1>
              <p className="text-sm text-white/60">
                Configure seu canal principal de aquisição e objetivo mensal.
              </p>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-mono text-white/55 mb-1.5">
                    Canal Principal
                  </label>
                  <input
                    value={canalPrincipal}
                    onChange={(e) => setCanalPrincipal(e.target.value)}
                    className="w-full rounded-xl border border-white/12 bg-[#08090D] px-4 py-2.5 text-sm text-white focus:border-[#246BFF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-mono text-white/55 mb-1.5">
                    Meta mensal de leads (opcional)
                  </label>
                  <input
                    value={metaMensal}
                    onChange={(e) => setMetaMensal(e.target.value)}
                    placeholder="Ex: 300 leads/mês"
                    className="w-full rounded-xl border border-white/12 bg-[#08090D] px-4 py-2.5 text-sm text-white focus:border-[#246BFF] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-4">
              <h1 className="text-2xl font-semibold text-white">
                5. Preferências iniciais do CRM
              </h1>
              <p className="text-sm text-white/60">
                Ajuste o fuso horário e a ativação da qualificação automática com IA.
              </p>
              <div className="space-y-4">
                <label className="flex items-center justify-between rounded-xl border border-white/10 bg-[#08090D] p-4 cursor-pointer">
                  <div>
                    <p className="text-sm font-medium text-white">Atendimento &amp; Qualificação IA</p>
                    <p className="text-xs text-white/50">
                      Habilita roteadores de IA e triagem automática no Inbox.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={iaAtiva}
                    onChange={(e) => setIaAtiva(e.target.checked)}
                    className="h-4 w-4 accent-[#246BFF]"
                  />
                </label>
                <div>
                  <label className="block text-xs font-mono text-white/55 mb-1.5">Fuso Horário</label>
                  <select
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    className="w-full rounded-xl border border-white/12 bg-[#08090D] px-4 py-2.5 text-sm text-white focus:border-[#246BFF] focus:outline-none"
                  >
                    <option value="America/Sao_Paulo">America/Sao_Paulo (BRT)</option>
                    <option value="America/New_York">America/New_York (EST)</option>
                    <option value="America/Mexico_City">America/Mexico_City (CST)</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {step === 6 && (
            <div className="space-y-4">
              <h1 className="text-2xl font-semibold text-white">
                6. Principais funcionalidades do FLOWIK CRM
              </h1>
              <p className="text-sm text-white/60">
                Conheça os módulos disponíveis no seu workspace:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  {
                    icon: MessageSquare,
                    title: 'Inbox Omnichannel',
                    desc: 'Atendimento em tempo real integrado ao WhatsApp.',
                  },
                  {
                    icon: Users,
                    title: 'Contatos & Pipeline',
                    desc: 'Funil visual arraste-e-solte com estágios personalizáveis.',
                  },
                  {
                    icon: GitMerge,
                    title: 'Roteadores de IA',
                    desc: 'Agentes com base de conhecimento e regras inteligentes.',
                  },
                  {
                    icon: Sparkles,
                    title: 'Agenda & Produtos',
                    desc: 'Agendamentos automáticos e catálogo integrado.',
                  },
                ].map((f) => {
                  const Icon = f.icon
                  return (
                    <div
                      key={f.title}
                      className="rounded-xl border border-white/10 bg-[#08090D] p-4 space-y-1.5"
                    >
                      <Icon className="w-4 h-4 text-[#246BFF]" />
                      <p className="text-sm font-medium text-white">{f.title}</p>
                      <p className="text-xs text-white/55">{f.desc}</p>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {step === 7 && (
            <div className="space-y-4 text-center py-4">
              <div className="mx-auto w-12 h-12 rounded-2xl bg-[#246BFF]/15 border border-[#246BFF]/35 flex items-center justify-center text-[#246BFF]">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h1 className="text-2xl font-semibold text-white">7. Tudo pronto para começar!</h1>
              <p className="text-sm text-white/65 max-w-md mx-auto">
                Seu workspace <strong>{nome || currentTenant?.nome}</strong> está configurado.
                Clique abaixo para acessar o Dashboard do FLOWIK CRM.
              </p>
            </div>
          )}

          <div className="pt-4 border-t border-white/10 flex items-center justify-between">
            {step > 1 ? (
              <button
                type="button"
                disabled={loading}
                onClick={() => setStep((s) => Math.max(1, s - 1))}
                className="inline-flex items-center gap-2 rounded-xl border border-white/12 px-4 py-2.5 text-sm text-white/75 hover:text-white cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Voltar</span>
              </button>
            ) : (
              <div />
            )}

            {step < 7 ? (
              <button
                type="button"
                disabled={loading || (step === 1 && !nome.trim())}
                onClick={() => saveStep(step + 1, false)}
                className="inline-flex items-center gap-2 rounded-xl bg-[#246BFF] hover:bg-[#1d5be0] disabled:opacity-50 px-6 py-2.5 text-sm font-semibold text-white cursor-pointer"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Salvar e continuar</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={loading}
                onClick={() => saveStep(7, true)}
                className="inline-flex items-center gap-2 rounded-xl bg-[#246BFF] hover:bg-[#1d5be0] disabled:opacity-50 px-6 py-2.5 text-sm font-semibold text-white cursor-pointer"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                <span>Acessar Dashboard</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
