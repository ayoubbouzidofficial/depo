import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Ban, ChevronLeft, Ellipsis, Eraser, Plus, SendHorizontal, Trash2, Users } from 'lucide-react'
import { Avatar } from '../../components/ui/Avatar'
import { ViewableAvatar } from '../../components/ui/PhotoViewer'
import { FullScreenSpinner } from '../../components/ui/Spinner'
import { ConfirmDialog, Sheet } from '../../components/ui/Sheet'
import { useLongPress } from '../../lib/useLongPress'
import { m as motion } from 'framer-motion'
import { dayLabel, formatTime, sameDay } from '../../lib/dates'
import { FormError } from '../auth/AuthLayout'
import { useUserId } from '../auth/useAuth'
import {
  useClearConversation,
  useConversation,
  useDeleteMessage,
  useMarkRead,
  useMessages,
  useReactions,
  useSendMessage,
  useToggleReaction,
  type Message,
} from './api'

const QUICK = ['👍', '❤️', '😂', '😮', '😢', '🙏']
const MORE = ['🔥', '🎉', '👏', '😍', '🤔', '😅', '😡', '👌', '💯', '🙌', '😎', '🥲', '🤝', '✅', '💸', '🍕']

/** Full-screen chat (no tab bar): header, messages, and the message box at the bottom. */
export function ChatRoomPage() {
  const { id = '' } = useParams()
  const { t, i18n } = useTranslation()
  const uid = useUserId()
  const conversation = useConversation(id)
  const messagesQuery = useMessages(id)
  const markRead = useMarkRead()
  const reactions = useReactions(id)
  const toggle = useToggleReaction(id)
  const del = useDeleteMessage()
  const clear = useClearConversation('clear')
  const bottomRef = useRef<HTMLDivElement>(null)
  const [selected, setSelected] = useState<Message>()
  const [showMore, setShowMore] = useState(false)
  const [menu, setMenu] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)
  const [whoReacted, setWhoReacted] = useState<string>()

  const messages = useMemo(() => [...(messagesQuery.data?.pages ?? [])].reverse().flat(), [messagesQuery.data])
  const lastId = messages.at(-1)?.id

  const people = useMemo(
    () => new Map((conversation.data?.participants ?? []).map((p) => [p.id, p])),
    [conversation.data],
  )
  const other = conversation.data?.participants.find((p) => p.id !== uid)
  const isGroup = conversation.data?.type === 'group'
  const title = isGroup ? conversation.data?.group_name || t('chat.groupFallback') : other?.full_name || other?.username || ''

  // New newest message → scroll down and mark as read (loading OLDER messages doesn't change lastId)
  useEffect(() => {
    if (!lastId) return
    bottomRef.current?.scrollIntoView({ block: 'end' })
    markRead(id)
  }, [lastId, id]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="mx-auto flex h-dvh max-w-lg flex-col">
      <header className="glass flex items-center gap-3 rounded-none! border-x-0! border-t-0! px-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 backdrop-blur-lg">
        <Link to="/chat" aria-label={t('common.back')} className="flex size-10 items-center justify-center rounded-full hover:bg-raised">
          <ChevronLeft size={24} className="rtl:rotate-180" />
        </Link>
        {isGroup ? (
          <span className="flex size-9 items-center justify-center rounded-full bg-accent-soft text-accent-fg">
            <Users size={18} />
          </span>
        ) : (
          other?.avatar_url ? (
            <ViewableAvatar url={other.avatar_url} name={title} size={36} />
          ) : (
            <Link to={other ? `/users/${other.id}` : '#'} aria-label={title} className="press rounded-full">
              <Avatar url={other?.avatar_url} name={title} size={36} />
            </Link>
          )
        )}
        <div className="min-w-0 flex-1">
          {isGroup && conversation.data?.group_id ? (
            <Link to={`/groups/${conversation.data.group_id}`} className="block truncate font-semibold">
              {title}
            </Link>
          ) : (
            <Link to={other ? `/users/${other.id}` : '#'} className="block truncate font-semibold">
              {title}
            </Link>
          )}
          {isGroup && (
            <p className="truncate text-xs text-muted">{t('groups.memberCount', { count: conversation.data?.participants.length ?? 0 })}</p>
          )}
          {!isGroup && other && (
            <p className="truncate text-xs text-muted" dir="ltr">
              @{other.username}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => setMenu(true)}
          aria-label={t('chat.options')}
          className="press flex size-10 items-center justify-center rounded-full hover:bg-raised"
        >
          <Ellipsis size={22} />
        </button>
      </header>

      <main className="flex-1 overflow-y-auto px-3 py-4">
        {(conversation.isLoading || messagesQuery.isLoading) && <FullScreenSpinner />}
        <FormError message={conversation.error?.message ?? messagesQuery.error?.message} />

        {messagesQuery.hasNextPage && (
          <div className="mb-4 text-center">
            <button
              onClick={() => messagesQuery.fetchNextPage()}
              disabled={messagesQuery.isFetchingNextPage}
              className="rounded-full border border-line bg-card px-4 py-1.5 text-sm text-muted"
            >
              {t('chat.loadOlder')}
            </button>
          </div>
        )}

        {!messagesQuery.isLoading && messages.length === 0 && (
          <p className="py-16 text-center text-sm text-muted">{t('chat.noMessages')}</p>
        )}

        <ol className="space-y-1">
          {messages.map((m, i) => {
            const prev = messages[i - 1]
            const newDay = !prev || !sameDay(prev.created_at, m.created_at)
            const firstOfRun = newDay || prev.sender_id !== m.sender_id
            return (
              <li key={m.id}>
                {newDay && (
                  <p className="my-4 text-center text-xs font-medium text-muted">{dayLabel(m.created_at, i18n.language, t)}</p>
                )}
                <Bubble
                  message={m}
                  mine={m.sender_id === uid}
                  firstOfRun={firstOfRun}
                  senderName={isGroup && firstOfRun ? people.get(m.sender_id)?.full_name || people.get(m.sender_id)?.username : undefined}
                  time={formatTime(m.created_at, i18n.language)}
                  reactions={reactions.data?.get(m.id)}
                  onLongPress={() => !m.deleted_at && (setShowMore(false), setSelected(m))}
                  onShowReactions={() => setWhoReacted(m.id)}
                />
              </li>
            )
          })}
        </ol>
        <div ref={bottomRef} />
      </main>

      <Composer conversationId={id} />

      {/* Long-press a message: react, or delete it for everyone (my own messages) */}
      <Sheet open={!!selected} onClose={() => setSelected(undefined)} label={t('chat.react')}>
        {selected && (
          <div className="space-y-3 pb-1">
            <div className="flex items-center justify-between gap-1">
              {QUICK.map((e) => (
                <EmojiButton key={e} emoji={e} onPick={() => pick(e)} />
              ))}
              <button
                type="button"
                onClick={() => setShowMore((v) => !v)}
                aria-label={t('chat.moreReactions')}
                aria-expanded={showMore}
                className="press flex size-11 items-center justify-center rounded-full bg-raised text-muted"
              >
                <Plus size={20} />
              </button>
            </div>
            {showMore && (
              <div className="grid grid-cols-8 gap-1">
                {MORE.map((e) => (
                  <EmojiButton key={e} emoji={e} onPick={() => pick(e)} />
                ))}
              </div>
            )}
            {selected.sender_id === uid && (
              <button
                type="button"
                onClick={() => {
                  del.mutate(selected)
                  setSelected(undefined)
                }}
                className="press flex h-12 w-full items-center gap-3 rounded-xl px-3 text-[15px] font-semibold text-danger hover:bg-danger/5"
              >
                <Trash2 size={19} /> {t('chat.deleteForEveryone')}
              </button>
            )}
          </div>
        )}
      </Sheet>

      {/* Who reacted (tap the reaction pill). Tapping your own reaction removes it. */}
      <Sheet open={!!whoReacted} onClose={() => setWhoReacted(undefined)} label={t('chat.reactions')}>
        <h2 className="px-2 pb-2 text-center text-[15px] font-semibold">{t('chat.reactions')}</h2>
        <ul className="max-h-[50dvh] overflow-y-auto">
          {[...(reactions.data?.get(whoReacted ?? '') ?? [])].flatMap(([emoji, users]) =>
            users.map((u) => {
              const p = people.get(u)
              const mine = u === uid
              return (
                <li key={`${emoji}-${u}`}>
                  <button
                    type="button"
                    disabled={!mine}
                    onClick={() => {
                      toggle.mutate({ messageId: whoReacted!, emoji, mine: true })
                      setWhoReacted(undefined)
                    }}
                    className="flex min-h-14 w-full items-center gap-3 rounded-xl px-2 text-start enabled:hover:bg-raised"
                  >
                    <Avatar url={p?.avatar_url} name={p?.full_name || p?.username} size={36} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-medium">{mine ? t('expenses.you') : p?.full_name || p?.username || '…'}</span>
                      {mine && <span className="block text-xs text-muted">{t('chat.tapToRemove')}</span>}
                    </span>
                    <span className="text-2xl">{emoji}</span>
                  </button>
                </li>
              )
            }),
          )}
        </ul>
      </Sheet>

      <Sheet open={menu} onClose={() => setMenu(false)} label={t('chat.options')}>
        <button
          type="button"
          onClick={() => {
            setMenu(false)
            setConfirmClear(true)
          }}
          className="press flex h-12 w-full items-center gap-3 rounded-xl px-3 text-[15px] font-semibold hover:bg-raised"
        >
          <Eraser size={19} /> {t('chat.clearChat')}
        </button>
      </Sheet>
      <ConfirmDialog
        open={confirmClear}
        danger
        title={t('chat.clearConfirm')}
        message={t('chat.onlyForYou')}
        confirmLabel={t('chat.clear')}
        loading={clear.isPending}
        onCancel={() => setConfirmClear(false)}
        onConfirm={() => clear.mutate(id, { onSuccess: () => setConfirmClear(false) })}
      />
    </div>
  )

  function pick(emoji: string) {
    if (!selected) return
    const mine = !!reactions.data?.get(selected.id)?.get(emoji)?.includes(uid ?? '')
    toggle.mutate({ messageId: selected.id, emoji, mine })
    setSelected(undefined)
  }
}

