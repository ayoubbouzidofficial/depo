import { useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { useUserId } from '../auth/useAuth'
import type { PublicProfile } from '../friends/api'

export interface GroupMember extends PublicProfile {
  role: 'admin' | 'member'
}

export interface Group {
  id: string
  name: string
  currency: string
  created_at: string
  members: GroupMember[]
  conversation_id: string | null
}

interface GroupRow {
  id: string
  name: string
  currency: string
  created_at: string
  group_members: { role: 'admin' | 'member'; profile: PublicProfile }[]
  conversations: { id: string }[]
}

const SELECT = `id, name, currency, created_at,
  group_members(role, profile:profiles!group_members_user_id_fkey(id, username, full_name, avatar_url)),
  conversations(id)`

const displayName = (p: PublicProfile) => p.full_name || p.username

function toGroup(r: GroupRow): Group {
  // Admins first, then alphabetical
  const members = r.group_members
    .map((m) => ({ ...m.profile, role: m.role }))
    .sort((a, b) => (a.role === b.role ? displayName(a).localeCompare(displayName(b)) : a.role === 'admin' ? -1 : 1))
  return {
    id: r.id,
    name: r.name,
    currency: r.currency,
    created_at: r.created_at,
    members,
    conversation_id: r.conversations[0]?.id ?? null,
  }
}

export function useGroups() {
  const uid = useUserId()
  return useQuery({
    queryKey: ['groups', uid],
    enabled: !!uid,
    queryFn: async () => {
      const { data, error } = await supabase.from('groups').select(SELECT).order('created_at', { ascending: false })
      if (error) throw error
      return (data as unknown as GroupRow[]).map(toGroup)
    },
  })
}

export function useGroup(id: string) {
  return useQuery({
    queryKey: ['group', id],
    queryFn: async () => {
      const { data, error } = await supabase.from('groups').select(SELECT).eq('id', id).single()
      if (error) throw error
      return toGroup(data as unknown as GroupRow)
    },
  })
}

function useGroupMutation<T, R = void>(fn: (arg: T) => Promise<R>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['groups'] })
      qc.invalidateQueries({ queryKey: ['group'] })
      qc.invalidateQueries({ queryKey: ['conversations'] })
    },
  })
}

export function useCreateGroup() {
  return useGroupMutation(async (v: { name: string; currency: string; memberIds: string[] }) => {
    const { data, error } = await supabase.rpc('create_group', {
      p_name: v.name,
      p_currency: v.currency,
      p_member_ids: v.memberIds,
    })
    if (error) throw error
    return data as string
  })
}

export function useAddMembers(groupId: string) {
  return useGroupMutation(async (memberIds: string[]) => {
    const { error } = await supabase.rpc('add_group_members', { p_group: groupId, p_member_ids: memberIds })
    if (error) throw error
  })
}

/** Leave (pass your own id) or remove someone (admins only). */
export function useRemoveMember(groupId: string) {
  return useGroupMutation(async (userId: string) => {
    const { error } = await supabase.rpc('remove_group_member', { p_group: groupId, p_user: userId })
    if (error) throw error
  })
}

export function useRenameGroup(groupId: string) {
  return useGroupMutation(async (name: string) => {
    const { error } = await supabase.from('groups').update({ name }).eq('id', groupId)
    if (error) throw error
  })
}

export function useDeleteGroup(groupId: string) {
  return useGroupMutation(async () => {
    const { error } = await supabase.from('groups').delete().eq('id', groupId)
    if (error) throw error
  })
}

/** Refresh groups + chat list when someone adds/removes members of your groups. */
export function useGroupsRealtime() {
  const uid = useUserId()
  const qc = useQueryClient()
  useEffect(() => {
    if (!uid) return
    const channel = supabase
      .channel(`group_members:${uid}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'group_members' }, () => {
        qc.invalidateQueries({ queryKey: ['groups'] })
        qc.invalidateQueries({ queryKey: ['group'] })
        qc.invalidateQueries({ queryKey: ['conversations'] })
      })
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [uid, qc])
}
