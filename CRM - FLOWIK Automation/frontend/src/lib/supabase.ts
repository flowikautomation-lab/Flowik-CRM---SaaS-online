import { createBrowserClient } from '@supabase/ssr'
import type { Database } from '@/types/database'

const supabaseUrl =
  import.meta.env.VITE_SUPABASE_URL || 'https://bwcqmxqgentyrrgkpbfo.supabase.co'
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || ''

function resolveLandingUrl(): string {
  const configured = (import.meta.env.VITE_LANDING_URL || '').trim().replace(/\/+$/, '')
  if (!configured) return ''
  if (typeof window !== 'undefined') {
    const isBrowserLocal =
      window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    try {
      const parsed = new URL(configured)
      const isConfiguredLocal =
        parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'
      if (isConfiguredLocal && !isBrowserLocal) {
        return ''
      }
    } catch {
      return ''
    }
  }
  return configured
}

export const LANDING_URL = resolveLandingUrl()

export const supabase = createBrowserClient<Database>(supabaseUrl, supabaseAnonKey)
