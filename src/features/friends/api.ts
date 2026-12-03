import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { useUserId } from '../auth/useAuth'

export interface PublicProfile {
  id: string
  username: string
  full_name: string
  avatar_url: string | null
}

export interface Friendship {
  id: string
  status: 'pending' | 'accepted'
  /** incoming = they asked you; outgoing = you asked them */
  direction: 'incoming' | 'outgoing'
  other: PublicProfile
  created_at: string
}

const PROFILE_FIELDS = 'id, username, full_name, avatar_url'

interface FriendshipRow {
  id: string
  status: 'pending' | 'accepted'
  requester_id: string
  created_at: string
  requester: PublicProfile
  addressee: PublicProfile
}

export function useFriendships() {
  const uid = useUserId()
  return useQuery({
    queryKey: ['friendships', uid],
    enabled: !!uid,
    queryFn: async (): Promise<Friendship[]> => {
      const { data, error } = await supabase
        .from('friendships')
        .select(
          `id, status, requester_id, created_at,
           requester:profiles!friendships_requester_id_fkey(${PROFILE_FIELDS}),
           addressee:profiles!friendships_addressee_id_fkey(${PROFILE_FIELDS})`,
        )
        .order('created_at', { ascending: false })
      if (error) throw error
      return (data as unknown as FriendshipRow[]).map((r) => {
        const outgoing = r.requester_id === uid
        return {
          id: r.id,
          status: r.status,
          direction: outgoing ? 'outgoing' : 'incoming',
          other: outgoing ? r.addressee : r.requester,
          created_at: r.created_at,
        }
      })
    },
  })
}

/** Accepted friends only, sorted by name (used by later phases too). */
export function useFriends() {
  const q = useFriendships()
  const friends = (q.data ?? [])
    .filter((f) => f.status === 'accepted')
    .map((f) => f.other)
    .sort((a, b) => (a.full_name || a.username).localeCompare(b.full_name || b.username))
  return { ...q, data: friends }
}

export function useIncomingCount() {
  const { data } = useFriendships()
  return data?.filter((f) => f.status === 'pending' && f.direction === 'incoming').length ?? 0
}

function useDebounced<T>(value: T, ms = 300) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms)
    return () => clearTimeout(id)
  }, [value, ms])
  return v
}

/** Finds users whose username starts with the text typed (min 2 characters). */
export function useUserSearch(text: string) {
  const uid = useUserId()
  const q = useDebounced(text.trim().toLowerCase().replace(/^@/, ''))
  return useQuery({
    queryKey: ['user-search', q],
    enabled: q.length >= 2,
    staleTime: 30_000,
    queryFn: async (): Promise<PublicProfile[]> => {
      const pattern = q.replace(/[\\%_]/g, '\\$&') + '%' // treat % and _ as normal characters
      const { data, error } = await supabase
        .from('profiles')
        .select(PROFILE_FIELDS)
        .ilike('username', pattern)
        .neq('id', uid!)
        .order('username')
        .limit(20)
      if (error) throw error
      return data as PublicProfile[]
    },
  })
}

function useFriendshipMutation<T>(fn: (arg: T) => Promise<void>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSettled: () => qc.invalidateQueries({ queryKey: ['friendships'] }),
  })
}

export function useSendRequest() {
  const uid = useUserId()
  return useFriendshipMutation(async (otherId: string) => {
    const { error } = await supabase.from('friendships').insert({ requester_id: uid!, addressee_id: otherId })
    if (error) throw error
  })
}

export function useAcceptRequest() {
  return useFriendshipMutation(async (friendshipId: string) => {
    const { error } = await supabase.from('friendships').update({ status: 'accepted' }).eq('id', friendshipId)
    if (error) throw error
  })
}

/** Decline, cancel or unfriend: all three just delete the row. */
export function useRemoveFriendship() {
  return useFriendshipMutation(async (friendshipId: string) => {
    const { error } = await supabase.from('friendships').delete().eq('id', friendshipId)
    if (error) throw error
  })
}

/** Keeps the friends list live: refreshes when any of your friendships change. */
export function useFriendshipsRealtime() {
  const uid = useUserId()
  const qc = useQueryClient()
  useEffect(() => {
    if (!uid) return
    const channel = supabase
      .channel(`friendships:${uid}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'friendships' }, () =>
        qc.invalidateQueries({ queryKey: ['friendships'] }),
      )
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [uid, qc])
}
