// Shared types & API client for Flowik CRM Chrome Extensions (Manifest V3)
// Zero secrets embedded — all auth uses per-device tokens exchanged from 10-min pairing codes.
// REVISAO_JURIDICA_OBRIGATORIA_ANTES_DO_LANCAMENTO

export type ExtensionSlug = 'meet_assistant' | 'maps_leads'

declare const chrome: {
  storage: {
    local: {
      get: (key: string) => Promise<Record<string, unknown>>
      set: (items: Record<string, unknown>) => Promise<void>
      remove: (key: string) => Promise<void>
    }
  }
}

export const DEFAULT_FUNCTIONS_BASE =
  'https://bwcqmxqgentyrrgkpbfo.supabase.co/functions/v1'

export interface StoredDeviceAuth {
  deviceToken: string
  deviceId: string
  tenantName: string
  extensionSlug: ExtensionSlug
  termAccepted: boolean
  termVersion?: number
  apiBaseUrl: string
}

export interface TermDocument {
  extension_slug: ExtensionSlug
  versao: number
  titulo: string
  texto: string
  publicado_em?: string
  revisao_juridica_pendente?: boolean
}

export function getStorageKey(slug: ExtensionSlug): string {
  return `flowik_ext_auth_${slug}`
}

export async function loadAuth(slug: ExtensionSlug): Promise<StoredDeviceAuth | null> {
  const key = getStorageKey(slug)
  const result = await chrome.storage.local.get(key)
  return (result[key] as StoredDeviceAuth | undefined) || null
}

export async function saveAuth(auth: StoredDeviceAuth): Promise<void> {
  await chrome.storage.local.set({ [getStorageKey(auth.extensionSlug)]: auth })
}

export async function clearAuth(slug: ExtensionSlug): Promise<void> {
  await chrome.storage.local.remove(getStorageKey(slug))
}

export async function callExtensionApi<T>(
  baseUrl: string,
  fnName: string,
  opts: {
    method?: 'GET' | 'POST'
    token?: string
    body?: unknown
    query?: Record<string, string>
  } = {}
): Promise<{ ok: boolean; status: number; data: T & { error?: string; code?: string } }> {
  const url = new URL(`${baseUrl.replace(/\/+$/, '')}/${fnName}`)
  if (opts.query) {
    for (const [k, v] of Object.entries(opts.query)) {
      url.searchParams.set(k, v)
    }
  }
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  }
  if (opts.token) {
    headers['x-extension-token'] = opts.token
  }
  const res = await fetch(url.toString(), {
    method: opts.method || (opts.body ? 'POST' : 'GET'),
    headers,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  })
  const data = (await res.json().catch(() => ({}))) as T & { error?: string; code?: string }
  return { ok: res.ok, status: res.status, data }
}

/**
 * Normalizes Brazilian/international phone strings to strict E.164 (+5511999998888).
 */
export function normalizePhoneE164(raw: string, defaultCountry = '55'): string | null {
  const cleaned = raw.replace(/[^\d+]/g, '')
  if (!cleaned) return null
  if (cleaned.startsWith('+')) {
    const digits = cleaned.slice(1).replace(/\D/g, '')
    return /^[1-9][0-9]{9,14}$/.test(digits) ? `+${digits}` : null
  }
  let digits = cleaned.replace(/\D/g, '')
  if (digits.startsWith('0')) digits = digits.slice(1)
  if (digits.length === 10 || digits.length === 11) {
    digits = `${defaultCountry}${digits}`
  }
  return /^[1-9][0-9]{9,14}$/.test(digits) ? `+${digits}` : null
}

export function extractCityFromAddress(address: string): string {
  const match = address.match(/([A-Za-zÀ-ÿ\s]+)\s*[-–/]\s*[A-Z]{2}/)
  return match ? match[1].trim() : ''
}
