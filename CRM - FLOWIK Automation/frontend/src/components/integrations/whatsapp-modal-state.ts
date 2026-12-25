export const WHATSAPP_RISK_ACK_VERSION = '2026-12-19.v1'

export const WHATSAPP_RISK_ACK_TEXT =
  'Entendo que a conexão por QR code não é oficial do WhatsApp/Meta e pode levar à restrição ou ao bloqueio do número. Vou usar um número dedicado e só enviar mensagens a quem me procurou ou autorizou.'

export const WHATSAPP_QR_DEFAULT_TTL_SECONDS = 20

export const WHATSAPP_GENERIC_ERROR =
  'Não foi possível gerar o QR agora. Tente novamente em instantes.'

export const WHATSAPP_INSTRUCTIONS = [
  'Abra o WhatsApp no celular',
  'Toque em Configurações',
  'Selecione Aparelhos conectados',
  'Toque em Conectar um aparelho',
  'Aponte a câmera para este código',
] as const

export const WHATSAPP_INSTRUCTION_SUMMARY =
  'Abra o WhatsApp no celular > Configurações > Aparelhos conectados > Conectar um aparelho > aponte para este código'

export type WhatsAppServerStatus =
  | 'pending'
  | 'scan_qr'
  | 'connecting'
  | 'connected'
  | 'failed'
  | 'disconnected'

export type WhatsAppModalViewState =
  | 'checking'
  | 'risk_ack'
  | 'loading_qr'
  | 'qr_ready'
  | 'connecting'
  | 'connected'
  | 'error'

export type WhatsAppErrorKind =
  | 'generic'
  | 'expired'
  | 'no_capacity'
  | 'plan_limit'
  | 'rate_limited'
  | 'disconnect_failed'

export interface SafeWhatsAppSession {
  id: string
  displayName?: string | null
  assignedTeamId?: string | null
  assignedTeamName?: string | null
  assignedUserId?: string | null
  assignedUserName?: string | null
  status: WhatsAppServerStatus
  phoneMasked: string | null
  phoneLast4: string | null
  connectedAt: string | null
  lastSeenAt: string | null
  riskAckVersion: string | null
  riskAckAt: string | null
  createdAt: string
}

export function mapRealtimeStatusToServerStatus(raw: unknown): WhatsAppServerStatus | null {
  if (typeof raw !== 'string') return null
  const normalized = raw.trim().toLowerCase()
  switch (normalized) {
    case 'pending':
      return 'pending'
    case 'scan_qr':
    case 'scan_qr_code':
    case 'qr':
      return 'scan_qr'
    case 'connecting':
    case 'starting':
    case 'opening':
    case 'authenticated':
      return 'connecting'
    case 'connected':
    case 'working':
      return 'connected'
    case 'failed':
    case 'error':
    case 'crashed':
      return 'failed'
    case 'disconnected':
    case 'stopped':
    case 'logged_out':
    case 'logout':
      return 'disconnected'
    default:
      return null
  }
}

export function formatMaskedPhoneClient(last4: string | null | undefined): string | null {
  if (!last4 || !/^[0-9]{4}$/.test(last4)) return null
  return `+55 ** *****-${last4}`
}

export function formatConnectedDatePtBr(iso: string | null | undefined): string {
  if (!iso) return 'Agora há pouco'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'Agora há pouco'
  try {
    const day = new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(date)
    const time = new Intl.DateTimeFormat('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(date)
    return `${day} às ${time}`
  } catch {
    return 'Agora há pouco'
  }
}

export function deriveInitialViewFromSession(
  session: SafeWhatsAppSession | null
): WhatsAppModalViewState {
  if (!session || session.status === 'disconnected') {
    return 'risk_ack'
  }
  if (session.status === 'connected') {
    return 'connected'
  }
  if (session.status === 'connecting') {
    return 'connecting'
  }
  if (session.status === 'failed') {
    return 'error'
  }
  // pending / scan_qr
  return session.riskAckAt ? 'loading_qr' : 'risk_ack'
}

export function mapApiFailureToFriendlyMessage(params: {
  status?: number
  code?: string
}): { kind: WhatsAppErrorKind; message: string } {
  if (params.code === 'plan_limit_exceeded') {
    return {
      kind: 'plan_limit',
      message:
        'Limite de números de WhatsApp do seu plano atingido. Atualize seu plano para conectar outro número.',
    }
  }
  if (params.code === 'no_capacity') {
    return {
      kind: 'no_capacity',
      message: WHATSAPP_GENERIC_ERROR,
    }
  }
  if (params.status === 429 || params.code === 'rate_limit_exceeded') {
    return {
      kind: 'rate_limited',
      message: 'Aguarde alguns segundos antes de solicitar um novo código.',
    }
  }
  if (params.code === 'expired') {
    return {
      kind: 'expired',
      message: 'O código QR expirou. Gere um novo código para continuar.',
    }
  }
  if (params.code === 'disconnect_failed') {
    return {
      kind: 'disconnect_failed',
      message: 'Não foi possível desconectar agora. Tente novamente em instantes.',
    }
  }
  return {
    kind: 'generic',
    message: WHATSAPP_GENERIC_ERROR,
  }
}
