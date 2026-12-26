export interface StageLike {
  id: string
  nome: string
  cor: string
  icone: string
  event_name: string
  url_match?: string | null
  ordem: number
  is_conversao: boolean
}

export interface OfferEventDetail {
  id: string
  session_id: string
  stage_id: string | null
  event_name: string
  page_url: string | null
  properties?: Record<string, unknown> | null
  created_at: string
  ad_id?: string | null
}

export const CALM_WORKFLOW_COLORS = [
  { hex: '#0F172A', label: 'Grafite' },
  { hex: '#2563EB', label: 'Azul' },
  { hex: '#0D9488', label: 'Verde' },
  { hex: '#D97706', label: 'Âmbar' },
] as const

export const TRIGGER_MODE_OPTIONS = [
  { id: 'url', label: 'Acessou uma página (URL)' },
  { id: 'form', label: 'Enviou um formulário' },
  { id: 'click', label: 'Clicou em um botão' },
  { id: 'purchase', label: 'Compra / Pagamento confirmado' },
  { id: 'checkout', label: 'Abriu o checkout' },
  { id: 'custom', label: 'Evento personalizado (avançado)' },
] as const

export type TriggerMode = (typeof TRIGGER_MODE_OPTIONS)[number]['id']

export function inferTriggerMode(stage: { event_name: string; url_match?: string | null }): TriggerMode {
  const ev = String(stage.event_name || '').toLowerCase()
  const hasUrl = Boolean(String(stage.url_match || '').trim())
  if (hasUrl && (ev === 'page_view' || ev.startsWith('visit_') || ev.startsWith('page_'))) return 'url'
  if (ev === 'lead_form' || ev === 'form_submit') return 'form'
  if (ev === 'cta_click') return 'click'
  if (ev === 'purchase' || ev === 'paid') return 'purchase'
  if (ev === 'initiate_checkout' || ev === 'checkout') return 'checkout'
  if (hasUrl) return 'url'
  return 'custom'
}

export function extractPagePath(pageUrl: string | null | undefined): string {
  const raw = String(pageUrl || '').trim()
  if (!raw) return '/'
  try {
    const parsed = new URL(raw)
    return parsed.pathname || '/'
  } catch {
    if (raw.startsWith('/')) return raw.split('?')[0].split('#')[0] || '/'
    return '/'
  }
}

const FRIENDLY_PATH_MAP: Array<[RegExp, string]> = [
  [/^\/$/, 'Página inicial'],
  [/^\/features|^\/funcionalidades/, 'Funcionalidades'],
  [/^\/pricing|^\/planos|^\/precos/, 'Planos e preços'],
  [/^\/ai(\/|$)/, 'IA no CRM'],
  [/^\/about|^\/sobre/, 'Sobre'],
  [/^\/contact|^\/contato/, 'Contato'],
  [/^\/checkout|^\/pagamento/, 'Checkout'],
  [/^\/obrigado|^\/thank|^\/assinatura-ativa|^\/sucesso/, 'Obrigado / Compra'],
  [/^\/login|^\/entrar/, 'Login'],
  [/^\/register|^\/cadastro/, 'Cadastro'],
  [/^\/onboarding/, 'Onboarding'],
  [/^\/blog/, 'Blog'],
  [/^\/vsl|^\/video|^\/aula/, 'VSL / Vídeo'],
]

export function friendlyPageLabel(
  path: string | null | undefined,
  title?: string | null | undefined
): string {
  const cleanPath = (path || '/').split('?')[0].split('#')[0].replace(/\/+$/, '') || '/'
  for (const [re, label] of FRIENDLY_PATH_MAP) {
    if (re.test(cleanPath.toLowerCase())) return label
  }
  if (title && String(title).trim().length > 0 && String(title).trim().length <= 42) {
    return String(title).split('|')[0].split('—')[0].trim()
  }
  const seg = cleanPath.split('/').filter(Boolean).pop()
  if (!seg) return 'Página inicial'
  return seg
    .replace(/[-_]+/g, ' ')
    .replace(/^\w/, (c) => c.toUpperCase())
}

