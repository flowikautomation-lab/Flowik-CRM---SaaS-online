import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { supabase } from '@/lib/supabase'
import { useTenant } from '@/contexts/TenantContext'
import { BrandLogo } from '@/components/BrandLogo'
import {
  FintechButton,
  OnboardingPillStepper,
  SelectAccountCard,
} from '@/components/ui/fintech'
import { toast } from 'sonner'
import {
  ArrowLeft,
  Briefcase,
  Building2,
  Globe,
  HelpCircle,
  Landmark,
  TrendingUp,
  User,
  Users,
  Wallet,
} from 'lucide-react'

const REVENUE_TIERS = [
  {
    id: 'ate_360k',
    title: 'Até R$ 360 mil / ano',
    description: 'Operação inicial ou empresa de pequeno porte (MEI / ME)',
    icon: User,
  },
  {
    id: '360k_2m',
    title: 'R$ 360 mil a R$ 2,4 milhões / ano',
    description: 'Pequena e média empresa em estruturação comercial',
    icon: Briefcase,
  },
  {
    id: '2m_12m',
    title: 'R$ 2,4 milhões a R$ 12 milhões / ano',
    description: 'Operação consolidada com múltiplos canais e equipe',
    icon: TrendingUp,
  },
  {
    id: 'acima_12m',
    title: 'Acima de R$ 12 milhões / ano',
    description: 'Grande operação ou múltiplas unidades / regiões',
    icon: Landmark,
  },
] as const

const SEGMENTS = [
  'SaaS B2B & Tecnologia',
  'Agência & Serviços',
  'Imobiliário & Construção',
  'Financeiro & Seguros',
  'Saúde & Clínicas',
  'Automotivo & Concessionárias',
  'E-commerce & Varejo',
  'Educação & EdTech',
  'Outro',
]

const TEAM_SIZES = [
  { id: '1–5 membros', title: '1 a 5 pessoas', description: 'Equipe enxuta de atendimento e vendas' },
  { id: '6–15 membros', title: '6 a 15 pessoas', description: 'Times comerciais divididos por etapa' },
  { id: '16–50 membros', title: '16 a 50 pessoas', description: 'Operação estruturada com gestores' },
  { id: '51+ membros', title: 'Mais de 50 pessoas', description: 'Operação em larga escala' },
]

const STEP_PILLS = [
  { id: 1, label: 'Empresa' },
  { id: 2, label: 'Faturamento' },
  { id: 3, label: 'Segmento' },
  { id: 4, label: 'Equipe' },
  { id: 5, label: 'Ativação' },
]

