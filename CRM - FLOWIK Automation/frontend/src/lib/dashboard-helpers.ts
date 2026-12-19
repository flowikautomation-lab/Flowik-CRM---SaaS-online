export type LeadTemperature = 'quente' | 'morno' | 'frio'
export type PeriodPreset = 90 | 30 | 7 | 1

export interface StageMeta {
  id: string
  nome: string
  cor: string
  ordem: number
  tipo?: string | null
  is_inicial?: boolean | null
}

export interface DashboardContact {
  id: string
  nome: string | null
  telefone: string | null
  avatar_url: string | null
  stage_id: string | null
  valor_estimado: number | null
  ia_pausada: boolean
  nao_lidas: number
  tags: string[] | null
  ultima_msg_em: string | null
  ultima_msg_preview: string | null
  criado_em: string | null
}

const HOT_TAGS = new Set(['quente', 'hot', 'sql', 'fechamento', 'prioridade'])
const WARM_TAGS = new Set(['morno', 'warm', 'mql', 'qualificando', 'em qualificacao'])
const COLD_TAGS = new Set(['frio', 'cold', 'inativo', 'sem interesse'])

export function classifyLeadQualification(
  contact: Pick<DashboardContact, 'tags' | 'valor_estimado' | 'stage_id' | 'ultima_msg_em'>,
  stageMap: Map<string, Pick<StageMeta, 'nome' | 'tipo' | 'is_inicial'>>
): LeadTemperature {
  const tags = (contact.tags || []).map((t) =>
    t
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
  )

  if (tags.some((t) => HOT_TAGS.has(t))) return 'quente'
  if (tags.some((t) => WARM_TAGS.has(t))) return 'morno'
  if (tags.some((t) => COLD_TAGS.has(t))) return 'frio'

  const stage = contact.stage_id ? stageMap.get(contact.stage_id) : undefined
  if (stage) {
    if (stage.tipo === 'ganho') return 'quente'
    if (stage.tipo === 'perdido') return 'frio'
    if (/qualific|propost|agendad|negocia|fech/i.test(stage.nome)) return 'quente'
    if (stage.is_inicial && !contact.ultima_msg_em) return 'frio'
  }

  if (Number(contact.valor_estimado || 0) > 0) return 'quente'
  if (!contact.ultima_msg_em) return 'frio'
  return 'morno'
}

export function formatBrl(value: number): string {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
  })
}

const MONTHS_PT = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
]

export function formatDateRangeLabel(startDate: Date, endDate: Date): string {
  const sd = startDate.getDate()
  const sm = MONTHS_PT[startDate.getMonth()]
  const ed = endDate.getDate()
  const em = MONTHS_PT[endDate.getMonth()]
  const ey = endDate.getFullYear()
  if (startDate.getFullYear() !== ey) {
    return `${sd} ${sm} ${startDate.getFullYear()} – ${ed} ${em} ${ey}`
  }
  return `${sd} ${sm} – ${ed} ${em} ${ey}`
}

export function formatConversationTime(iso: string | null, now = new Date()): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  if (sameDay) {
    return date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  }
  const dd = String(date.getDate()).padStart(2, '0')
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  return `${dd}/${mm}`
}

export function toDateInputValue(date: Date): string {
  const yyyy = date.getFullYear()
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  const dd = String(date.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

export function computePeriodDelta(
  contacts: Array<{ criado_em?: string | null; valor_estimado?: number | null }>,
  days: number,
  now = new Date()
): { currentValue: number; previousValue: number; percentChange: number | null } {
  const msPerDay = 86_400_000
  const endMs = now.getTime()
  const currentStartMs = endMs - days * msPerDay
  const prevStartMs = currentStartMs - days * msPerDay

  let currentValue = 0
  let previousValue = 0

  for (const c of contacts) {
    if (!c.criado_em) continue
    const ts = new Date(c.criado_em).getTime()
    if (Number.isNaN(ts)) continue
    const val = Number(c.valor_estimado || 0)
    if (ts >= currentStartMs && ts <= endMs) {
      currentValue += val
    } else if (ts >= prevStartMs && ts < currentStartMs) {
      previousValue += val
    }
  }

  if (previousValue <= 0) {
    return { currentValue, previousValue, percentChange: null }
  }

  const percentChange = Number((((currentValue - previousValue) / previousValue) * 100).toFixed(1))
  return { currentValue, previousValue, percentChange }
}
