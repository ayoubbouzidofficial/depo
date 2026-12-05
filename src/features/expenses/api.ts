import { useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import type { SplitShare, SplitType } from '../../lib/split'
import { useUserId } from '../auth/useAuth'
import type { PublicProfile } from '../friends/api'
import type { Category } from './categories'

export type ShareStatus = 'pending' | 'accepted' | 'declined'

export interface ExpenseSplit {
  user_id: string
  share: number
  percent: number | null
  /** Missing on old data = accepted */
  status?: ShareStatus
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
  delete_requested_by?: string | null
  delete_requested_at?: string | null
}

const P = 'id, username, full_name, avatar_url'
const SELECT = `id, group_id, created_by, paid_by, amount, currency, category, note, spent_at, split_type, created_at,
  delete_requested_by, delete_requested_at,
  payer:profiles!expenses_paid_by_fkey(${P}),
  creator:profiles!expenses_created_by_fkey(${P}),
  group:groups(id, name),
  expense_splits(user_id, share, percent, status, profile:profiles!expense_splits_user_id_fkey(${P}))`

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
    qc.invalidateQueries({ queryKey: ['pending'] })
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
    /** 'deleted' = gone now; 'requested' = the others who already accepted must approve first */
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.rpc('delete_expense', { p_expense: id })
      if (error) throw error
      return data as 'deleted' | 'requested'
    },
    onSuccess: invalidate,
  })
}

const accepted = (s: ExpenseSplit) => (s.status ?? 'accepted') === 'accepted'

/**
 * My part of an expense (positive = others owe me). Only ACCEPTED shares count:
 * a pending or declined share is not a debt yet.
 */
export function myNet(e: Expense, uid: string | undefined) {
  const mine = e.splits.find((s) => s.user_id === uid)
  const myShare = mine?.share ?? 0
  const iPaid = e.paid_by === uid
  const owedToMe = iPaid ? e.splits.filter((s) => s.user_id !== uid && accepted(s)).reduce((sum, s) => sum + s.share, 0) : 0
  const iOwe = !iPaid && mine && accepted(mine) ? myShare : 0
  const pending = e.splits.some((s) => s.status === 'pending')
  return { myShare, net: Math.round((owedToMe - iOwe) * 100) / 100, involved: iPaid || myShare > 0, pending, myStatus: mine?.status ?? 'accepted' }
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
      .on('postgres_changes', { event: '*', schema: 'public', table: 'expense_splits' }, invalidate)
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [uid]) // eslint-disable-line react-hooks/exhaustive-deps
}