export function describeStageTrigger(stage: {
  event_name: string
  url_match?: string | null
  is_conversao?: boolean
}): string {
  const url = String(stage.url_match || '').trim()
  const ev = String(stage.event_name || '').toLowerCase()
  if (url) return `Quando acessa ${url}`
  if (ev === 'lead_form' || ev === 'form_submit') return 'Ao enviar um formulário'
  if (ev === 'initiate_checkout' || ev === 'checkout') return 'Ao abrir o checkout'
  if (ev === 'purchase' || stage.is_conversao) return 'Pagamento ou compra confirmada'
  if (ev === 'cta_click') return 'Ao clicar em um botão'
  if (ev === 'view_vsl') return 'Ao ver a VSL ou vídeo'
  if (ev === 'view_offer') return 'Ao acessar oferta ou planos'
  return `Gatilho: ${ev || 'evento'}`
}

export function humanizeEvent(
  eventName: string,
  pageUrl?: string | null,
  properties?: Record<string, unknown> | null
): string {
  const ev = String(eventName || '').toLowerCase()
  const props = properties || {}
  const path =
    typeof props.page_path === 'string' && props.page_path.trim()
      ? props.page_path.trim()
      : extractPagePath(pageUrl)
  const title = typeof props.page_title === 'string' ? props.page_title : null
  const label = friendlyPageLabel(path, title)

  if (ev === 'page_view') return `Visitou ${label}`
  if (ev === 'scroll_depth') {
    const pct = Number(props.scroll_pct || props.max_scroll || 0)
    return pct > 0 ? `Rolou ${pct}% em ${label}` : `Rolou a página ${label}`
  }
  if (ev === 'cta_click') {
    const btn = typeof props.label === 'string' ? props.label.trim().slice(0, 32) : ''
    return btn ? `Clicou em "${btn}"` : `Clicou em botão em ${label}`
  }
  if (ev === 'lead_form' || ev === 'form_submit') return `Preencheu formulário em ${label}`
  if (ev === 'identify') return 'Identificou contato'
  if (ev === 'page_exit') {
    const sec = Number(props.time_on_page_sec || 0)
    return sec >= 2 ? `Permaneceu ${sec}s em ${label}` : `Saiu de ${label}`
  }
  if (ev === 'initiate_checkout' || ev === 'checkout') return 'Abriu o checkout'
  if (ev === 'purchase' || ev === 'paid') return 'Compra confirmada'
  if (ev === 'view_vsl') return 'Assistiu à VSL'
  if (ev === 'view_offer') return 'Viu a oferta'
  return eventName
}

export interface WorkflowTemplatePreset {
  id: string
  name: string
  description: string
  stages: Array<{
    nome: string
    cor: string
    icone: string
    event_name: string
    url_match: string
    is_conversao: boolean
  }>
}

export const WORKFLOW_TEMPLATES: WorkflowTemplatePreset[] = [
  {
    id: 'saas',
    name: 'Site / SaaS',
    description: 'Ideal para flowik.online e sites com planos',
    stages: [
      { nome: 'Página inicial', cor: '#0F172A', icone: 'Eye', event_name: 'page_home', url_match: '/', is_conversao: false },
      { nome: 'Funcionalidades', cor: '#2563EB', icone: 'Activity', event_name: 'view_features', url_match: '/features, /funcionalidades, /ai', is_conversao: false },
      { nome: 'Planos e preços', cor: '#D97706', icone: 'Target', event_name: 'view_pricing', url_match: '/pricing, /planos', is_conversao: false },
      { nome: 'Checkout', cor: '#2563EB', icone: 'ShoppingCart', event_name: 'initiate_checkout', url_match: '/checkout', is_conversao: false },
      { nome: 'Assinou', cor: '#0D9488', icone: 'CheckCircle2', event_name: 'purchase', url_match: '/assinatura-ativa, /obrigado', is_conversao: true },
    ],
  },
  {
    id: 'institucional',
    name: 'Site institucional',
    description: 'Para empresas, clínicas, escritórios e serviços',
    stages: [
      { nome: 'Entrada no site', cor: '#0F172A', icone: 'Eye', event_name: 'page_home', url_match: '/', is_conversao: false },
      { nome: 'Sobre / Serviços', cor: '#2563EB', icone: 'FileText', event_name: 'view_about', url_match: '/sobre, /about, /servicos', is_conversao: false },
      { nome: 'Enviou contato', cor: '#D97706', icone: 'MousePointerClick', event_name: 'lead_form', url_match: '/contato, /contact', is_conversao: true },
    ],
  },
  {
    id: 'vsl',
    name: 'VSL / Infoproduto',
    description: 'Funil clássico de vídeo, oferta e compra',
    stages: [
      { nome: 'Viu a VSL', cor: '#0F172A', icone: 'PlayCircle', event_name: 'view_vsl', url_match: '/vsl, /video', is_conversao: false },
      { nome: 'Viu a Oferta', cor: '#2563EB', icone: 'Eye', event_name: 'view_offer', url_match: '/oferta, /pricing', is_conversao: false },
      { nome: 'Formulário', cor: '#D97706', icone: 'FileText', event_name: 'lead_form', url_match: '', is_conversao: false },
      { nome: 'Checkout', cor: '#2563EB', icone: 'ShoppingCart', event_name: 'initiate_checkout', url_match: '/checkout', is_conversao: false },
      { nome: 'Comprou', cor: '#0D9488', icone: 'CheckCircle2', event_name: 'purchase', url_match: '/obrigado', is_conversao: true },
    ],
  },
  {
    id: 'ecommerce',
    name: 'Loja / E-commerce',
    description: 'Vitrine, produto, carrinho e pedido pago',
    stages: [
      { nome: 'Vitrine', cor: '#0F172A', icone: 'Eye', event_name: 'page_home', url_match: '/', is_conversao: false },
      { nome: 'Produto', cor: '#2563EB', icone: 'Target', event_name: 'view_product', url_match: '/produto, /product', is_conversao: false },
      { nome: 'Carrinho / Checkout', cor: '#D97706', icone: 'ShoppingCart', event_name: 'initiate_checkout', url_match: '/carrinho, /checkout', is_conversao: false },
      { nome: 'Pedido pago', cor: '#0D9488', icone: 'CheckCircle2', event_name: 'purchase', url_match: '/obrigado, /pedido', is_conversao: true },
    ],
  },
]

