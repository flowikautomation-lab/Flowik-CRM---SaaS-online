import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth } from '@/contexts/AuthContext'
import { useTenant } from '@/contexts/TenantContext'
import { useAccess } from '@/contexts/AccessContext'
import { supabase } from '@/lib/supabase'
import { WhatsAppConnectionsModal } from '@/components/integrations/WhatsAppConnectionsModal'
import { ExtensionsSection } from '@/components/integrations/ExtensionsSection'
import { GoogleBusinessPanel } from '@/components/integrations/GoogleBusinessPanel'
import { CustomEmailPanel } from '@/components/integrations/CustomEmailPanel'
import { GoogleSheetsPreviewModal } from '@/components/integrations/GoogleSheetsPreviewModal'
import { CustomFormBuilderModal } from '@/components/integrations/CustomFormBuilderModal'
import { IntegrationBrandLogo } from '@/components/integrations/IntegrationBrandLogo'
import {
  FintechButton,
  FintechCard,
  PageHeader,
  SkeletonBlock,
  StatusBadge,
  ToggleSwitch,
  UnderlineTabs,
} from '@/components/ui/fintech'
import {
  AlertCircle,
  BarChart3,
  Bell,
  Calendar,
  Camera,
  Check,
  Copy,
  ExternalLink,
  FileText,
  Lock,
  Mail,
  MessageCircle,
  MessagesSquare,
  PhoneCall,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShoppingBag,
  SlidersHorizontal,
  Store,
  Table2,
  Webhook,
  X,
  Car,
} from 'lucide-react'

type ChannelKey =
  | 'whatsapp_waha'
  | 'whatsapp_meta'
  | 'instagram_direct'
  | 'facebook_messenger'
  | 'meta_ads'
  | 'tiktok_business'
  | 'google_calendar'
  | 'google_sheets'
  | 'google_business'
  | 'custom_email'
  | 'notion'
  | 'webhooks'
  | 'telegram'
  | 'olx'
  | 'webmotors'
  | 'custom_form'
  | 'ai_phone_calls'

type CatalogId =
  | 'google_calendar'
  | 'google_sheets'
  | 'google_business'
  | 'custom_email'
  | 'whatsapp'
  | 'custom_form'
  | 'ai_phone_calls'
  | 'notion'
  | 'webhooks'
  | 'telegram'
  | 'instagram_direct'
  | 'facebook_messenger'
  | 'meta_ads'
  | 'tiktok_business'
  | 'olx'
  | 'webmotors'

type IntegrationCategory = 'canais' | 'produtividade' | 'automacao'
type FilterTab = 'todos' | 'conectados' | 'desconectados'

interface FieldSpec {
  name: string
  label: string
  placeholder: string
  type: 'text' | 'url' | 'password'
  required?: boolean
  helper?: string
}

interface CatalogApp {
  id: CatalogId
  channels: ChannelKey[]
  name: string
  description: string
  category: IntegrationCategory
  minimumPlan: 'start' | 'professional'
  availability: 'active' | 'coming_soon'
  docsUrl: string
  tileBg: string
  tileFg: string
  icon: React.ComponentType<{ className?: string }>
  scopes?: string
}

interface ServerChannelDTO {
  channel: ChannelKey
  status: 'connected' | 'disconnected' | 'error'
  publicConfig: Record<string, unknown>
  secretsMasked: Record<string, string>
  webhookUrl: string | null
  syncEnabled: boolean
  lastTestedAt: string | null
  lastError: string | null
  allowedOnCurrentPlan?: boolean
}

const TRIAL_ALLOWED_APPS = new Set<CatalogId>([
  'whatsapp',
  'custom_form',
  'google_calendar',
  'google_sheets',
  'google_business',
  'custom_email',
  'meta_ads',
  'webhooks',
])

const CATALOG_APPS: CatalogApp[] = [
  {
    id: 'google_calendar',
    channels: ['google_calendar'],
    name: 'Google Calendar',
    description: 'Sincronize agendamentos comerciais e disponibilidade de reuniões automaticamente.',
    category: 'produtividade',
    minimumPlan: 'start',
    availability: 'active',
    docsUrl: 'https://developers.google.com/calendar',
    tileBg: '#1A73E8',
    tileFg: '#FFFFFF',
    icon: Calendar,
    scopes: 'calendar.events',
  },
  {
    id: 'google_sheets',
    channels: ['google_sheets'],
    name: 'Google Sheets',
    description: 'Envie leads qualificados e atualizações de funil diretamente para suas planilhas.',
    category: 'produtividade',
    minimumPlan: 'start',
    availability: 'active',
    docsUrl: 'https://developers.google.com/sheets/api',
    tileBg: '#0F9D58',
    tileFg: '#FFFFFF',
    icon: Table2,
    scopes: 'spreadsheets',
  },
  {
    id: 'google_business',
    channels: ['google_business'],
    name: 'Google Meu Negócio',
    description: 'Gerencie perfil da empresa, veja avaliações reais e responda clientes automaticamente com IA.',
    category: 'produtividade',
    minimumPlan: 'start',
    availability: 'active',
    docsUrl: 'https://developers.google.com/my-business',
    tileBg: '#1A73E8',
    tileFg: '#FFFFFF',
    icon: Store,
    scopes: 'business.manage',
  },
  {
    id: 'custom_email',
    channels: ['custom_email'],
    name: 'E-mail Personalizado',
    description: 'Conecte seu domínio próprio (SPF/DKIM/DMARC), dispare campanhas e ative o Agente de IA de e-mail.',
    category: 'canais',
    minimumPlan: 'start',
    availability: 'active',
    docsUrl: 'https://resend.com/docs',
    tileBg: '#2563EB',
    tileFg: '#FFFFFF',
    icon: Mail,
    scopes: 'Resend / SMTP',
  },
  {
    id: 'whatsapp',
    channels: ['whatsapp_waha'],
    name: 'WhatsApp',
    description: 'Conecte seu WhatsApp por QR code para atendimento e qualificação automática no CRM.',
    category: 'canais',
    minimumPlan: 'start',
    availability: 'active',
    docsUrl: 'https://faq.whatsapp.com',
    tileBg: '#25D366',
    tileFg: '#0D0D12',
    icon: MessageCircle,
  },
  {
    id: 'notion',
    channels: ['notion'],
    name: 'Notion',
    description: 'Sincronize bases de leads, notas de atendimento e playbooks comerciais com seu Notion.',
    category: 'produtividade',
    minimumPlan: 'professional',
    availability: 'active',
    docsUrl: 'https://developers.notion.com',
    tileBg: '#FFFFFF',
    tileFg: '#0D0D12',
    icon: FileText,
    scopes: 'insert_content, read_content',
  },
  {
    id: 'webhooks',
    channels: ['webhooks'],
    name: 'Webhooks',
    description: 'Envie e receba eventos automaticamente em endpoints HTTPS próprios assinados via HMAC.',
    category: 'automacao',
    minimumPlan: 'professional',
    availability: 'active',
    docsUrl: 'https://docs.flowik.online/webhooks',
    tileBg: '#353849',
    tileFg: '#F8F9FB',
    icon: Webhook,
  },
  {
    id: 'telegram',
    channels: ['telegram'],
    name: 'Telegram',
    description: 'Receba mensagens de leads pelo seu Bot do Telegram direto na caixa de entrada.',
    category: 'canais',
    minimumPlan: 'professional',
    availability: 'active',
    docsUrl: 'https://core.telegram.org/bots/api',
    tileBg: '#229ED9',
    tileFg: '#FFFFFF',
    icon: Send,
  },
  {
    id: 'instagram_direct',
    channels: ['instagram_direct'],
    name: 'Instagram Direct',
    description: 'Capture e responda mensagens diretas do perfil comercial pela Meta Graph API.',
    category: 'canais',
    minimumPlan: 'professional',
    availability: 'active',
    docsUrl: 'https://developers.facebook.com/docs/instagram-platform',
    tileBg: '#E1306C',
    tileFg: '#FFFFFF',
    icon: Camera,
    scopes: 'instagram_manage_messages',
  },
  {
    id: 'facebook_messenger',
    channels: ['facebook_messenger'],
    name: 'Facebook Messenger',
    description: 'Centralize conversas da sua página do Facebook com histórico unificado por lead.',
    category: 'canais',
    minimumPlan: 'professional',
    availability: 'active',
    docsUrl: 'https://developers.facebook.com/docs/messenger-platform',
    tileBg: '#0084FF',
    tileFg: '#FFFFFF',
    icon: MessagesSquare,
    scopes: 'pages_messaging',
  },
  {
    id: 'meta_ads',
    channels: ['meta_ads'],
    name: 'Meta Ads',
    description: 'Conecte sua conta de anúncios em 1 clique para rastrear investimento, cliques e CPA real na página Ofertas.',
    category: 'automacao',
    minimumPlan: 'start',
    availability: 'active',
    docsUrl: 'https://developers.facebook.com/docs/marketing-apis',
    tileBg: '#1877F2',
    tileFg: '#FFFFFF',
    icon: BarChart3,
    scopes: 'ads_read, business_management',
  },
  {
    id: 'tiktok_business',
    channels: ['tiktok_business'],
    name: 'TikTok for Business',
    description: 'Capture Lead Ads em tempo real e responda DMs automaticamente com IA usando a API oficial do TikTok Business.',
    category: 'canais',
    minimumPlan: 'professional',
    availability: 'coming_soon',
    docsUrl: 'https://business-api.tiktok.com/portal/docs',
    tileBg: '#09090B',
    tileFg: '#FFFFFF',
    icon: Send,
    scopes: 'lead_ads, business_messaging',
  },
  {
    id: 'custom_form',
    channels: ['custom_form'],
    name: 'Formulário',
    description: 'Crie formulários editáveis com título, cores, cards, rota /f/ personalizada e contato automático pelo Agente de IA.',
    category: 'canais',
    minimumPlan: 'start',
    availability: 'active',
    docsUrl: 'https://flowik.online',
    tileBg: '#4F46E5',
    tileFg: '#FFFFFF',
    icon: FileText,
  },
  {
    id: 'ai_phone_calls',
    channels: ['ai_phone_calls'],
    name: 'Chamadas Telefônicas com IA',
    description: 'Agente de voz autônomo para ligar, confirmar reuniões e qualificar leads automaticamente por telefone.',
    category: 'canais',
    minimumPlan: 'professional',
    availability: 'coming_soon',
    docsUrl: 'https://flowik.online',
    tileBg: '#0F172A',
    tileFg: '#FFFFFF',
    icon: PhoneCall,
  },
  {
    id: 'olx',
    channels: ['olx'],
    name: 'OLX',
    description: 'Captura automática de contatos vindos de anúncios publicados na OLX.',
    category: 'canais',
    minimumPlan: 'professional',
    availability: 'coming_soon',
    docsUrl: 'https://developers.olx.com.br',
    tileBg: '#6E0AD6',
    tileFg: '#FFFFFF',
    icon: ShoppingBag,
  },
  {
    id: 'webmotors',
    channels: ['webmotors'],
    name: 'Webmotors',
    description: 'Receba propostas e leads de veículos diretamente no seu funil comercial.',
    category: 'canais',
    minimumPlan: 'professional',
    availability: 'coming_soon',
    docsUrl: 'https://www.webmotors.com.br',
    tileBg: '#E31C23',
    tileFg: '#FFFFFF',
    icon: Car,
  },
]

