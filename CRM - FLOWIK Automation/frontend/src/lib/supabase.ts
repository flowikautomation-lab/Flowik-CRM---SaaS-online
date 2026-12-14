import { createBrowserClient } from '@supabase/ssr'
import type { Database } from '@/types/database'

const supabaseUrl =
  import.meta.env.VITE_SUPABASE_URL || 'https://bwcqmxqgentyrrgkpbfo.supabase.co'
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || ''

export const LANDING_URL = import.meta.env.VITE_LANDING_URL || ''

export const supabase = createBrowserClient<Database>(supabaseUrl, supabaseAnonKey)