function EmojiButton({ emoji, onPick }: { emoji: string; onPick: () => void }) {
  return (
    <button type="button" onClick={onPick} className="press flex size-11 items-center justify-center rounded-full text-[26px] hover:bg-raised">
      {emoji}
    </button>
  )
}

function Bubble({
  message,
  mine,
  firstOfRun,
  senderName,
  time,
  reactions,
  onLongPress,
  onShowReactions,
}: {
  message: Message
  mine: boolean
  firstOfRun: boolean
  senderName?: string
  time: string
  reactions?: Map<string, string[]>
  onLongPress: () => void
  onShowReactions: () => void
}) {
  const { t } = useTranslation()
  const press = useLongPress(onLongPress)
  const deleted = !!message.deleted_at
  const { consumeClick, ...handlers } = press
  const hasReactions = !deleted && !!reactions && reactions.size > 0
  const total = [...(reactions?.values() ?? [])].reduce((n, u) => n + u.length, 0)
  return (
    <div className={`flex ${mine ? 'justify-end' : 'justify-start'} ${firstOfRun ? 'mt-3' : ''} ${hasReactions ? 'mb-4' : ''}`}>
      <div className="relative max-w-[80%]">
        <div
          {...handlers}
          onClick={consumeClick}
          className={`touch-manipulation select-none rounded-2xl px-3.5 py-2 [-webkit-touch-callout:none] ${
            deleted
              ? 'border border-dashed border-line bg-transparent text-muted'
              : mine
                ? 'rounded-ee-md bg-accent text-white'
                : 'glass rounded-es-md'
          } ${hasReactions ? 'pb-3' : ''}`}
        >
          {senderName && <p className="mb-0.5 text-xs font-semibold text-accent-fg">{senderName}</p>}
          {deleted ? (
            <p className="flex items-center gap-1.5 text-[14px] italic">
              <Ban size={14} /> {t('chat.deleted')}
            </p>
          ) : (
            <p dir="auto" className="text-[15px] leading-snug break-words whitespace-pre-wrap">
              {message.body}
            </p>
          )}
          <p className={`mt-1 text-end text-[11px] ${mine && !deleted ? 'text-white/70' : 'text-muted'}`}>{time}</p>
        </div>
        {/* Reaction pill: overlaps the bubble's bottom corner (end side for mine, start side for theirs) */}
        {hasReactions && (
          <motion.button
            key={total}
            type="button"
            onClick={onShowReactions}
            aria-label={t('chat.reactions')}
            initial={{ scale: 0.4 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 600, damping: 15 }}
            className={`absolute -bottom-3.5 z-10 flex h-7 items-center gap-0.5 rounded-full border border-line bg-[var(--color-pill)] px-2 text-[13px] font-semibold tabular-nums shadow-[0_2px_8px_rgb(0_0_0/0.18)] ${
              mine ? 'end-2' : 'start-2'
            }`}
          >
            <span className="flex -space-x-0.5 rtl:space-x-reverse">
              {[...reactions!.keys()].slice(0, 3).map((e) => (
                <span key={e}>{e}</span>
              ))}
            </span>
            {total > 1 && <span className="ms-1 text-muted">{total}</span>}
          </motion.button>
        )}
      </div>
    </div>
  )
}

