import { useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import type { SpendingItem } from '../../lib/spending'
import { useUserId } from '../auth/useAuth'
import { useExpenses } from '../expenses/api'
import type { Category } from '../expenses/categories'

export interface PersonalExpense {
  id: string
  amount: number
  currency: string
  category: Category
  note: string | null
  spent_at: string
  created_at: string
}

export function usePersonalExpenses() {
  const uid = useUserId()
  return useQuery({
    queryKey: ['personal', uid],
    enabled: !!uid,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('personal_expenses')
        .select('id, amount, currency, category, note, spent_at, created_at')
        .order('spent_at', { ascending: false })
        .limit(2000)
      if (error) throw error
      return (data as PersonalExpense[]).map((p) => ({ ...p, amount: Number(p.amount) }))
    },
  })
}

export interface PersonalInput {
  amount: number
  currency: string
  category: Category
  note: string
  spent_at: string
}

function useInvalidatePersonal() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: ['personal'] })
}

export function useSavePersonal() {
  const invalidate = useInvalidatePersonal()
  return useMutation({
    mutationFn: async ({ id, ...v }: PersonalInput & { id?: string }) => {
      const row = { ...v, note: v.note.trim() || null }
      const q = id
        ? supabase.from('personal_expenses').update(row).eq('id', id)
        : supabase.from('personal_expenses').insert(row)
      const { error } = await q
      if (error) throw error
    },
    onSuccess: invalidate,
  })
}

export function useDeletePersonal() {
  const invalidate = useInvalidatePersonal()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('personal_expenses').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: invalidate,
  })
}

/**
 * Everything I spent: my share of shared expenses + my personal expenses.
 * (Money I paid for others isn't "my spending" — only my own share counts.)
 */
export function useMySpending() {
  const uid = useUserId()
  const shared = useExpenses()
  const personal = usePersonalExpenses()

  const items = useMemo<SpendingItem[]>(() => {
    const out: SpendingItem[] = []
    for (const e of shared.data ?? []) {
      const split = e.splits.find((s) => s.user_id === uid)
      const mine = split && split.status !== 'declined' ? split.share : 0 // a declined share isn't my spending
      if (mine > 0)
        out.push({ id: e.id, kind: 'shared', amount: mine, currency: e.currency, category: e.category, note: e.note, day: e.spent_at, groupName: e.group?.name ?? null })
    }
    for (const p of personal.data ?? [])
      out.push({ id: p.id, kind: 'personal', amount: p.amount, currency: p.currency, category: p.category, note: p.note, day: p.spent_at, groupName: null })
    return out.sort((a, b) => b.day.localeCompare(a.day))
  }, [shared.data, personal.data, uid])

  return { items, isLoading: shared.isLoading || personal.isLoading, error: shared.error ?? personal.error }
}