const CHANNEL_FIELDS: Partial<Record<ChannelKey, FieldSpec[]>> = {
  google_calendar: [
    {
      name: 'calendarId',
      label: 'Calendar ID',
      placeholder: 'primary',
      type: 'text',
      required: true,
      helper: 'Use "primary" para a agenda principal ou o ID da agenda compartilhada.',
    },
    {
      name: 'accessToken',
      label: 'Access Token OAuth (calendar.events)',
      placeholder: 'ya29...',
      type: 'password',
      required: true,
      helper: 'Armazenado com criptografia AES-256-GCM no servidor.',
    },
  ],
  google_sheets: [
    {
      name: 'spreadsheetId',
      label: 'Spreadsheet ID',
      placeholder: '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms',
      type: 'text',
      required: true,
    },
    {
      name: 'sheetName',
      label: 'Nome da aba (opcional)',
      placeholder: 'Leads',
      type: 'text',
    },
    {
      name: 'accessToken',
      label: 'Access Token OAuth (spreadsheets)',
      placeholder: 'ya29...',
      type: 'password',
      required: true,
    },
  ],
  whatsapp_meta: [
    {
      name: 'phoneNumberId',
      label: 'Phone Number ID (Meta)',
      placeholder: '104293847561029',
      type: 'text',
      required: true,
    },
    {
      name: 'wabaId',
      label: 'WABA ID',
      placeholder: '192837465564738',
      type: 'text',
      required: true,
    },
    {
      name: 'accessToken',
      label: 'Access Token permanente',
      placeholder: 'EAAG...',
      type: 'password',
      required: true,
    },
    {
      name: 'appSecret',
      label: 'App Secret (opcional)',
      placeholder: 'Valida assinatura X-Hub-Signature-256',
      type: 'password',
    },
  ],
  notion: [
    {
      name: 'integrationToken',
      label: 'Internal Integration Token',
      placeholder: 'ntn_... ou secret_...',
      type: 'password',
      required: true,
    },
    {
      name: 'databaseId',
      label: 'Database ID (opcional)',
      placeholder: 'ID do banco de dados compartilhado',
      type: 'text',
    },
  ],
  webhooks: [
    {
      name: 'endpointUrl',
      label: 'URL de destino (HTTPS)',
      placeholder: 'https://hooks.seudominio.com.br/flowik',
      type: 'url',
      required: true,
    },
    {
      name: 'events',
      label: 'Eventos inscritos',
      placeholder: 'lead.created,message.received,stage.changed',
      type: 'text',
    },
    {
      name: 'signingSecret',
      label: 'Segredo HMAC-SHA256 (opcional)',
      placeholder: 'Mínimo 8 caracteres',
      type: 'password',
    },
  ],
  telegram: [
    {
      name: 'botToken',
      label: 'Bot Token (@BotFather)',
      placeholder: '123456789:AAH...',
      type: 'password',
      required: true,
    },
    {
      name: 'webhookSecret',
      label: 'Segredo do webhook (opcional)',
      placeholder: 'Mínimo 8 caracteres',
      type: 'password',
    },
  ],
  instagram_direct: [
    {
      name: 'igAccountId',
      label: 'Instagram Business Account ID',
      placeholder: '17841400000000000',
      type: 'text',
      required: true,
    },
    {
      name: 'pageId',
      label: 'Facebook Page ID (opcional)',
      placeholder: '1029384756',
      type: 'text',
    },
    {
      name: 'accessToken',
      label: 'Access Token (instagram_manage_messages)',
      placeholder: 'EAAG...',
      type: 'password',
      required: true,
    },
    {
      name: 'appSecret',
      label: 'App Secret (opcional)',
      placeholder: 'App Secret do Meta Developers',
      type: 'password',
    },
  ],
  facebook_messenger: [
    {
      name: 'pageId',
      label: 'Facebook Page ID',
      placeholder: '1029384756',
      type: 'text',
      required: true,
    },
    {
      name: 'pageAccessToken',
      label: 'Page Access Token',
      placeholder: 'EAAG...',
      type: 'password',
      required: true,
    },
    {
      name: 'appSecret',
      label: 'App Secret (opcional)',
      placeholder: 'App Secret do Meta Developers',
      type: 'password',
    },
  ],
  meta_ads: [
    {
      name: 'adAccountId',
      label: 'Ad Account ID',
      placeholder: 'act_123456789012345',
      type: 'text',
      required: true,
    },
    {
      name: 'accessToken',
      label: 'Access Token (ads_read)',
      placeholder: 'EAAG...',
      type: 'password',
      required: true,
    },
  ],
}

export function IntegracoesSkeleton() {
  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-6" aria-busy="true" aria-label="Carregando integrações">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <SkeletonBlock className="h-[31px] w-44" />
          <SkeletonBlock className="h-[20px] w-80" />
        </div>
        <SkeletonBlock className="h-10 w-36 rounded-lg" />
      </div>

      <div className="flex gap-6 border-b border-[var(--crm-border)] pb-3">
        <SkeletonBlock className="h-5 w-28" />
        <SkeletonBlock className="h-5 w-24" />
        <SkeletonBlock className="h-5 w-28" />
      </div>

      <div className="flex gap-3">
        <SkeletonBlock className="h-10 flex-1 rounded-lg" />
        <SkeletonBlock className="h-10 w-24 rounded-lg" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        {Array.from({ length: 8 }).map((_, i) => (
          <FintechCard key={i} className="h-[204px] flex flex-col justify-between">
            <div className="flex items-start justify-between">
              <SkeletonBlock className="w-11 h-11 rounded-xl" />
              <SkeletonBlock className="w-4 h-4" />
            </div>
            <div className="space-y-2">
              <SkeletonBlock className="h-4 w-32" />
              <SkeletonBlock className="h-3.5 w-full" />
              <SkeletonBlock className="h-3.5 w-4/5" />
            </div>
            <div className="flex items-center justify-between pt-2">
              <SkeletonBlock className="h-8 w-24 rounded-lg" />
              <SkeletonBlock className="h-[22px] w-10 rounded-full" />
            </div>
          </FintechCard>
        ))}
      </div>
    </div>
  )
}

function normalizePlanSlug(raw: string | null | undefined): 'start' | 'professional' | 'business' {
  const cleaned = (raw || '').trim().toLowerCase()
  if (cleaned === 'business') return 'business'
  if (cleaned === 'professional') return 'professional'
  return 'start'
}

