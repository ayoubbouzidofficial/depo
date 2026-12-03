import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ChevronLeft, SendHorizontal, Users } from 'lucide-react'
import { Avatar } from '../../components/ui/Avatar'
import { FullScreenSpinner } from '../../components/ui/Spinner'
import { dayLabel, formatTime, sameDay } from '../../lib/dates'
import { FormError } from '../auth/AuthLayout'
import { useUserId } from '../auth/useAuth'
import { useConversation, useMarkRead, useMessages, useSendMessage, type Message } from './api'

/** Full-screen chat (no tab bar): header, messages, and the message box at the bottom. */
export function ChatRoomPage() {
  const { id = '' } = useParams()
  const { t, i18n } = useTranslation()
  const uid = useUserId()
  const conversation = useConversation(id)
  const messagesQuery = useMessages(id)
  const markRead = useMarkRead()
  const bottomRef = useRef<HTMLDivElement>(null)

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
      <header className="flex items-center gap-3 border-b border-line bg-card/90 px-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 backdrop-blur-lg">
        <Link to="/chat" aria-label={t('common.back')} className="flex size-10 items-center justify-center rounded-full hover:bg-bg">
          <ChevronLeft size={24} className="rtl:rotate-180" />
        </Link>
        {isGroup ? (
          <span className="flex size-9 items-center justify-center rounded-full bg-accent-soft text-accent">
            <Users size={18} />
          </span>
        ) : (
          <Avatar url={other?.avatar_url} name={title} size={36} />
        )}
        <div className="min-w-0">
          {isGroup && conversation.data?.group_id ? (
            <Link to={`/groups/${conversation.data.group_id}`} className="block truncate font-semibold">
              {title}
            </Link>
          ) : (
            <p className="truncate font-semibold">{title}</p>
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
                />
              </li>
            )
          })}
        </ol>
        <div ref={bottomRef} />
      </main>

      <Composer conversationId={id} />
    </div>
  )
}

function Bubble({
  message,
  mine,
  firstOfRun,
  senderName,
  time,
}: {
  message: Message
  mine: boolean
  firstOfRun: boolean
  senderName?: string
  time: string
}) {
  return (
    <div className={`flex ${mine ? 'justify-end' : 'justify-start'} ${firstOfRun ? 'mt-3' : ''}`}>
      <div
        className={`max-w-[80%] rounded-2xl px-3.5 py-2 ${
          mine ? 'rounded-ee-md bg-accent text-white' : 'rounded-es-md border border-line bg-card'
        }`}
      >
        {senderName && <p className="mb-0.5 text-xs font-semibold text-accent">{senderName}</p>}
        <p dir="auto" className="text-[15px] leading-snug break-words whitespace-pre-wrap">
          {message.body}
        </p>
        <p className={`mt-1 text-end text-[11px] ${mine ? 'text-white/70' : 'text-muted'}`}>{time}</p>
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
      className="border-t border-line bg-card px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
    >
      {send.error && <p className="mb-2 text-sm text-red-600 dark:text-red-400">{send.error.message}</p>}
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
          className="max-h-36 min-h-11 flex-1 resize-none rounded-2xl border border-line bg-bg px-4 py-2.5 text-[15px] outline-none focus:border-accent"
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