function Composer({ conversationId }: { conversationId: string }) {
  const { t } = useTranslation()
  const send = useSendMessage(conversationId)
  const [text, setText] = useState('')
  const box = useRef<HTMLTextAreaElement>(null)

  function resize() {
    const el = box.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`
  }

  async function submit(e?: FormEvent) {
    e?.preventDefault()
    const body = text.trim()
    if (!body || send.isPending) return
    setText('')
    requestAnimationFrame(resize)
    try {
      await send.mutateAsync(body)
    } catch {
      setText(body) // give the text back so nothing is lost
    }
  }

  // Enter sends on a computer; Shift+Enter makes a new line. Phones use the send button.
  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia('(pointer: fine)').matches) {
      e.preventDefault()
      submit()
    }
  }

  return (
    <form
      onSubmit={submit}
      className="glass rounded-none! border-x-0! border-b-0! px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
    >
      {send.error && <p className="mb-2 text-sm text-danger">{send.error.message}</p>}
      <div className="flex items-end gap-2">
        <textarea
          ref={box}
          rows={1}
          dir="auto"
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            resize()
          }}
          onKeyDown={onKeyDown}
          placeholder={t('chat.placeholder')}
          aria-label={t('chat.placeholder')}
          maxLength={4000}
          className="max-h-36 min-h-11 flex-1 resize-none rounded-2xl border border-line bg-bg px-4 py-2.5 text-[15px] outline-none focus:border-focus"
        />
        <button
          type="submit"
          disabled={!text.trim() || send.isPending}
          aria-label={t('chat.send')}
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-white transition active:scale-95 disabled:opacity-40"
        >
          <SendHorizontal size={19} className="rtl:-scale-x-100" />
        </button>
      </div>
    </form>
  )
}
