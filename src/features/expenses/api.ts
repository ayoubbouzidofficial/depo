import { useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import type { SplitShare, SplitType } from '../../lib/split'
import { useUserId } from '../auth/useAuth'
import type { PublicProfile } from '../friends/api'
import type { Category } from './categories'

export interface ExpenseSplit {
  user_id: string
  share: number
  percent: number | null
  profile: PublicProfile
}

export interface Expense {
  id: string
  group_id: string | null
  created_by: string | null
  paid_by: string
  amount: number
  currency: string
  category: Category
  note: string | null
  spent_at: string // YYYY-MM-DD
  split_type: SplitType
  created_at: string
  payer: PublicProfile
  creator: PublicProfile | null
  splits: ExpenseSplit[]
  group: { id: string; name: string } | null
}

const P = 'id, username, full_name, avatar_url'
const SELECT = `id, group_id, created_by, paid_by, amount, currency, category, note, spent_at, split_type, created_at,
  payer:profiles!expenses_paid_by_fkey(${P}),
  creator:profiles!expenses_created_by_fkey(${P}),
  group:groups(id, name),
  expense_splits(user_id, share, percent, profile:profiles!expense_splits_user_id_fkey(${P}))`

type Row = Omit<Expense, 'splits'> & { expense_splits: ExpenseSplit[] }

// Postgres "numeric" can arrive as text; make sure we always work with numbers.
const toExpense = (r: Row): Expense => ({
  ...r,
  amount: Number(r.amount),
  splits: r.expense_splits.map((s) => ({ ...s, share: Number(s.share), percent: s.percent === null ? null : Number(s.percent) })),
})

/** Expenses I can see: of one group, or all (newest first). */
export function useExpenses(opts: { groupId?: string } = {}) {
  const uid = useUserId()
  return useQuery({
    queryKey: ['expenses', uid, opts.groupId ?? 'all'],
    enabled: !!uid,
    queryFn: async () => {
      let q = supabase
        .from('expenses')
        .select(SELECT)
        .order('spent_at', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(1000)
      if (opts.groupId) q = q.eq('group_id', opts.groupId)
      const { data, error } = await q
      if (error) throw error
      return (data as unknown as Row[]).map(toExpense)
    },
  })
}

export function useExpense(id: string | undefined) {
  return useQuery({
    queryKey: ['expense', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase.from('expenses').select(SELECT).eq('id', id!).single()
      if (error) throw error
      return toExpense(data as unknown as Row)
    },
  })
}

export interface SaveExpenseInput {
  id?: string
  groupId: string | null
  paidBy: string
  amount: number
  currency: string
  category: Category
  note: string
  spentAt: string
  splitType: SplitType
  splits: SplitShare[]
}

function useInvalidateExpenses() {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: ['expenses'] })
    qc.invalidateQueries({ queryKey: ['expense'] })
    qc.invalidateQueries({ queryKey: ['ledger'] })
  }
}

export function useSaveExpense() {
  const invalidate = useInvalidateExpenses()
  return useMutation({
    mutationFn: async (v: SaveExpenseInput) => {
      const { data, error } = await supabase.rpc('save_expense', {
        p_id: v.id ?? null,
        p_group_id: v.groupId,
        p_paid_by: v.paidBy,
        p_amount: v.amount,
        p_currency: v.currency,
        p_category: v.category,
        p_note: v.note,
        p_spent_at: v.spentAt,
        p_split_type: v.splitType,
        p_splits: v.splits,
      })
      if (error) throw error
      return data as string
    },
    onSuccess: invalidate,
  })
}

export function useDeleteExpense() {
  const invalidate = useInvalidateExpenses()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('expenses').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: invalidate,
  })
}

/** My part of an expense: what I paid minus my share (positive = others owe me). */
export function myNet(e: Expense, uid: string | undefined) {
  const myShare = e.splits.find((s) => s.user_id === uid)?.share ?? 0
  const paid = e.paid_by === uid ? e.amount : 0
  return { myShare, net: paid - myShare, involved: paid > 0 || myShare > 0 }
}

export const canEditExpense = (e: Expense, uid: string | undefined) => !!uid && (e.created_by === uid || e.paid_by === uid)

/** Refresh expense lists when anyone adds/edits/deletes an expense I can see. */
export function useExpensesRealtime() {
  const uid = useUserId()
  const invalidate = useInvalidateExpenses()
  useEffect(() => {
    if (!uid) return
    const channel = supabase
      .channel(`expenses:${uid}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'expenses' }, invalidate)
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [uid]) // eslint-disable-line react-hooks/exhaustive-deps
}