export interface DetectedPageStat {
  path: string
  label: string
  views: number
  uniqueVisitors: number
  liveVisitors: number
  maxScrollAvg: number
  lastSeenAt: string
}

export function buildDetectedPages(
  events: OfferEventDetail[],
  nowMs: number,
  liveWindowMs = 90_000
): DetectedPageStat[] {
  const byPath = new Map<
    string,
    {
      path: string
      title: string | null
      views: number
      visitors: Set<string>
      liveVisitors: Set<string>
      scrollSum: number
      scrollCount: number
      lastSeenAt: string
    }
  >()

  for (const ev of events) {
    const props = ev.properties || {}
    const rawPath =
      typeof props.page_path === 'string' && props.page_path.trim()
        ? props.page_path.trim()
        : extractPagePath(ev.page_url)
    const path = rawPath.split('?')[0].split('#')[0].replace(/\/+$/, '') || '/'
    const title = typeof props.page_title === 'string' ? props.page_title : null

    const entry = byPath.get(path) || {
      path,
      title,
      views: 0,
      visitors: new Set<string>(),
      liveVisitors: new Set<string>(),
      scrollSum: 0,
      scrollCount: 0,
      lastSeenAt: ev.created_at,
    }

    if (!entry.title && title) entry.title = title
    entry.visitors.add(ev.session_id)
    if (ev.event_name === 'page_view') entry.views += 1
    if (ev.created_at > entry.lastSeenAt) entry.lastSeenAt = ev.created_at
    const seenMs = new Date(ev.created_at).getTime()
    if (Number.isFinite(seenMs) && nowMs - seenMs <= liveWindowMs) {
      entry.liveVisitors.add(ev.session_id)
    }
    const scrollVal = Number(props.scroll_pct ?? props.max_scroll ?? 0)
    if (scrollVal > 0 && scrollVal <= 100) {
      entry.scrollSum += scrollVal
      entry.scrollCount += 1
    }

    byPath.set(path, entry)
  }

  return Array.from(byPath.values())
    .map((e) => ({
      path: e.path,
      label: friendlyPageLabel(e.path, e.title),
      views: Math.max(e.views, e.visitors.size),
      uniqueVisitors: e.visitors.size,
      liveVisitors: e.liveVisitors.size,
      maxScrollAvg: e.scrollCount > 0 ? Math.round(e.scrollSum / e.scrollCount) : 0,
      lastSeenAt: e.lastSeenAt,
    }))
    .sort((a, b) => b.liveVisitors - a.liveVisitors || b.uniqueVisitors - a.uniqueVisitors || b.views - a.views)
}
