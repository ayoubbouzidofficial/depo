import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const isSupabaseConfigured = Boolean(url && anonKey)

if (!isSupabaseConfigured) {
  console.warn('Supabase keys missing: copy .env.example to .env.local and fill them in.')
}

export const supabase = createClient(url ?? 'http://localhost', anonKey ?? 'missing-key')
