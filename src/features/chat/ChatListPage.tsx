import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { MessageCircle, SquarePen, Trash2, Users } from 'lucide-react'
import { ConfirmDialog, Sheet } from '../../components/ui/Sheet'
import { useLongPress } from '../../lib/useLongPress'
import { Avatar } from '../../components/ui/Avatar'
import { CountBadge } from '../../components/ui/Badge'
import { FullScreenSpinner } from '../../components/ui/Spinner'
import { shortWhen } from '../../lib/dates'
import { FormError } from '../auth/AuthLayout'
import { useUserId } from '../auth/useAuth'
import { useClearConversation, useConversations, type ConversationSummary } from './api'

export function ChatListPage() {
  const { t } = useTranslation()
  const { data, isLoading, error } = useConversations()
  const hide = useClearConversation('hide')
  const [selected, setSelected] = useState<ConversationSummary>()
  const [confirm, setConfirm] = useState(false)

  return (
    <div>
      <header className="mb-5 flex items-center justify-between">
        <h1 className="text-2xl font-semibold tracking-tight">{t('chat.title')}</h1>
        <Link
          to="/chat/new"
          aria-label={t('chat.newChat')}
          className="flex size-10 items-center justify-center rounded-full bg-accent text-white transition active:scale-95"
        >
          <SquarePen size={18} />
        </Link>
      </header>

      {isLoading && <FullScreenSpinner />}
      <FormError message={error?.message} />

      {data && data.length === 0 && (
        <div className="flex flex-col items-center px-6 py-14 text-center">
          <span className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-accent-soft text-accent-fg">
            <MessageCircle size={26} />
          </span>
          <p className="font-medium">{t('chat.empty')}</p>
          <p className="mt-1 text-sm text-muted">{t('chat.emptyHint')}</p>
          <Link to="/chat/new" className="mt-5 text-sm font-medium text-accent-fg">
            {t('chat.startChat')}
          </Link>
        </div>
      )}

      {data && data.length > 0 && (
        <div className="divide-y divide-line overflow-hidden glass rounded-[var(--radius-card)]">
          {data.map((c) => (
            <ConversationRow key={c.id} c={c} onLongPress={() => setSelected(c)} />
          ))}
        </div>
      )}
      {data && data.length > 0 && <p className="mt-3 px-1 text-center text-xs text-muted">{t('chat.longPressHint')}</p>}

      <Sheet open={!!selected && !confirm} onClose={() => setSelected(undefined)} label={t('chat.options')}>
        <button
          type="button"
          onClick={() => setConfirm(true)}
          className="press flex h-12 w-full items-center gap-3 rounded-xl px-3 text-[15px] font-semibold text-danger hover:bg-danger/5"
        >
          <Trash2 size={19} /> {t('chat.deleteChat')}
        </button>
      </Sheet>
      <ConfirmDialog
        open={confirm}
        danger
        title={t('chat.deleteChatConfirm')}
        message={t('chat.onlyForYou')}
        confirmLabel={t('settings.deleteShort')}
        loading={hide.isPending}
        onCancel={() => {
          setConfirm(false)
          setSelected(undefined)
        }}
        onConfirm={() =>
          selected &&
          hide.mutate(selected.id, {
            onSuccess: () => {
              setConfirm(false)
              setSelected(undefined)
            },
          })
        }
      />
    </div>
  )
}

function ConversationRow({ c, onLongPress }: { c: ConversationSummary; onLongPress: () => void }) {
  const { consumeClick, ...press } = useLongPress(onLongPress)
  const { t, i18n } = useTranslation()
  const uid = useUserId()
  const name = c.type === 'direct' ? c.other_full_name || c.other_username || '?' : c.group_name || t('chat.groupFallback')
  const preview = c.last_deleted
    ? t('chat.deleted')
    : c.last_body
    ? c.last_sender_id === uid
      ? `${t('chat.you')}: ${c.last_body}`
      : c.last_body
    : t('chat.noMessages')
  const unread = c.unread > 0

  return (
    <Link to={`/chat/${c.id}`} {...press} onClick={consumeClick} className="flex select-none [-webkit-touch-callout:none] items-center gap-3 px-4 py-3 transition hover:bg-raised active:bg-raised">
      {c.type === 'direct' ? (
        <Avatar url={c.other_avatar_url} name={name} size={48} />
      ) : (
        <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-fg">
          <Users size={22} />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <p className="truncate text-[15px] font-medium">{name}</p>
          {c.last_message_at && (
            <span className={`shrink-0 text-xs ${unread ? 'font-medium text-accent-fg' : 'text-muted'}`}>
              {shortWhen(c.last_message_at, i18n.language)}
            </span>
          )}
        </div>
        <div className="mt-0.5 flex items-center justify-between gap-2">
          <p dir="auto" className={`truncate text-sm ${unread ? 'text-ink' : 'text-muted'}`}>
            {preview}
          </p>
          <CountBadge count={c.unread} className="bg-accent!" />
        </div>
      </div>
    </Link>
  )
}