export function OnboardingPage() {
  const { currentTenant, refreshTenants, switchTenant } = useTenant()
  const navigate = useNavigate()

  const [step, setStep] = useState<number>(() => Math.min(Math.max(currentTenant?.onboarding_step || 1, 1), 5))
  const [nome, setNome] = useState(currentTenant?.nome || '')
  const [faturamentoAnual, setFaturamentoAnual] = useState<string>('360k_2m')
  const [segmento, setSegmento] = useState(currentTenant?.business_segment || '')
  const [timezone, setTimezone] = useState(currentTenant?.timezone || 'America/Sao_Paulo')
  const [teamSize, setTeamSize] = useState(currentTenant?.team_size || '1–5 membros')
  const [canalPrincipal, setCanalPrincipal] = useState('WhatsApp')
  const [iaAtiva, setIaAtiva] = useState(currentTenant?.ia_ativa ?? true)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (currentTenant) {
      if (currentTenant.onboarding_completed) {
        navigate('/dashboard', { replace: true })
        return
      }
      if (!nome && currentTenant.nome) setNome(currentTenant.nome)
      if (!segmento && currentTenant.business_segment) setSegmento(currentTenant.business_segment)
      if (currentTenant.team_size) setTeamSize(currentTenant.team_size)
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
          onboarding_step: Math.min(Math.max(nextStep, 1), 5),
          onboarding_completed: finalize,
          commercial_info: { canalPrincipal, faturamentoAnual },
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
    <div className="min-h-screen w-full flex flex-col justify-between crm-grid-bg text-[#F8F9FB]">
      {/* Top bar matching Figma onboarding screens */}
      <header className="w-full px-5 sm:px-8 py-4 flex flex-col md:flex-row items-center justify-between gap-4 border-b border-[#272835]/70 bg-[#0D0D12]/90">
        <BrandLogo />
        <OnboardingPillStepper steps={STEP_PILLS} currentStep={step} />
        <span className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-[#272835] bg-[#14161F] px-3 py-1.5 text-[12px] text-[#A4ABB8]">
          <Globe className="w-3.5 h-3.5 text-[#808897]" />
          PT-BR
        </span>
      </header>

      {/* Centered Card matching Figma Onboarding layout */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-[520px] rounded-2xl border border-[#272835] bg-[#14161F] p-7 sm:p-8 space-y-6">
          {step === 1 && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row items-center gap-4 rounded-2xl border border-[#272835] bg-[#0D0D12] p-4 transition-all duration-300">
                <motion.img
                  src="/images/flowy/flowy-welcome.png"
                  alt="Flowy AI acenando boas-vindas"
                  width={132}
                  height={174}
                  animate={{ y: [0, -6, 0] }}
                  transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
                  className="hidden sm:block w-[120px] h-auto object-contain shrink-0 select-none"
                />
                <div className="flex-1 text-center sm:text-left space-y-1.5">
                  <p className="text-[13px] leading-[19px] text-[#F8F9FB]">
                    👋 Olá! Eu sou o <strong>Flowy AI</strong>, o mascote e assistente inteligente do Flowik CRM!
                  </p>
                  <p className="text-[12px] leading-[18px] text-[#A4ABB8]">
                    Estou aqui para te ajudar a configurar sua conta, conectar suas primeiras integrações e ativar seus funis de vendas em minutos. Vamos começar?
                  </p>
                </div>
              </div>

              <div className="text-center space-y-2">
                <div className="mx-auto w-11 h-11 rounded-full border border-[#272835] bg-[#1A1B25] flex items-center justify-center text-[#F8F9FB]">
                  <Building2 className="w-5 h-5" />
                </div>
                <h1 className="text-[22px] leading-[29px] font-semibold tracking-[-0.015em] text-[#F8F9FB]">
                  Nome da sua empresa
                </h1>
                <p className="text-[13px] text-[#A4ABB8]">
                  Defina como sua organização será identificada no workspace FLOWIK CRM.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-[12px] font-medium text-[#A4ABB8]">Nome da organização</label>
                <input
                  type="text"
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Ex.: Flowik Comercial Ltda"
                  className="crm-input w-full px-3.5 py-2.5"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[12px] font-medium text-[#A4ABB8]">Canal principal de entrada</label>
                <select
                  value={canalPrincipal}
                  onChange={(e) => setCanalPrincipal(e.target.value)}
                  className="crm-input w-full px-3.5 py-2.5 cursor-pointer"
                >
                  <option value="WhatsApp">WhatsApp</option>
                  <option value="Instagram Direct">Instagram Direct</option>
                  <option value="Facebook Messenger">Facebook Messenger</option>
                  <option value="OLX / Webmotors">OLX / Webmotors</option>
                  <option value="Multicanal">Multicanal</option>
                </select>
              </div>
            </div>
          )}

          {/* Step 2: Faturamento Anual da Empresa (explicitly modeled on user's Figma ref!) */}
          {step === 2 && (
            <div className="space-y-5">
              <div className="text-center space-y-2">
                <div className="mx-auto w-12 h-12 rounded-full border border-[#272835] bg-[#1A1B25] flex items-center justify-center text-[#F8F9FB]">
                  <Wallet className="w-5 h-5" />
                </div>
                <h1 className="text-[22px] leading-[29px] font-semibold tracking-[-0.015em] text-[#F8F9FB]">
                  Qual é o faturamento anual da sua empresa?
                </h1>
                <p className="text-[13px] text-[#A4ABB8]">
                  Usamos essa informação apenas para recomendar metas e estrutura de funil adequadas.
                </p>
              </div>

              <div className="space-y-2.5">
                {REVENUE_TIERS.map((tier) => (
                  <SelectAccountCard
                    key={tier.id}
                    selected={faturamentoAnual === tier.id}
                    icon={tier.icon}
                    title={tier.title}
                    description={tier.description}
                    onClick={() => setFaturamentoAnual(tier.id)}
                  />
                ))}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div className="text-center space-y-2">
                <div className="mx-auto w-12 h-12 rounded-full border border-[#272835] bg-[#1A1B25] flex items-center justify-center text-[#F8F9FB]">
                  <Globe className="w-5 h-5" />
                </div>
                <h1 className="text-[22px] leading-[29px] font-semibold tracking-[-0.015em] text-[#F8F9FB]">
                  Segmento e fuso horário
                </h1>
                <p className="text-[13px] text-[#A4ABB8]">
                  Configure o setor de atuação e a região operacional da sua conta.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-[12px] font-medium text-[#A4ABB8]">Segmento</label>
                <select
                  value={segmento}
                  onChange={(e) => setSegmento(e.target.value)}
                  className="crm-input w-full px-3.5 py-2.5 cursor-pointer"
                >
                  <option value="">Selecione um segmento</option>
                  {SEGMENTS.map((seg) => (
                    <option key={seg} value={seg}>{seg}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-[12px] font-medium text-[#A4ABB8]">Fuso horário</label>
                <select
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="crm-input w-full px-3.5 py-2.5 cursor-pointer"
                >
                  <option value="America/Sao_Paulo">Brasil — Brasília (UTC-3)</option>
                  <option value="America/Manaus">Brasil — Manaus (UTC-4)</option>
                  <option value="America/New_York">Estados Unidos — Nova York (UTC-5)</option>
                  <option value="Europe/Lisbon">Portugal — Lisboa (UTC+0)</option>
                  <option value="Europe/Madrid">Espanha — Madrid (UTC+1)</option>
                </select>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-5">
              <div className="text-center space-y-2">
                <div className="mx-auto w-12 h-12 rounded-full border border-[#272835] bg-[#1A1B25] flex items-center justify-center text-[#F8F9FB]">
                  <Users className="w-5 h-5" />
                </div>
                <h1 className="text-[22px] leading-[29px] font-semibold tracking-[-0.015em] text-[#F8F9FB]">
                  Tamanho da equipe
                </h1>
                <p className="text-[13px] text-[#A4ABB8]">
                  Quantas pessoas vão operar o atendimento e o funil comercial?
                </p>
              </div>

              <div className="space-y-2.5">
                {TEAM_SIZES.map((item) => (
                  <SelectAccountCard
                    key={item.id}
                    selected={teamSize === item.id}
                    icon={Users}
                    title={item.title}
                    description={item.description}
                    onClick={() => setTeamSize(item.id)}
                  />
                ))}
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-5">
              <div className="text-center space-y-3">
                <motion.img
                  src="/images/flowy/flowy-success.png"
                  alt="Flowy AI comemorando"
                  width={168}
                  height={161}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1, y: [0, -6, 0] }}
                  transition={{
                    opacity: { duration: 0.3 },
                    scale: { type: 'spring', stiffness: 280, damping: 20 },
                    y: { duration: 2.8, repeat: Infinity, ease: 'easeInOut' },
                  }}
                  className="mx-auto w-[140px] sm:w-[168px] h-auto object-contain select-none transition-all duration-300"
                />
                <h1 className="text-[22px] leading-[29px] font-semibold tracking-[-0.015em] text-[#F8F9FB]">
                  Parabéns! Conta configurada com sucesso.
                </h1>
                <p className="text-[13px] text-[#A4ABB8]">
                  Agora o Flowy vai te mostrar o CRM! Revise as preferências iniciais antes de acessar o painel comercial.
                </p>
              </div>

              <div className="rounded-xl border border-[#272835] bg-[#0D0D12] divide-y divide-[#272835] text-[13px]">
                <div className="flex items-center justify-between px-4 py-3">
                  <span className="text-[#808897]">Empresa</span>
                  <span className="font-semibold text-[#F8F9FB] truncate ml-4">
                    {nome || 'Minha Organização FLOWIK'}
                  </span>
                </div>
                <div className="flex items-center justify-between px-4 py-3">
                  <span className="text-[#808897]">Faturamento anual</span>
                  <span className="font-medium text-[#F8F9FB]">
                    {REVENUE_TIERS.find((r) => r.id === faturamentoAnual)?.title}
                  </span>
                </div>
                <div className="flex items-center justify-between px-4 py-3">
                  <span className="text-[#808897]">Equipe</span>
                  <span className="font-medium text-[#F8F9FB]">{teamSize}</span>
                </div>
                <div className="flex items-center justify-between px-4 py-3">
                  <span className="text-[#808897]">Atendimento automático</span>
                  <button
                    type="button"
                    onClick={() => setIaAtiva((v) => !v)}
                    className={`text-xs font-semibold cursor-pointer ${
                      iaAtiva ? 'text-[#40C4AA]' : 'text-[#A4ABB8]'
                    }`}
                  >
                    {iaAtiva ? 'Ativado' : 'Desativado'}
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="space-y-2.5 pt-1">
            <FintechButton
              variant="contrast"
              size="lg"
              loading={loading}
              onClick={() => saveStep(step < 5 ? step + 1 : 5, step === 5)}
              className="w-full"
            >
              <span>{step === 5 ? 'Ativar Workspace' : 'Continuar'}</span>
            </FintechButton>

            {step > 1 && (
              <FintechButton
                variant="ghost"
                onClick={() => setStep((s) => Math.max(1, s - 1))}
                className="w-full"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Voltar</span>
              </FintechButton>
            )}
          </div>
        </div>
      </main>

      {/* Bottom footer matching Figma onboarding */}
      <footer className="w-full px-5 sm:px-8 py-4 flex items-center justify-between text-[12px] text-[#808897]">
        <span>© 2026 FLOWIK CRM</span>
        <a
          href="/settings/integrations"
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#272835] bg-[#14161F] hover:bg-[#1A1B25] px-3 py-1.5 text-[12px] text-[#A4ABB8] hover:text-[#F8F9FB] transition-colors"
        >
          <HelpCircle className="w-3.5 h-3.5" />
          Ajuda
        </a>
      </footer>
    </div>
  )
}
