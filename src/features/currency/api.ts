import { useCallback } from 'react'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { convert, type Rates } from '../../lib/money'
import { useMyProfile } from '../profile/api'

export interface RatesRow {
  base: string
  rates: Rates
  source_updated_at: string | null
  fetched_at: string
}

const STALE_AFTER_MS = 13 * 60 * 60 * 1000 // the scheduler refreshes every 12 h

async function readRates() {
  const { data, error } = await supabase.from('exchange_rates').select('*').eq('base', 'USD').maybeSingle()
  if (error) throw error
  return data as RatesRow | null
}

/**
 * Cached exchange rates (base USD). If the saved rates are missing or too old
 * (e.g. the scheduler hasn't run yet), asks the fx-rates function to refresh them once.
 */
export function useRates() {
  return useQuery({
    queryKey: ['fx-rates'],
    staleTime: 60 * 60 * 1000, // re-read at most once an hour
    queryFn: async () => {
      let row = await readRates()
      const tooOld = !row || Date.now() - new Date(row.fetched_at).getTime() > STALE_AFTER_MS
      if (tooOld) {
        const { error } = await supabase.functions.invoke('fx-rates', { method: 'POST' })
        if (!error) row = (await readRates()) ?? row
      }
      return row
    },
  })
}

/** Converts any amount into the user's main currency. Returns null when a rate is missing. */
export function useConvert() {
  const { data: profile } = useMyProfile()
  const { data: fx, isLoading } = useRates()
  const main = profile?.main_currency ?? 'DZD'
  const toMain = useCallback((amount: number, from: string) => convert(amount, from, main, fx?.rates), [main, fx])
  return { toMain, main, rates: fx?.rates, updatedAt: fx?.fetched_at, isLoading }
}