export function IntegracoesPage() {
  const { profile } = useAuth()
  const { currentTenant, subscription } = useTenant()
  const { access } = useAccess()
  const [searchParams, setSearchParams] = useSearchParams()
  const [serverChannels, setServerChannels] = useState<Map<ChannelKey, ServerChannelDTO>>(new Map())
  const [whatsappConnected, setWhatsappConnected] = useState(false)
  const [whatsappModalOpen, setWhatsappModalOpen] = useState(false)
  const [serverIsTrial, setServerIsTrial] = useState(false)
  const [planSlug, setPlanSlug] = useState<'start' | 'professional' | 'business'>(() =>
    normalizePlanSlug(subscription?.plan_slug || currentTenant?.plano)
  )
  const isTrial =
    (access?.acesso === 'trial' || serverIsTrial || subscription?.status === 'trialing') &&
    !access?.is_super_admin &&
    !profile?.is_super_admin
  const [canManage, setCanManage] = useState(true)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [tab, setTab] = useState<FilterTab>('todos')
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<'todos' | IntegrationCategory>('todos')
  const [planFilter, setPlanFilter] = useState<'todos' | 'liberados' | 'em_breve'>('todos')
  const [filterOpen, setFilterOpen] = useState(false)
  const filterRef = useRef<HTMLDivElement>(null)

  const [waitlist, setWaitlist] = useState<string[]>([])

  // Modal state
  const [activeApp, setActiveApp] = useState<CatalogApp | null>(null)
  const [selectedChannel, setSelectedChannel] = useState<ChannelKey>('google_calendar')
  const [draftConfig, setDraftConfig] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null)
  const [disconnectTarget, setDisconnectTarget] = useState<{
    app: CatalogApp
    channel: ChannelKey
  } | null>(null)
  const [disconnecting, setDisconnecting] = useState(false)
  const [gbpPanelOpen, setGbpPanelOpen] = useState(false)
  const [emailPanelOpen, setEmailPanelOpen] = useState(false)
  const [formBuilderOpen, setFormBuilderOpen] = useState(false)
  const [sheetsPreviewOpen, setSheetsPreviewOpen] = useState(false)

  // Auto-open WhatsApp Connections modal when redirected from legacy /conexoes or deep link
  useEffect(() => {
    if (searchParams.get('open') === 'whatsapp') {
      setWhatsappModalOpen(true)
      const next = new URLSearchParams(searchParams)
      next.delete('open')
      setSearchParams(next, { replace: true })
    }
  }, [searchParams, setSearchParams])

  useEffect(() => {
    const prefs = (currentTenant?.crm_preferences || {}) as Record<string, unknown>
    if (Array.isArray(prefs.integration_waitlist)) {
      setWaitlist(prefs.integration_waitlist.filter((x): x is string => typeof x === 'string'))
    }
  }, [currentTenant?.crm_preferences])

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (filterRef.current && !filterRef.current.contains(e.target as Node)) {
        setFilterOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFilterOpen(false)
        setActiveApp(null)
        setDisconnectTarget(null)
      }
    }
    document.addEventListener('mousedown', onOutside)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onOutside)
      document.removeEventListener('keydown', onKey)
    }
  }, [])

  const loadIntegrations = useCallback(async (opts?: { silent?: boolean }) => {
    const isSilent = Boolean(opts?.silent)
    if (!isSilent) {
      setLoading(true)
      setError(null)
    }
    try {
      const wsHeaders: Record<string, string> = currentTenant?.organization_id
        ? { 'x-organization-id': currentTenant.organization_id }
        : {}
      const [res, waRes] = await Promise.all([
        fetch('/api/integrations/channels', { cache: 'no-store', headers: wsHeaders }),
        fetch('/api/integrations/whatsapp/status', {
          cache: 'no-store',
          headers: wsHeaders,
          credentials: 'same-origin',
        }).catch(() => null),
      ])
      if (!res.ok) {
        if (res.status === 401) {
          throw new Error('Sessão expirada. Faça login novamente.')
        }
        throw new Error(`Não foi possível carregar as integrações (HTTP ${res.status}).`)
      }
      const data = (await res.json()) as {
        channels?: ServerChannelDTO[]
        planSlug?: 'start' | 'professional' | 'business'
        isTrial?: boolean
        permissions?: { canManage?: boolean }
      }
      setServerIsTrial(Boolean(data.isTrial))
      const map = new Map<ChannelKey, ServerChannelDTO>()
      for (const ch of data.channels || []) {
        map.set(ch.channel, ch)
      }
      setServerChannels(map)

      if (waRes && waRes.ok) {
        const waData = (await waRes.json().catch(() => ({}))) as {
          session?: { status?: string } | null
        }
        setWhatsappConnected(waData.session?.status === 'connected')
      } else {
        setWhatsappConnected(map.get('whatsapp_waha')?.status === 'connected')
      }

      if (data.planSlug) {
        setPlanSlug(data.planSlug)
      } else {
        setPlanSlug(normalizePlanSlug(subscription?.plan_slug || currentTenant?.plano))
      }
      if (typeof data.permissions?.canManage === 'boolean') {
        setCanManage(data.permissions.canManage)
      }
    } catch (err) {
      if (!isSilent) {
        setError(err instanceof Error ? err.message : 'Erro ao carregar integrações.')
      }
    } finally {
      if (!isSilent) {
        setLoading(false)
      }
    }
  }, [currentTenant?.organization_id, currentTenant?.plano, subscription?.plan_slug])

  useEffect(() => {
    void loadIntegrations()
  }, [loadIntegrations])

  useEffect(() => {
    const oauthState = searchParams.get('google_oauth')
    const oauthReason = searchParams.get('reason')
    if (!oauthState) return
    if (oauthState === 'connected') {
      const appParam = searchParams.get('app')
      if (appParam === 'google_mail') {
        toast.success('Gmail conectado com sucesso! Envios do CRM agora usam sua conta Google.')
      } else {
        toast.success('Conta Google conectada com sucesso!')
      }
      void loadIntegrations({ silent: true })
    } else if (oauthState === 'not_configured') {
      toast.error(
        'OAuth do Google ainda não foi configurado no servidor (GOOGLE_INTEGRATIONS_CLIENT_ID / SECRET).'
      )
    } else if (oauthState === 'cancelled') {
      toast.info('Conexão com a conta Google cancelada.')
    } else if (oauthState === 'forbidden') {
      toast.error('Somente Owner e Admin podem conectar integrações Google.')
    } else if (oauthState === 'trial_expired') {
      toast.error('Seu período de teste expirou. Assine um plano para conectar integrações.')
    } else if (oauthState === 'trial_locked') {
      toast.error('Assine um plano para conectar esta integração.')
    } else if (oauthState === 'invalid_state') {
      toast.error('Sessão de autorização expirada. Tente novamente.')
    } else if (oauthReason === 'db_save_failed') {
      toast.error('Google autorizou, mas ocorreu um erro ao salvar a conexão no banco de dados.')
    } else {
      toast.error('Não foi possível concluir a conexão com o Google.')
    }
    const next = new URLSearchParams(searchParams)
    next.delete('google_oauth')
    next.delete('reason')
    next.delete('app')
    setSearchParams(next, { replace: true })
  }, [loadIntegrations, searchParams, setSearchParams])

  useEffect(() => {
    const metaOauthState = searchParams.get('meta_oauth')
    if (!metaOauthState) return
    const fbOk = searchParams.get('fb') === '1'
    const igOk = searchParams.get('ig') === '1'
    if (metaOauthState === 'connected') {
      if (fbOk && igOk) {
        toast.success('Facebook Messenger e Instagram Direct conectados automaticamente!')
      } else if (!fbOk && igOk) {
        toast.success('Instagram Direct conectado automaticamente!')
      } else {
        toast.success(
          'Facebook Messenger conectado! Vincule uma conta Instagram Profissional ou use o botão Conectar Instagram.'
        )
      }
      void loadIntegrations({ silent: true })
      window.dispatchEvent(new Event('flowik:integrations-changed'))
    } else if (metaOauthState === 'not_configured') {
      toast.error(
        'App Meta ainda não configurado no servidor (META_APP_ID e META_APP_SECRET).'
      )
    } else if (metaOauthState === 'cancelled') {
      toast.info('Conexão com Facebook & Instagram cancelada.')
    } else if (metaOauthState === 'no_pages') {
      toast.error(
        'Nenhuma Página do Facebook encontrada na conta autorizada. Crie ou selecione uma Página vinculada ao Instagram Profissional e tente novamente.'
      )
    } else if (metaOauthState === 'forbidden') {
      toast.error('Somente Owner e Admin podem conectar Facebook e Instagram.')
    } else if (metaOauthState === 'plan_required') {
      toast.error('Assine o plano Professional ou superior para conectar Facebook e Instagram.')
    } else if (metaOauthState === 'trial_expired') {
      toast.error('Seu período de teste expirou. Assine um plano para conectar integrações.')
    } else if (metaOauthState === 'invalid_state') {
      toast.error('Sessão de autorização expirada. Tente novamente.')
    } else {
      toast.error('Não foi possível concluir a conexão com a Meta.')
    }
    const next = new URLSearchParams(searchParams)
    next.delete('meta_oauth')
    next.delete('fb')
    next.delete('ig')
    next.delete('reason')
    next.delete('app')
    setSearchParams(next, { replace: true })
  }, [loadIntegrations, searchParams, setSearchParams])

  useEffect(() => {
    const tiktokState = searchParams.get('tiktok')
    if (!tiktokState) return
    if (tiktokState === 'connected') {
      toast.success('TikTok for Business conectado! Lead Ads e DMs com IA já estão ativos.')
      void loadIntegrations({ silent: true })
      window.dispatchEvent(new Event('flowik:integrations-changed'))
    } else if (tiktokState === 'not_configured') {
      toast.error('App TikTok Business ainda não configurado no servidor (TIKTOK_APP_ID e TIKTOK_SECRET).')
    } else if (tiktokState === 'forbidden') {
      toast.error('Somente Owner e Admin podem conectar o TikTok for Business.')
    } else if (tiktokState === 'plan_required') {
      toast.error('Assine o plano Professional ou superior para conectar o TikTok for Business.')
    } else {
      const detail = searchParams.get('message')
      toast.error(detail || 'Não foi possível concluir a conexão com o TikTok for Business.')
    }
    const next = new URLSearchParams(searchParams)
    next.delete('tiktok')
    next.delete('message')
    setSearchParams(next, { replace: true })
  }, [loadIntegrations, searchParams, setSearchParams])

  const startTikTokOAuth = () => {
    const params = new URLSearchParams({
      tenant_id: currentTenant?.id || '',
      return_to: '/crm/integracoes',
    })
    window.location.assign(`/api/integrations/tiktok/start?${params.toString()}`)
  }

  const startMetaOneClickOAuth = (
    app: 'meta_social' | 'instagram_direct' | 'facebook_messenger' | 'meta_ads'
  ) => {
    const params = new URLSearchParams({
      app,
      tenant_id: currentTenant?.id || '',
    })
    if (currentTenant?.organization_id) {
      params.set('org_id', currentTenant.organization_id)
    }
    window.location.assign(`/api/integrations/meta/start?${params.toString()}`)
  }

  const startInstagramStandaloneOAuth = () => {
    const params = new URLSearchParams({
      tenant_id: currentTenant?.id || '',
    })
    if (currentTenant?.organization_id) {
      params.set('org_id', currentTenant.organization_id)
    }
    window.location.assign(`/api/integrations/instagram/start?${params.toString()}`)
  }

  useEffect(() => {
    const igOauthState = searchParams.get('ig_oauth')
    if (!igOauthState) return
    if (igOauthState === 'connected') {
      toast.success('Instagram conectado com sucesso (sem precisar do Facebook)!')
      void loadIntegrations({ silent: true })
      window.dispatchEvent(new Event('flowik:integrations-changed'))
    } else if (igOauthState === 'not_configured') {
      toast.error(
        'Login do Instagram ainda não configurado no servidor (defina META_IG_OAUTH_CONFIG_ID para Login Unificado).'
      )
    } else if (igOauthState === 'cancelled') {
      toast.info('Conexão com o Instagram cancelada.')
    } else if (igOauthState === 'forbidden') {
      toast.error('Somente Owner e Admin podem conectar o Instagram.')
    } else if (igOauthState === 'plan_required') {
      toast.error('Assine o plano Professional ou superior para conectar o Instagram.')
    } else if (igOauthState === 'trial_expired') {
      toast.error('Seu período de teste expirou. Assine um plano para conectar integrações.')
    } else if (igOauthState === 'invalid_state') {
      toast.error('Sessão de autorização expirada. Tente novamente.')
    } else {
      toast.error('Não foi possível concluir a conexão com o Instagram.')
    }
    const next = new URLSearchParams(searchParams)
    next.delete('ig_oauth')
    next.delete('reason')
    setSearchParams(next, { replace: true })
  }, [loadIntegrations, searchParams, setSearchParams])

  useEffect(() => {
    if (loading) return
    const openId = searchParams.get('open')
    if (!openId) return
    const targetApp = CATALOG_APPS.find((a) => a.id === openId)
    if (targetApp && targetApp.availability === 'active') {
      openAppModal(targetApp)
    }
    const next = new URLSearchParams(searchParams)
    next.delete('open')
    setSearchParams(next, { replace: true })
  }, [loading, searchParams, setSearchParams])

  const getAppState = useCallback(
    (app: CatalogApp) => {
      const primaryDto =
        app.channels
          .map((ch) => serverChannels.get(ch))
          .find((dto) => dto?.status === 'connected') ||
        serverChannels.get(app.channels[0])
      const connected =
        app.id === 'whatsapp'
          ? whatsappConnected || primaryDto?.status === 'connected'
          : primaryDto?.status === 'connected'
      const syncEnabled =
        app.id === 'whatsapp'
          ? connected &&
            (primaryDto?.status === 'connected' ? Boolean(primaryDto.syncEnabled) : true)
          : connected
          ? primaryDto?.syncEnabled !== false
          : false
      const isAllowed =
        app.availability === 'active' &&
        (isTrial
          ? TRIAL_ALLOWED_APPS.has(app.id)
          : app.minimumPlan === 'start' || planSlug === 'professional' || planSlug === 'business')
      return {
        connected,
        syncEnabled,
        primaryDto,
        isAllowed,
      }
    },
    [isTrial, planSlug, serverChannels, whatsappConnected]
  )

  const counts = useMemo(() => {
    let connectedCount = 0
    for (const app of CATALOG_APPS) {
      if (getAppState(app).connected) connectedCount++
    }
    return {
      todos: CATALOG_APPS.length,
      conectados: connectedCount,
      desconectados: CATALOG_APPS.length - connectedCount,
    }
  }, [getAppState])

  const visibleApps = useMemo(() => {
    const q = search.trim().toLowerCase()
    return CATALOG_APPS.filter((app) => {
      const state = getAppState(app)
      if (tab === 'conectados' && !state.connected) return false
      if (tab === 'desconectados' && state.connected) return false
      if (categoryFilter !== 'todos' && app.category !== categoryFilter) return false
      if (planFilter === 'liberados' && !state.isAllowed) return false
      if (planFilter === 'em_breve' && app.availability !== 'coming_soon') return false
      if (
        q &&
        !app.name.toLowerCase().includes(q) &&
        !app.description.toLowerCase().includes(q)
      ) {
        return false
      }
      return true
    })
  }, [categoryFilter, getAppState, planFilter, search, tab])

  const openAppModal = (app: CatalogApp) => {
    if (app.id === 'whatsapp') {
      setWhatsappModalOpen(true)
      return
    }
    if (app.id === 'google_business') {
      setGbpPanelOpen(true)
      return
    }
    if (app.id === 'custom_email') {
      setEmailPanelOpen(true)
      return
    }
    if (app.id === 'custom_form') {
      setFormBuilderOpen(true)
      return
    }
    const initialChannel =
      app.channels.find((ch) => serverChannels.get(ch)?.status === 'connected') ||
      app.channels[0]
    setActiveApp(app)
    setSelectedChannel(initialChannel)
    setTestResult(null)
    const dto = serverChannels.get(initialChannel)
    const initialDraft: Record<string, string> = {}
    if (dto?.publicConfig) {
      for (const [k, v] of Object.entries(dto.publicConfig)) {
        if (typeof v === 'string') initialDraft[k] = v
      }
    }
    setDraftConfig(initialDraft)
  }

  const handleToggleNotify = async (appId: string) => {
    if (!currentTenant) return
    const exists = waitlist.includes(appId)
    const next = exists ? waitlist.filter((x) => x !== appId) : [...waitlist, appId]
    setWaitlist(next)
    const currentPrefs = (currentTenant.crm_preferences || {}) as Record<string, unknown>
    const { error: upErr } = await (
      supabase as unknown as {
        from: (t: string) => {
          update: (v: Record<string, unknown>) => {
            eq: (c: string, val: string) => Promise<{ error: { message: string } | null }>
          }
        }
      }
    )
      .from('tenants')
      .update({
        crm_preferences: { ...currentPrefs, integration_waitlist: next },
      })
      .eq('id', currentTenant.id)
    if (upErr) {
      setWaitlist(waitlist)
      toast.error('Não foi possível salvar preferência de aviso.')
      return
    }
    toast.success(
      exists
        ? 'Aviso removido.'
        : 'Vamos avisar você assim que esta integração estiver disponível.'
    )
  }

  const handleCardToggle = async (app: CatalogApp, nextChecked: boolean) => {
    const state = getAppState(app)
    if (!canManage) {
      toast.error('Somente Owner e Admin podem conectar ou desconectar integrações.')
      return
    }
    if (!state.isAllowed) return
    if (app.id === 'whatsapp') {
      setWhatsappModalOpen(true)
      return
    }
    if (!nextChecked && state.connected && state.primaryDto) {
      setDisconnectTarget({ app, channel: state.primaryDto.channel })
      return
    }
    if (nextChecked && !state.connected) {
      openAppModal(app)
      return
    }
    if (state.primaryDto) {
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' }
        if (currentTenant?.organization_id) {
          headers['x-organization-id'] = currentTenant.organization_id
        }
        const res = await fetch('/api/integrations/channels', {
          method: 'PATCH',
          credentials: 'same-origin',
          headers,
          body: JSON.stringify({ channel: state.primaryDto.channel, syncEnabled: nextChecked }),
        })
        if (!res.ok) {
          const err = (await res.json().catch(() => ({}))) as { error?: string }
          throw new Error(err.error || 'Falha ao atualizar status.')
        }
        await loadIntegrations()
        toast.success(nextChecked ? 'Sincronização ativada.' : 'Sincronização pausada.')
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Erro ao atualizar toggle.')
      }
    }
  }

  const handleTestConnection = async () => {
    setTesting(true)
    setTestResult(null)
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' }
      if (currentTenant?.organization_id) {
        headers['x-organization-id'] = currentTenant.organization_id
      }
      const res = await fetch('/api/integrations/channels/test', {
        method: 'POST',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify({ channel: selectedChannel, config: draftConfig }),
      })
      const data = (await res.json()) as {
        ok?: boolean
        error?: string
        identity?: Record<string, string>
      }
      if (!res.ok || !data.ok) {
        setTestResult({
          ok: false,
          message: data.error || 'Não foi possível validar as credenciais.',
        })
        return
      }
      const identityLabel =
        data.identity?.name || data.identity?.username || data.identity?.title || 'Credenciais válidas'
      setTestResult({ ok: true, message: `Conexão verificada: ${identityLabel}.` })
    } catch (err) {
      setTestResult({
        ok: false,
        message: err instanceof Error ? err.message : 'Erro de rede ao testar conexão.',
      })
    } finally {
      setTesting(false)
    }
  }

  const handleSaveIntegration = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canManage) return
    setSaving(true)
    setTestResult(null)
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' }
      if (currentTenant?.organization_id) {
        headers['x-organization-id'] = currentTenant.organization_id
      }
      const res = await fetch('/api/integrations/channels', {
        method: 'POST',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify({
          channel: selectedChannel,
          syncEnabled: true,
          validateNow: true,
          config: draftConfig,
        }),
      })
      const data = (await res.json()) as {
        error?: string
        integration?: { status?: string; lastError?: string | null }
      }
      if (!res.ok) {
        throw new Error(data.error || 'Não foi possível salvar a integração.')
      }
      await loadIntegrations()
      window.dispatchEvent(new Event('flowik:integrations-changed'))
      if (data.integration?.status === 'connected') {
        toast.success(`${activeApp?.name} conectado com sucesso!`)
        setActiveApp(null)
      } else {
        setTestResult({
          ok: false,
          message:
            data.integration?.lastError ||
            'Credenciais salvas, mas a verificação externa retornou erro.',
        })
      }
    } catch (err) {
      setTestResult({
        ok: false,
        message: err instanceof Error ? err.message : 'Erro ao salvar integração.',
      })
    } finally {
      setSaving(false)
    }
  }

  const handleConfirmDisconnect = async () => {
    if (!disconnectTarget) return
    setDisconnecting(true)
    try {
      const headers: Record<string, string> = {}
      if (currentTenant?.organization_id) {
        headers['x-organization-id'] = currentTenant.organization_id
      }
      const res = await fetch(
        `/api/integrations/channels?channel=${encodeURIComponent(disconnectTarget.channel)}`,
        { method: 'DELETE', credentials: 'same-origin', headers }
      )
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string }
        throw new Error(data.error || 'Erro ao desconectar.')
      }
      toast.success(`${disconnectTarget.app.name} desconectado.`)
      setDisconnectTarget(null)
      setActiveApp(null)
      await loadIntegrations()
      window.dispatchEvent(new Event('flowik:integrations-changed'))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao desconectar.')
    } finally {
      setDisconnecting(false)
    }
  }

  if (loading) {
    return <IntegracoesSkeleton />
  }

  if (error) {
    return (
      <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-6">
        <PageHeader
          title="Integrações"
          subtitle="Conecte e sincronize aplicativos externos com o Flowik CRM"
        />
        <FintechCard className="py-16 flex flex-col items-center justify-center text-center gap-4">
          <div className="w-12 h-12 rounded-full bg-[var(--crm-danger-soft)] text-[var(--crm-danger-text)] flex items-center justify-center">
            <AlertCircle className="w-5 h-5" />
          </div>
          <div className="space-y-1 max-w-md">
            <h2 className="text-[18px] font-semibold text-[var(--crm-text)]">
              Erro ao carregar integrações
            </h2>
            <p className="text-[14px] text-[var(--crm-text-muted)]">{error}</p>
          </div>
          <FintechButton variant="contrast" onClick={() => void loadIntegrations()}>
            <RefreshCw className="w-4 h-4" />
            <span>Tentar novamente</span>
          </FintechButton>
        </FintechCard>
      </div>
    )
  }

  const activeFields = CHANNEL_FIELDS[selectedChannel] || []
  const activeChannelDto = serverChannels.get(selectedChannel)

  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-6">
      <div data-tour-focus="integracoes-hub">
        <PageHeader
          title="Integrações"
          subtitle="Conecte e sincronize aplicativos externos com o Flowik CRM"
          actions={
            <FintechButton
              variant="contrast"
              onClick={() => openAppModal(CATALOG_APPS[0])}
              disabled={!canManage}
            >
              <Plus className="w-4 h-4" />
              <span>Nova integração</span>
            </FintechButton>
          }
        />
      </div>

      {isTrial && (
        <div
          role="status"
          className="rounded-xl border border-[rgba(255,189,76,0.35)] bg-[var(--crm-warning-soft)] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[13px] text-[var(--crm-warning)]"
        >
          <div className="flex items-center gap-2.5">
            <Lock className="w-4 h-4 shrink-0" />
            <span>
              Durante o período de teste gratuito (3 dias), <strong>WhatsApp, Google Calendar, Google Sheets e Webhooks</strong> estão liberados. Assine um plano para conectar Notion, Telegram, Instagram e Facebook.
            </span>
          </div>
          <Link
            to="/configuracoes?tab=billing"
            className="shrink-0 inline-flex items-center justify-center rounded-lg bg-[var(--crm-primary-pill)] text-[var(--crm-primary-pill-fg)] px-3.5 py-1.5 text-[12px] font-semibold hover:opacity-90 transition-opacity"
          >
            Ver planos
          </Link>
        </div>
      )}

      <UnderlineTabs<FilterTab>
        activeId={tab}
        onChange={setTab}
        tabs={[
          { id: 'todos', label: 'Todos os apps', count: counts.todos },
          { id: 'conectados', label: 'Conectados', count: counts.conectados },
          { id: 'desconectados', label: 'Desconectados', count: counts.desconectados },
        ]}
      />

      {/* Search & Filter Row matching Figma Integrations */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[var(--crm-text-subtle)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar integrações..."
            className="w-full h-10 pl-10 pr-4 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-subtle)] focus:outline-none focus:border-[var(--crm-accent)]"
          />
        </div>

        <div ref={filterRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => setFilterOpen((v) => !v)}
            aria-expanded={filterOpen}
            className="h-10 px-4 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] hover:bg-[var(--crm-surface-2)] text-[13px] font-medium text-[var(--crm-text)] inline-flex items-center gap-2 cursor-pointer transition-colors"
          >
            <SlidersHorizontal className="w-4 h-4 text-[var(--crm-text-muted)]" />
            <span>Filtrar</span>
            {(categoryFilter !== 'todos' || planFilter !== 'todos') && (
              <span className="w-2 h-2 rounded-full bg-[var(--crm-accent)]" />
            )}
          </button>

          {filterOpen && (
            <div
              role="dialog"
              aria-label="Filtrar integrações"
              className="absolute right-0 mt-2 z-30 w-[250px] rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4 space-y-3"
            >
              <div className="space-y-1.5">
                <label className="block text-[12px] font-medium text-[var(--crm-text-muted)]">
                  Categoria
                </label>
                <select
                  value={categoryFilter}
                  onChange={(e) =>
                    setCategoryFilter(e.target.value as 'todos' | IntegrationCategory)
                  }
                  className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
                >
                  <option value="todos">Todas</option>
                  <option value="canais">Canais</option>
                  <option value="produtividade">Produtividade</option>
                  <option value="automacao">Automação</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="block text-[12px] font-medium text-[var(--crm-text-muted)]">
                  Disponibilidade
                </label>
                <select
                  value={planFilter}
                  onChange={(e) =>
                    setPlanFilter(e.target.value as 'todos' | 'liberados' | 'em_breve')
                  }
                  className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
                >
                  <option value="todos">Todas</option>
                  <option value="liberados">Liberadas no meu plano</option>
                  <option value="em_breve">Em breve</option>
                </select>
              </div>
              <div className="flex justify-between pt-1">
                <FintechButton
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setCategoryFilter('todos')
                    setPlanFilter('todos')
                  }}
                >
                  Limpar
                </FintechButton>
                <FintechButton variant="contrast" size="sm" onClick={() => setFilterOpen(false)}>
                  Aplicar
                </FintechButton>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 1-Click Meta Connect Bar (Facebook Messenger + Instagram Direct) */}
      {((!isTrial && (planSlug === 'professional' || planSlug === 'business')) ||
        Boolean(profile?.is_super_admin)) && (() => {
        const fbConnected = serverChannels.get('facebook_messenger')?.status === 'connected'
        const igConnected = serverChannels.get('instagram_direct')?.status === 'connected'
        const bothConnected = fbConnected && igConnected
        return (
          <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex items-center -space-x-2 shrink-0">
                <div className="ring-2 ring-[var(--crm-surface)] rounded-lg">
                  <IntegrationBrandLogo id="facebook_messenger" size="sm" />
                </div>
                <div className="ring-2 ring-[var(--crm-surface)] rounded-lg">
                  <IntegrationBrandLogo id="instagram_direct" size="sm" />
                </div>
              </div>
              <div className="min-w-0">
                <p className="text-[14px] font-semibold text-[var(--crm-text)]">
                  {bothConnected
                    ? 'Facebook & Instagram conectados'
                    : 'Conecte Facebook Messenger e Instagram Direct automaticamente em 1 clique'}
                </p>
                <p className="text-[12px] text-[var(--crm-text-muted)]">
                  {bothConnected
                    ? 'Suas contas estão sincronizadas e com webhooks prontos para Automações Sociais (posts, Reels e Lives).'
                    : 'Conecte o Instagram sozinho, apenas o Facebook ou os dois juntos sem colar tokens.'}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <FintechButton
                type="button"
                variant={igConnected ? 'secondary' : 'contrast'}
                size="sm"
                disabled={!canManage}
                onClick={() => startInstagramStandaloneOAuth()}
              >
                <Camera className="w-3.5 h-3.5" />
                <span>{igConnected ? 'Reconectar Instagram' : 'Conectar Instagram'}</span>
              </FintechButton>
              <FintechButton
                type="button"
                variant={fbConnected ? 'secondary' : 'contrast'}
                size="sm"
                disabled={!canManage}
                onClick={() => startMetaOneClickOAuth('facebook_messenger')}
              >
                <MessagesSquare className="w-3.5 h-3.5" />
                <span>{fbConnected ? 'Reconectar Facebook' : 'Conectar Facebook'}</span>
              </FintechButton>
              <FintechButton
                type="button"
                variant="secondary"
                size="sm"
                disabled={!canManage}
                onClick={() => startMetaOneClickOAuth('meta_social')}
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>{bothConnected ? 'Reconectar ambos' : 'Facebook + Instagram'}</span>
              </FintechButton>
            </div>
          </div>
        )
      })()}

      {/* 4-column responsive grid matching Figma Integrations */}
      {visibleApps.length === 0 ? (
        <FintechCard className="py-14 text-center space-y-1">
          <p className="text-[15px] font-semibold text-[var(--crm-text)]">
            Nenhuma integração encontrada
          </p>
          <p className="text-[13px] text-[var(--crm-text-muted)]">
            Ajuste sua busca ou limpe os filtros selecionados.
          </p>
        </FintechCard>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
          {visibleApps.map((app) => {
            const state = getAppState(app)
            const isWaitlisted = waitlist.includes(app.id)

            const isWhatsappCard = app.id === 'whatsapp'
            const cardEl = (
              <FintechCard
                key={isWhatsappCard ? undefined : app.id}
                className={`flex flex-col justify-between gap-5 min-h-[208px] h-full ${
                  isWhatsappCard && state.isAllowed
                    ? 'hover:border-[var(--crm-border-strong)] transition-colors'
                    : ''
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <IntegrationBrandLogo id={app.id} size="md" />
                      <a
                      href={app.docsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      title={`Documentação de ${app.name}`}
                      aria-label={`Documentação de ${app.name}`}
                      className="p-1 rounded-md text-[var(--crm-text-subtle)] hover:text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)] transition-colors"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <h2 className="text-[15px] leading-[20px] font-semibold text-[var(--crm-text)] truncate">
                        {app.name}
                      </h2>
                      {app.availability === 'coming_soon' && (
                        <StatusBadge tone="neutral">Em breve</StatusBadge>
                      )}
                    </div>
                    <p className="text-[13px] leading-[18px] text-[var(--crm-text-muted)] line-clamp-2">
                      {app.description}
                    </p>
                    {state.connected &&
                      typeof state.primaryDto?.publicConfig?.connectedEmail === 'string' &&
                      state.primaryDto.publicConfig.connectedEmail && (
                        <p className="text-[12px] font-medium text-[var(--crm-success-text)] truncate">
                          {state.primaryDto.publicConfig.connectedEmail}
                        </p>
                      )}
                    {state.connected &&
                      typeof state.primaryDto?.publicConfig?.connectedAccountName === 'string' &&
                      state.primaryDto.publicConfig.connectedAccountName && (
                        <p className="text-[12px] font-medium text-[var(--crm-success-text)] truncate">
                          {state.primaryDto.publicConfig.connectedAccountName}
                        </p>
                      )}
                  </div>
                </div>

                {/* Bottom Action Row matching Figma */}
                <div
                  className="flex items-center justify-between gap-2"
                  onClick={(e) => {
                    if (isWhatsappCard) e.stopPropagation()
                  }}
                >
                  {app.availability === 'coming_soon' ? (
                    <>
                      <button
                        type="button"
                        disabled
                        className="h-8 px-3 rounded-lg bg-[var(--crm-surface-2)] border border-[var(--crm-border)] text-[12px] font-semibold text-[var(--crm-text-subtle)] cursor-not-allowed"
                      >
                        Em breve
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleNotify(app.id)}
                        className={`h-8 px-3 rounded-lg text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors border ${
                          isWaitlisted
                            ? 'border-[var(--crm-success)] bg-[var(--crm-success-soft)] text-[var(--crm-success)]'
                            : 'border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                        }`}
                      >
                        {isWaitlisted ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Bell className="w-3.5 h-3.5" />
                        )}
                        <span>{isWaitlisted ? 'Aviso ativo' : 'Avisar-me'}</span>
                      </button>
                    </>
                  ) : !state.isAllowed ? (
                    <>
                      <Link
                        to="/configuracoes?tab=billing"
                        className="h-8 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] hover:border-[var(--crm-border-strong)] text-[12px] font-semibold text-[var(--crm-text)] inline-flex items-center gap-1.5 transition-colors"
                      >
                        <Lock className="w-3.5 h-3.5 text-[var(--crm-text-subtle)]" />
                        <span>{isTrial ? 'Disponível no plano pago' : 'Plano Professional'}</span>
                      </Link>
                      <ToggleSwitch
                        checked={false}
                        disabled
                        onChange={() => undefined}
                        label={
                          isTrial
                            ? `${app.name} está disponível nos planos pagos`
                            : `${app.name} requer plano Professional`
                        }
                      />
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => openAppModal(app)}
                        className={`h-8 px-3.5 rounded-lg text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                          state.connected
                            ? 'bg-[var(--crm-success-soft)] text-[var(--crm-success-text)] border border-[rgba(40,127,110,0.4)] hover:brightness-95'
                            : 'bg-[var(--crm-surface-3)] text-[var(--crm-text)] border border-[var(--crm-border-strong)] hover:bg-[var(--crm-primary-pill)] hover:text-[var(--crm-primary-pill-fg)]'
                        }`}
                      >
                        {state.connected && <Check className="w-3.5 h-3.5 shrink-0" />}
                        <span>
                          {app.id === 'google_business'
                            ? state.connected
                              ? 'Gerenciar perfil e avaliações'
                              : 'Conectar'
                            : app.id === 'custom_form'
                              ? 'Configurar formulários'
                              : state.connected
                                ? 'Conectado'
                                : 'Conectar'}
                        </span>
                      </button>

                      <ToggleSwitch
                        checked={state.connected && state.syncEnabled}
                        disabled={!canManage}
                        onChange={(next) => void handleCardToggle(app, next)}
                        label={`Ativar ou pausar ${app.name}`}
                      />
                    </>
                  )}
                </div>
              </FintechCard>
            )
            if (isWhatsappCard) {
              return (
                <div
                  key={app.id}
                  data-tour-focus="integracoes-whatsapp-card"
                  onClick={state.isAllowed ? () => setWhatsappModalOpen(true) : undefined}
                  role={state.isAllowed ? 'button' : undefined}
                  tabIndex={state.isAllowed ? 0 : undefined}
                  onKeyDown={
                    state.isAllowed
                      ? (e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            setWhatsappModalOpen(true)
                          }
                        }
                      : undefined
                  }
                  className={state.isAllowed ? 'cursor-pointer h-full' : 'h-full'}
                >
                  {cardEl}
                </div>
              )
            }
            return cardEl
          })}
        </div>
      )}

      {/* Integration Config & Live Test Modal */}
      {activeApp && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          onClick={() => setActiveApp(null)}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-label={`Configurar ${activeApp.name}`}
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveIntegration}
            className="w-full max-w-[520px] rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-6 space-y-5 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <IntegrationBrandLogo id={activeApp.id} size="md" />
                <div className="min-w-0">
                  <h3 className="text-[18px] font-semibold text-[var(--crm-text)] truncate">
                    {activeApp.name}
                  </h3>
                  {activeApp.scopes && (
                    <p className="text-[12px] text-[var(--crm-text-muted)]">
                      Escopo mínimo: {activeApp.scopes}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveApp(null)}
                aria-label="Fechar"
                className="p-1 rounded-lg text-[var(--crm-text-subtle)] hover:text-[var(--crm-text)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!canManage && (
              <div className="rounded-lg border border-[rgba(255,189,76,0.3)] bg-[var(--crm-warning-soft)] px-3.5 py-2.5 text-[12px] text-[var(--crm-warning-text)]">
                Somente Owner e Admin podem conectar ou desconectar integrações.
              </div>
            )}

            {(selectedChannel === 'google_calendar' || selectedChannel === 'google_sheets') && (
              <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] p-4 space-y-3">
                <div className="space-y-1">
                  <p className="text-[14px] font-semibold text-[var(--crm-text)]">
                    Conectar com sua conta Google
                  </p>
                  <p className="text-[12px] text-[var(--crm-text-muted)]">
                    Escolha apenas seu e-mail Google para autorizar o acesso, sem copiar ou colar tokens.
                  </p>
                </div>
                {typeof activeChannelDto?.publicConfig?.connectedEmail === 'string' &&
                  activeChannelDto.publicConfig.connectedEmail && (
                    <div className="flex items-center gap-2 text-[12px] text-[var(--crm-success-text)]">
                      <Check className="w-4 h-4 shrink-0" />
                      <span>
                        Conectado como <strong>{activeChannelDto.publicConfig.connectedEmail}</strong>
                      </span>
                    </div>
                  )}
                <FintechButton
                  type="button"
                  variant="contrast"
                  disabled={!canManage}
                  onClick={() => {
                    const params = new URLSearchParams({
                      app: selectedChannel,
                      tenant_id: currentTenant?.id || '',
                    })
                    if (currentTenant?.organization_id) {
                      params.set('org_id', currentTenant.organization_id)
                    }
                    window.location.assign(`/api/integrations/google/start?${params.toString()}`)
                  }}
                  className="w-full"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>
                    {activeChannelDto?.status === 'connected'
                      ? 'Reconectar com Google'
                      : 'Continuar com Google'}
                  </span>
                </FintechButton>
                {selectedChannel === 'google_sheets' && activeChannelDto?.status === 'connected' && (
                  <FintechButton
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      setActiveApp(null)
                      setSheetsPreviewOpen(true)
                    }}
                    className="w-full"
                  >
                    <Table2 className="w-4 h-4" />
                    <span>Pré-visualizar planilha e configurar IA</span>
                  </FintechButton>
                )}
              </div>
            )}

            {selectedChannel === 'instagram_direct' && (
              <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] p-4 space-y-3">
                <div className="space-y-1">
                  <p className="text-[14px] font-semibold text-[var(--crm-text)]">
                    Conectar Instagram em 1 clique
                  </p>
                  <p className="text-[12px] text-[var(--crm-text-muted)]">
                    Conecte diretamente sua conta profissional do Instagram sem precisar de Página do Facebook, ativando webhooks de comentários, Lives e Direct automaticamente.
                  </p>
                </div>
                {typeof activeChannelDto?.publicConfig?.connectedAccountName === 'string' &&
                  activeChannelDto.publicConfig.connectedAccountName && (
                    <div className="flex items-center gap-2 text-[12px] text-[var(--crm-success-text)]">
                      <Check className="w-4 h-4 shrink-0" />
                      <span>
                        Conectado como <strong>{activeChannelDto.publicConfig.connectedAccountName}</strong>
                      </span>
                    </div>
                  )}
                <FintechButton
                  type="button"
                  variant="contrast"
                  disabled={!canManage}
                  onClick={() => startInstagramStandaloneOAuth()}
                  className="w-full"
                >
                  <Camera className="w-4 h-4" />
                  <span>
                    {activeChannelDto?.status === 'connected'
                      ? 'Reconectar Instagram'
                      : 'Continuar com Instagram (sem precisar do Facebook)'}
                  </span>
                </FintechButton>
                <FintechButton
                  type="button"
                  variant="secondary"
                  disabled={!canManage}
                  onClick={() => startMetaOneClickOAuth('instagram_direct')}
                  className="w-full"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>Ou conectar via Página do Facebook (Facebook + Instagram)</span>
                </FintechButton>
              </div>
            )}

            {selectedChannel === 'tiktok_business' && (
              <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] p-4 space-y-3">
                <div className="space-y-1">
                  <p className="text-[14px] font-semibold text-[var(--crm-text)]">
                    Conectar TikTok for Business em 1 clique
                  </p>
                  <p className="text-[12px] text-[var(--crm-text-muted)]">
                    Autorize sua conta comercial do TikTok para receber Lead Ads instantâneos via webhook e ativar o atendimento por IA nas DMs respeitando a janela de 48h.
                  </p>
                </div>
                {typeof activeChannelDto?.publicConfig?.tiktokBusinessId === 'string' &&
                  activeChannelDto.publicConfig.tiktokBusinessId && (
                    <div className="flex items-center gap-2 text-[12px] text-[var(--crm-success-text)]">
                      <Check className="w-4 h-4 shrink-0" />
                      <span>
                        Business ID: <strong>{activeChannelDto.publicConfig.tiktokBusinessId}</strong>
                        {typeof activeChannelDto.publicConfig.advertiserCount === 'number'
                          ? ` (${activeChannelDto.publicConfig.advertiserCount} conta(s) de anúncios)`
                          : ''}
                      </span>
                    </div>
                  )}
                <FintechButton
                  type="button"
                  variant="contrast"
                  disabled={!canManage}
                  onClick={() => startTikTokOAuth()}
                  className="w-full"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>
                    {activeChannelDto?.status === 'connected'
                      ? 'Reconectar TikTok Business'
                      : 'Conectar TikTok Business'}
                  </span>
                </FintechButton>
              </div>
            )}

            {selectedChannel === 'facebook_messenger' && (
              <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] p-4 space-y-3">
                <div className="space-y-1">
                  <p className="text-[14px] font-semibold text-[var(--crm-text)]">
                    Conectar Facebook Messenger em 1 clique
                  </p>
                  <p className="text-[12px] text-[var(--crm-text-muted)]">
                    Escolha sua Página do Facebook para ativar o Messenger e automações de comentários. Não exige conta do Instagram.
                  </p>
                </div>
                {typeof activeChannelDto?.publicConfig?.connectedAccountName === 'string' &&
                  activeChannelDto.publicConfig.connectedAccountName && (
                    <div className="flex items-center gap-2 text-[12px] text-[var(--crm-success-text)]">
                      <Check className="w-4 h-4 shrink-0" />
                      <span>
                        Conectado como <strong>{activeChannelDto.publicConfig.connectedAccountName}</strong>
                      </span>
                    </div>
                  )}
                <FintechButton
                  type="button"
                  variant="contrast"
                  disabled={!canManage}
                  onClick={() => startMetaOneClickOAuth('facebook_messenger')}
                  className="w-full"
                >
                  <MessagesSquare className="w-4 h-4" />
                  <span>
                    {activeChannelDto?.status === 'connected'
                      ? 'Reconectar Facebook'
                      : 'Continuar com Facebook'}
                  </span>
                </FintechButton>
              </div>
            )}

            {selectedChannel === 'meta_ads' && (
              <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] p-4 space-y-3">
                <div className="space-y-1">
                  <p className="text-[14px] font-semibold text-[var(--crm-text)]">
                    Conectar Meta Ads em 1 clique
                  </p>
                  <p className="text-[12px] text-[var(--crm-text-muted)]">
                    Autorize sua conta de anúncios para importar investimento real, cliques, impressões, CPA e nomes reais das campanhas diretamente na página Ofertas.
                  </p>
                </div>
                {typeof activeChannelDto?.publicConfig?.connectedAccountName === 'string' &&
                  activeChannelDto.publicConfig.connectedAccountName && (
                    <div className="flex items-center gap-2 text-[12px] text-[var(--crm-success-text)]">
                      <Check className="w-4 h-4 shrink-0" />
                      <span>
                        Conectado como <strong>{activeChannelDto.publicConfig.connectedAccountName}</strong>
                      </span>
                    </div>
                  )}
                <FintechButton
                  type="button"
                  variant="contrast"
                  disabled={!canManage}
                  onClick={() => startMetaOneClickOAuth('meta_ads')}
                  className="w-full"
                >
                  <BarChart3 className="w-4 h-4" />
                  <span>
                    {activeChannelDto?.status === 'connected'
                      ? 'Reconectar Meta Ads'
                      : 'Continuar com Meta Ads'}
                  </span>
                </FintechButton>
              </div>
            )}

            {selectedChannel === 'google_calendar' || selectedChannel === 'google_sheets' ? (
              <details className="rounded-xl border border-[var(--crm-border)] px-4 py-3 space-y-3">
                <summary className="text-[13px] font-medium text-[var(--crm-text-muted)] cursor-pointer select-none">
                  Configurações da {selectedChannel === 'google_sheets' ? 'planilha' : 'agenda'} e token manual (opcional)
                </summary>
                <div className="space-y-3.5 pt-3">
                  {activeFields.map((field) => (
                    <div key={field.name} className="space-y-1.5">
                      <label className="block text-[13px] font-medium text-[var(--crm-text)]">
                        {field.label}
                      </label>
                      <input
                        type={field.type}
                        required={false}
                        value={draftConfig[field.name] || ''}
                        placeholder={
                          field.type === 'password' && activeChannelDto?.secretsMasked?.[field.name]
                            ? `Salvo (${activeChannelDto.secretsMasked[field.name]}). Deixe em branco para manter`
                            : field.placeholder
                        }
                        disabled={!canManage}
                        onChange={(e) =>
                          setDraftConfig((prev) => ({ ...prev, [field.name]: e.target.value }))
                        }
                        className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-subtle)] focus:outline-none focus:border-[var(--crm-accent)] disabled:opacity-60"
                      />
                      {field.helper && (
                        <p className="text-[12px] text-[var(--crm-text-muted)]">{field.helper}</p>
                      )}
                    </div>
                  ))}
                </div>
              </details>
            ) : selectedChannel === 'instagram_direct' || selectedChannel === 'facebook_messenger' || selectedChannel === 'meta_ads' ? (
              <details className="rounded-xl border border-[var(--crm-border)] px-4 py-3 space-y-3">
                <summary className="text-[13px] font-medium text-[var(--crm-text-muted)] cursor-pointer select-none">
                  Configuração avançada / tokens manuais (opcional)
                </summary>
                <div className="space-y-3.5 pt-3">
                  {activeFields.map((field) => (
                    <div key={field.name} className="space-y-1.5">
                      <label className="block text-[13px] font-medium text-[var(--crm-text)]">
                        {field.label}
                      </label>
                      <input
                        type={field.type}
                        required={false}
                        value={draftConfig[field.name] || ''}
                        placeholder={
                          field.type === 'password' && activeChannelDto?.secretsMasked?.[field.name]
                            ? `Salvo (${activeChannelDto.secretsMasked[field.name]}). Deixe em branco para manter`
                            : field.placeholder
                        }
                        disabled={!canManage}
                        onChange={(e) =>
                          setDraftConfig((prev) => ({ ...prev, [field.name]: e.target.value }))
                        }
                        className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-subtle)] focus:outline-none focus:border-[var(--crm-accent)] disabled:opacity-60"
                      />
                      {field.helper && (
                        <p className="text-[12px] text-[var(--crm-text-muted)]">{field.helper}</p>
                      )}
                    </div>
                  ))}
                </div>
              </details>
            ) : (
              <div className="space-y-3.5">
                {activeFields.map((field) => (
                  <div key={field.name} className="space-y-1.5">
                    <label className="block text-[13px] font-medium text-[var(--crm-text)]">
                      {field.label}
                    </label>
                    <input
                      type={field.type}
                      required={field.required && !activeChannelDto?.secretsMasked?.[field.name]}
                      value={draftConfig[field.name] || ''}
                      placeholder={
                        field.type === 'password' && activeChannelDto?.secretsMasked?.[field.name]
                          ? `Salvo (${activeChannelDto.secretsMasked[field.name]}). Deixe em branco para manter`
                          : field.placeholder
                      }
                      disabled={!canManage}
                      onChange={(e) =>
                        setDraftConfig((prev) => ({ ...prev, [field.name]: e.target.value }))
                      }
                      className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-subtle)] focus:outline-none focus:border-[var(--crm-accent)] disabled:opacity-60"
                    />
                    {field.helper && (
                      <p className="text-[12px] text-[var(--crm-text-muted)]">{field.helper}</p>
                    )}
                  </div>
                ))}
              </div>
            )}

            {activeChannelDto?.webhookUrl && (
              <div className="space-y-1.5 pt-1">
                <p className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                  URL de Webhook (copiar para o provedor)
                </p>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={activeChannelDto.webhookUrl}
                    className="flex-1 h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-bg)] text-[12px] text-[var(--crm-text-muted)]"
                  />
                  <FintechButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      navigator.clipboard.writeText(activeChannelDto.webhookUrl || '')
                      toast.success('URL de Webhook copiada!')
                    }}
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </FintechButton>
                </div>
              </div>
            )}

            {testResult && (
              <div
                className={`rounded-lg border px-3.5 py-2.5 text-[13px] ${
                  testResult.ok
                    ? 'border-[rgba(64,196,170,0.3)] bg-[var(--crm-success-soft)] text-[var(--crm-success)]'
                    : 'border-[rgba(223,28,65,0.3)] bg-[var(--crm-danger-soft)] text-[var(--crm-danger-text)]'
                }`}
              >
                {testResult.message}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--crm-border)]">
              <div>
                {activeChannelDto?.status === 'connected' && canManage && (
                  <FintechButton
                    type="button"
                    variant="dangerOutline"
                    size="sm"
                    onClick={() =>
                      setDisconnectTarget({ app: activeApp, channel: selectedChannel })
                    }
                  >
                    Desconectar
                  </FintechButton>
                )}
              </div>

              <div className="flex items-center gap-2">
                <FintechButton
                  type="button"
                  variant="secondary"
                  loading={testing}
                  disabled={!canManage}
                  onClick={() => void handleTestConnection()}
                >
                  Testar conexão
                </FintechButton>
                <FintechButton type="submit" variant="contrast" loading={saving} disabled={!canManage}>
                  Salvar e conectar
                </FintechButton>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Private Flowik Extensions (visible exclusively to super-admin) */}
      {profile?.is_super_admin ? <ExtensionsSection /> : null}

      <WhatsAppConnectionsModal
        open={whatsappModalOpen}
        onClose={() => setWhatsappModalOpen(false)}
        onChanged={() => {
          void loadIntegrations({ silent: true })
        }}
      />

      {/* Google Business Profile Panel */}
      {gbpPanelOpen && (
        <GoogleBusinessPanel onClose={() => setGbpPanelOpen(false)} />
      )}

      {/* Custom Email Domain Panel */}
      {emailPanelOpen && (
        <CustomEmailPanel onClose={() => setEmailPanelOpen(false)} />
      )}
      {formBuilderOpen && (
        <CustomFormBuilderModal onClose={() => setFormBuilderOpen(false)} />
      )}

      {/* Google Sheets Preview & AI Read/Write Modal */}
      {sheetsPreviewOpen && (
        <GoogleSheetsPreviewModal onClose={() => setSheetsPreviewOpen(false)} />
      )}

      {/* Disconnect Confirmation Modal */}
      {disconnectTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          onClick={() => setDisconnectTarget(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Confirmar desconexão"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[400px] rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-6 space-y-4"
          >
            <h3 className="text-[18px] font-semibold text-[var(--crm-text)]">
              Desconectar {disconnectTarget.app.name}?
            </h3>
            <p className="text-[13px] text-[var(--crm-text-muted)]">
              As credenciais criptografadas serão removidas e a sincronização será interrompida até uma nova conexão.
            </p>
            <div className="flex justify-end gap-2 pt-1">
              <FintechButton
                type="button"
                variant="secondary"
                onClick={() => setDisconnectTarget(null)}
              >
                Cancelar
              </FintechButton>
              <FintechButton
                type="button"
                variant="danger"
                loading={disconnecting}
                onClick={() => void handleConfirmDisconnect()}
              >
                Desconectar
              </FintechButton>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
