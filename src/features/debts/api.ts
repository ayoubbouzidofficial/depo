import { useEffect, useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { balancesByPerson, sumConverted, type ByCurrency, type LedgerEntry } from '../../lib/balances'
import { useUserId } from '../auth/useAuth'
import { useConvert } from '../currency/api'
import type { PublicProfile } from '../friends/api'

/** All "X owes Y" entries: everything involving me, or everything in one group. */
export function useLedger(groupId?: string) {
  const uid = useUserId()
  return useQuery({
    queryKey: ['ledger', uid, groupId ?? 'me'],
    enabled: !!uid,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('ledger', { p_group: groupId ?? null })
      if (error) throw error
      return (data as LedgerEntry[]).map((e) => ({ ...e, amount: Number(e.amount) }))
    },
  })
}

/** Public profiles for a list of user ids (names + photos for balances). */
export function useProfiles(ids: string[]) {
  const key = [...new Set(ids)].sort()
  return useQuery({
    queryKey: ['profiles', key],
    enabled: key.length > 0,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('id, username, full_name, avatar_url').in('id', key)
      if (error) throw error
      return new Map((data as PublicProfile[]).map((p) => [p.id, p]))
    },
  })
}

export interface PersonBalance {
  id: string
  byCurrency: ByCurrency
  /** Converted to my main currency (positive = they owe me). */
  total: number
  missing: boolean
}

/** My balance with everyone, plus totals in my main currency (for Home). */
export function useMyBalances() {
  const uid = useUserId()
  const ledger = useLedger()
  const { toMain, main, isLoading: ratesLoading } = useConvert()

  const result = useMemo(() => {
    const people: PersonBalance[] = []
    if (!uid || !ledger.data) return { people, owedToMe: 0, iOwe: 0, missing: false }
    for (const [id, byCurrency] of balancesByPerson(ledger.data, uid)) {
      const { total, missing } = sumConverted(byCurrency, toMain)
      people.push({ id, byCurrency, total, missing })
    }
    people.sort((a, b) => Math.abs(b.total) - Math.abs(a.total))
    const owedToMe = people.filter((p) => p.total > 0).reduce((s, p) => s + p.total, 0)
    const iOwe = people.filter((p) => p.total < 0).reduce((s, p) => s - p.total, 0)
    return { people, owedToMe, iOwe, missing: people.some((p) => p.missing) }
  }, [uid, ledger.data, toMain])

  return { ...result, main, isLoading: ledger.isLoading || ratesLoading, error: ledger.error }
}

function useInvalidateLedger() {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: ['ledger'] })
    qc.invalidateQueries({ queryKey: ['pending'] })
  }
}

export function useCreateLoan() {
  const uid = useUserId()
  const invalidate = useInvalidateLedger()
  return useMutation({
    mutationFn: async (v: { friendId: string; direction: 'lent' | 'borrowed'; amount: number; currency: string; note: string }) => {
      const { error } = await supabase.from('loans').insert({
        lender_id: v.direction === 'lent' ? uid! : v.friendId,
        borrower_id: v.direction === 'lent' ? v.friendId : uid!,
        amount: v.amount,
        currency: v.currency,
        note: v.note.trim() || null,
        created_by: uid!,
      })
      if (error) throw error
    },
    onSuccess: invalidate,
  })
}

export function useCreateSettlement() {
  const uid = useUserId()
  const invalidate = useInvalidateLedger()
  return useMutation({
    mutationFn: async (v: { otherId: string; direction: 'pay' | 'receive'; groupId: string | null; amount: number; currency: string; note: string }) => {
      const { error } = await supabase.from('settlements').insert({
        from_user: v.direction === 'pay' ? uid! : v.otherId,
        to_user: v.direction === 'pay' ? v.otherId : uid!,
        group_id: v.groupId,
        amount: v.amount,
        currency: v.currency,
        note: v.note.trim() || null,
        created_by: uid!,
      })
      if (error) throw error
    },
    onSuccess: invalidate,
  })
}

/** Delete a loan or settlement you added. */
export function useDeleteLedgerEntry() {
  const invalidate = useInvalidateLedger()
  return useMutation({
    mutationFn: async (e: { kind: 'loan' | 'settlement'; id: string }) => {
      const { error } = await supabase.from(e.kind === 'loan' ? 'loans' : 'settlements').delete().eq('id', e.id)
      if (error) throw error
    },
    onSuccess: invalidate,
  })
}

/** Balances update live when anyone adds an expense, loan or settlement involving me. */
export function useDebtsRealtime() {
  const uid = useUserId()
  const qc = useQueryClient()
  useEffect(() => {
    if (!uid) return
    const refresh = () => qc.invalidateQueries({ queryKey: ['ledger'] })
    const channel = supabase
      .channel(`debts:${uid}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'loans' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'settlements' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'expenses' }, refresh)
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [uid, qc])
}
