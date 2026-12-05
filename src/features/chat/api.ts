import { useEffect } from 'react'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData, type QueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { useUserId } from '../auth/useAuth'
import type { PublicProfile } from '../friends/api'

export interface ConversationSummary {
  id: string
  type: 'direct' | 'group'
  group_id: string | null
  group_name: string | null
  last_message_at: string | null
  last_body: string | null
  last_sender_id: string | null
  last_deleted: boolean
  unread: number
  other_id: string | null
  other_username: string | null
  other_full_name: string | null
  other_avatar_url: string | null
}

export interface Message {
  id: string
  conversation_id: string
  sender_id: string
  body: string
  created_at: string
  deleted_at: string | null
}

/** messageId → emoji → user ids who reacted */
export type Reactions = Map<string, Map<string, string[]>>

export interface ConversationDetail {
  id: string
  type: 'direct' | 'group'
  group_id: string | null
  group_name: string | null
  participants: PublicProfile[]
}

const PAGE_SIZE = 50

/** All my conversations, newest first, with unread counts. */
export function useConversations() {
  const uid = useUserId()
  return useQuery({
    queryKey: ['conversations', uid],
    enabled: !!uid,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('list_conversations')
      if (error) throw error
      return data as ConversationSummary[]
    },
  })
}

export function useUnreadTotal() {
  const { data } = useConversations()
  return data?.reduce((sum, c) => sum + c.unread, 0) ?? 0
}

export function useConversation(id: string) {
  return useQuery({
    queryKey: ['conversation', id],
    queryFn: async (): Promise<ConversationDetail> => {
      const { data, error } = await supabase
        .from('conversations')
        .select('id, type, group_id, group:groups(name), conversation_participants(profile:profiles(id, username, full_name, avatar_url))')
        .eq('id', id)
        .single()
      if (error) throw error
      const row = data as unknown as {
        id: string
        type: 'direct' | 'group'
        group_id: string | null
        group: { name: string } | null
        conversation_participants: { profile: PublicProfile }[]
      }
      return { id: row.id, type: row.type, group_id: row.group_id, group_name: row.group?.name ?? null, participants: row.conversation_participants.map((p) => p.profile) }
    },
  })
}

/**
 * Messages, loaded 50 at a time. Each page is oldest→newest;
 * pages[0] is the NEWEST chunk, pages[1] the one before it, etc.
 */
export function useMessages(conversationId: string) {
  return useInfiniteQuery({
    queryKey: ['messages', conversationId],
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      let q = supabase
        .from('messages')
        .select('*')
        .eq('conversation_id', conversationId)
        .order('created_at', { ascending: false })
        .limit(PAGE_SIZE)
      if (pageParam) q = q.lt('created_at', pageParam)
      const { data, error } = await q
      if (error) throw error
      return (data as Message[]).reverse()
    },
    getNextPageParam: (page) => (page.length === PAGE_SIZE ? page[0].created_at : undefined),
  })
}

/** Replaces a message in the open chat's cache (e.g. it was deleted for everyone). */
function replaceMessageInCache(qc: QueryClient, msg: Message) {
  qc.setQueryData<InfiniteData<Message[], string | null>>(['messages', msg.conversation_id], (old) =>
    old && { ...old, pages: old.pages.map((p) => p.map((m) => (m.id === msg.id ? { ...m, ...msg } : m))) },
  )
}

/** Adds a message to the open chat's cache (skips duplicates from realtime + send). */
function addMessageToCache(qc: QueryClient, msg: Message) {
  qc.setQueryData<InfiniteData<Message[], string | null>>(['messages', msg.conversation_id], (old) => {
    if (!old) return old
    if (old.pages.some((p) => p.some((m) => m.id === msg.id))) return old
    const [newest = [], ...older] = old.pages
    return { ...old, pages: [[...newest, msg], ...older] }
  })
}

