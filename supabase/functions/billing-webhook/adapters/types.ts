export type NormalizedBillingEventType =
  | 'pagamento_aprovado'
  | 'assinatura_ativada'
  | 'renovacao'
  | 'pagamento_atrasado'
  | 'cancelamento'
  | 'reembolso'
  | 'chargeback'
  | 'ignorado'

export interface NormalizedBillingEvent {
  provider: string
  event_id: string
  tipo: NormalizedBillingEventType
  tenant_id?: string | null
  organization_id?: string | null
  email?: string | null
  plano_provider_id?: string | null
  plan_slug?: string | null
  periodo_fim?: string | null
  customer_id?: string | null
  subscription_id?: string | null
  raw?: unknown
}

export type AdapterResult =
  | { ok: true; event: NormalizedBillingEvent }
  | { ok: false; status: number; error: string }
