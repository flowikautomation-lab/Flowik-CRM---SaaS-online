export interface MetaAdTargetingDTO {
  ageMin?: number | null
  ageMax?: number | null
  genders?: string[]
  locations?: string[]
  interests?: string[]
  behaviors?: string[]
  customAudiences?: string[]
  lookalikeAudiences?: string[]
  placements?: string[]
}

export interface MetaAdPageMetaTagsDTO {
  title?: string
  description?: string
  ogTitle?: string
  ogDescription?: string
  keywords?: string
}

export interface MetaAdInsightsDTO {
  spend?: number
  impressions?: number
  clicks?: number
  ctr?: number
  cpc?: number
  cpm?: number
  reach?: number
}

export interface MetaAdCatalogItem {
  id?: string
  ad_account_id: string
  campaign_id: string
  campaign_name: string
  campaign_objective?: string | null
  campaign_status?: string | null
  adset_id: string
  adset_name: string
  adset_status?: string | null
  ad_id: string
  ad_name: string
  ad_status: string
  creative_id?: string | null
  creative_title?: string | null
  creative_body?: string | null
  creative_description?: string | null
  creative_cta?: string | null
  creative_thumbnail_url?: string | null
  destination_url?: string | null
  url_tags?: string | null
  utm_params?: Record<string, string>
  page_meta_tags?: MetaAdPageMetaTagsDTO
  targeting?: MetaAdTargetingDTO
  insights?: MetaAdInsightsDTO
  last_synced_at?: string
}

export interface ReturnModalState {
  open: boolean
  status: 'success' | 'error'
  accountName?: string
  errorTitle?: string
  errorMessage?: string
  syncState?: 'idle' | 'syncing' | 'done' | 'error'
  syncedCount?: number
  activeCount?: number
  syncError?: string
}

export function formatAdMoney(value: number, currency = 'BRL'): string {
  try {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: currency || 'BRL',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value)
  } catch {
    return `R$ ${value.toFixed(2)}`
  }
}
