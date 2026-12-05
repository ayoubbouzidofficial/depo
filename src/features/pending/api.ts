import { useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { useUserId } from '../auth/useAuth'

export type PendingKind = 'expense_share' | 'expense_delete' | 'settlement'

/** Something waiting for an answer. incoming = I must answer; otherwise I'm waiting for someone. */
export interface PendingItem {
  kind: PendingKind
  ref_id: string
  incoming: boolean
  other_id: string | null
  amount: number
  currency: string
  note: string | null
  category: string | null
  created_at: string
}

export function usePending() {
  const uid = useUserId()
  return useQuery({
    queryKey: ['pending', uid],
    enabled: !!uid,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('my_pending')
      if (error) throw error
      return (data as PendingItem[]).map((p) => ({ ...p, amount: Number(p.amount) }))
    },
  })
}

function useInvalidateAll() {
  const qc = useQueryClient()
  return () => {
    for (const key of ['pending', 'ledger', 'expenses', 'expense', 'settlement']) qc.invalidateQueries({ queryKey: [key] })
  }
}

/** Accept / decline my share of an expense. */
export function useRespondShare() {
  const invalidate = useInvalidateAll()
  return useMutation({
    mutationFn: async ({ expenseId, accept }: { expenseId: string; accept: boolean }) => {
      const { error } = await supabase.rpc('respond_expense_share', { p_expense: expenseId, p_accept: accept })
      if (error) throw error
    },
    onSuccess: invalidate,
  })
}

/** Approve / refuse someone's request to delete a shared expense. */
export function useRespondDelete() {
  const invalidate = useInvalidateAll()
  return useMutation({
    mutationFn: async ({ expenseId, approve }: { expenseId: string; approve: boolean }) => {
      const { data, error } = await supabase.rpc('respond_expense_delete', { p_expense: expenseId, p_approve: approve })
      if (error) throw error
      return data as 'deleted' | 'approved' | 'refused'
    },
    onSuccess: invalidate,
  })
}

export function useCancelDelete() {
  const invalidate = useInvalidateAll()
  return useMutation({
    mutationFn: async (expenseId: string) => {
      const { error } = await supabase.rpc('cancel_expense_delete', { p_expense: expenseId })
      if (error) throw error
    },
    onSuccess: invalidate,
  })
}

/** Confirm / reject a payment someone says they made (or received). */
export function useRespondSettlement() {
  const invalidate = useInvalidateAll()
  return useMutation({
    mutationFn: async ({ id, confirm }: { id: string; confirm: boolean }) => {
      const { error } = await supabase.rpc('respond_settlement', { p_settlement: id, p_confirm: confirm })
      if (error) throw error
    },
    onSuccess: invalidate,
  })
}

/** Pending lists refresh live when anyone answers. */
export function usePendingRealtime() {
  const uid = useUserId()
  const qc = useQueryClient()
  useEffect(() => {
    if (!uid) return
    const refresh = () => qc.invalidateQueries({ queryKey: ['pending'] })
    const channel = supabase
      .channel(`pending:${uid}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'expense_splits' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'expenses' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'settlements' }, refresh)
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [uid, qc])
}