export function useSendMessage(conversationId: string) {
  const uid = useUserId()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: string) => {
      const { data, error } = await supabase
        .from('messages')
        .insert({ conversation_id: conversationId, sender_id: uid!, body })
        .select()
        .single()
      if (error) throw error
      return data as Message
    },
    onSuccess: (msg) => {
      addMessageToCache(qc, msg)
      qc.invalidateQueries({ queryKey: ['conversations'] })
    },
  })
}

export function useMarkRead() {
  const qc = useQueryClient()
  return async (conversationId: string) => {
    const { error } = await supabase.rpc('mark_conversation_read', { p_conversation: conversationId })
    if (!error) qc.invalidateQueries({ queryKey: ['conversations'] })
  }
}

export function useStartDirectChat() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (friendId: string) => {
      const { data, error } = await supabase.rpc('get_or_create_direct_conversation', { p_other: friendId })
      if (error) throw error
      return data as string
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['conversations'] }),
  })
}

/** One live connection for all chats: new messages update the open chat and the chat list. */
export function useChatRealtime() {
  const uid = useUserId()
  const qc = useQueryClient()
  useEffect(() => {
    if (!uid) return
    const channel = supabase
      .channel(`messages:${uid}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
        addMessageToCache(qc, payload.new as Message)
        qc.invalidateQueries({ queryKey: ['conversations'] })
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages' }, (payload) => {
        replaceMessageInCache(qc, payload.new as Message)
        qc.invalidateQueries({ queryKey: ['conversations'] })
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'message_reactions' }, () => {
        qc.invalidateQueries({ queryKey: ['reactions'] })
      })
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [uid, qc])
}

/** All reactions in one conversation. */
export function useReactions(conversationId: string) {
  return useQuery({
    queryKey: ['reactions', conversationId],
    queryFn: async (): Promise<Reactions> => {
      const { data, error } = await supabase
        .from('message_reactions')
        .select('message_id, user_id, emoji, created_at, messages!inner(conversation_id)')
        .eq('messages.conversation_id', conversationId)
        .order('created_at')
      if (error) throw error
      const map: Reactions = new Map()
      for (const r of data as { message_id: string; user_id: string; emoji: string }[]) {
        const byEmoji = map.get(r.message_id) ?? new Map<string, string[]>()
        byEmoji.set(r.emoji, [...(byEmoji.get(r.emoji) ?? []), r.user_id])
        map.set(r.message_id, byEmoji)
      }
      return map
    },
  })
}

/** Adds my reaction, or removes it if I already reacted with that emoji. */
export function useToggleReaction(conversationId: string) {
  const uid = useUserId()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ messageId, emoji, mine }: { messageId: string; emoji: string; mine: boolean }) => {
      const { error } = mine
        ? await supabase.from('message_reactions').delete().match({ message_id: messageId, user_id: uid!, emoji })
        : await supabase.from('message_reactions').insert({ message_id: messageId, user_id: uid!, emoji })
      if (error && error.code !== '23505') throw error
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['reactions', conversationId] }),
  })
}

/** "Delete for everyone" (only my own messages; checked on the server). */
export function useDeleteMessage() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (msg: Message) => {
      const { error } = await supabase.rpc('delete_message', { p_message: msg.id })
      if (error) throw error
      return msg
    },
    onSuccess: (msg) => {
      replaceMessageInCache(qc, { ...msg, body: '', deleted_at: new Date().toISOString() })
      qc.invalidateQueries({ queryKey: ['conversations'] })
      qc.invalidateQueries({ queryKey: ['reactions', msg.conversation_id] })
    },
  })
}

/** Clear chat (only for me) / delete chat from my list (only for me; comes back on a new message). */
export function useClearConversation(mode: 'clear' | 'hide') {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (conversationId: string) => {
      const { error } = await supabase.rpc(mode === 'clear' ? 'clear_conversation' : 'hide_conversation', { p_conversation: conversationId })
      if (error) throw error
      return conversationId
    },
    onSuccess: (id) => {
      qc.removeQueries({ queryKey: ['messages', id] })
      qc.invalidateQueries({ queryKey: ['messages', id] })
      qc.invalidateQueries({ queryKey: ['conversations'] })
    },
  })
}
