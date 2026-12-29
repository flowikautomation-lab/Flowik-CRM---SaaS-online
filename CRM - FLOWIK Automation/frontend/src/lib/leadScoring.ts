export interface LeadScoreInput {
  lead_temperature?: string | null
  comprou?: boolean | null
  valor_estimado?: number | null
  ultima_msg_em?: string | null
  nao_lidas?: number | null
  empresa?: string | null
  canal?: string | null
  tags?: string[] | null
  hasAudio?: boolean
  hasAppointment?: boolean
  intent_summary?: string | null
}

export interface LeadScoreResult {
  score: number
  tier: 'quente' | 'morno' | 'frio'
  badgeClass: string
  reasons: string[]
}

export function computeLeadScore(input: LeadScoreInput): LeadScoreResult {
  let score = 20
  const reasons: string[] = []

  if (input.comprou) {
    score = 100
    return {
      score,
      tier: 'quente',
      badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
      reasons: ['Cliente já converteu'],
    }
  }

  // Temperature signal
  if (input.lead_temperature === 'quente') {
    score += 30
    reasons.push('Temperatura quente (+30)')
  } else if (input.lead_temperature === 'morno') {
    score += 14
    reasons.push('Temperatura morna (+14)')
  }

  // Recency signal
  if (input.ultima_msg_em) {
    const hoursAgo = (Date.now() - new Date(input.ultima_msg_em).getTime()) / 3_600_000
    if (hoursAgo <= 2) {
      score += 20
      reasons.push('Interagiu há menos de 2h (+20)')
    } else if (hoursAgo <= 24) {
      score += 12
      reasons.push('Interagiu nas últimas 24h (+12)')
    } else if (hoursAgo <= 72) {
      score += 5
      reasons.push('Interagiu nos últimos 3 dias (+5)')
    } else if (hoursAgo > 168) {
      score -= 10
      reasons.push('Sem interação há mais de 7 dias (-10)')
    }
  }

  // Unread inbound intent
  if ((input.nao_lidas || 0) > 0) {
    score += 10
    reasons.push('Aguardando resposta (+10)')
  }

  // Deal value
  const val = Number(input.valor_estimado || 0)
  if (val >= 1000) {
    score += 12
    reasons.push('Ticket estimado alto (+12)')
  } else if (val > 0) {
    score += 6
    reasons.push('Valor estimado informado (+6)')
  }

  // Profile richness & tags (UTM / oferta / agendamento)
  if (input.empresa) {
    score += 5
    reasons.push('Empresa identificada (+5)')
  }
  const tagsLower = (input.tags || []).map((t) => String(t).toLowerCase())
  if (tagsLower.some((t) => t.includes('checkout') || t.includes('oferta') || t.includes('camp:'))) {
    score += 10
    reasons.push('Veio de campanha/oferta (+10)')
  }
  if (tagsLower.some((t) => t.includes('agendamento'))) {
    score += 15
    reasons.push('Possui agendamento (+15)')
  }

  if (input.hasAudio) {
    score += 8
    reasons.push('Enviou áudio (+8)')
  }
  if (input.hasAppointment) {
    score += 15
    reasons.push('Reunião marcada (+15)')
  }

  const clamped = Math.max(0, Math.min(100, Math.round(score)))
  if (clamped >= 70) {
    return {
      score: clamped,
      tier: 'quente',
      badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
      reasons,
    }
  }
  if (clamped >= 40) {
    return {
      score: clamped,
      tier: 'morno',
      badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
      reasons,
    }
  }
  return {
    score: clamped,
    tier: 'frio',
    badgeClass: 'bg-[var(--crm-surface-2)] text-[var(--crm-text-muted)] border-[var(--crm-border)]',
    reasons,
  }
}
