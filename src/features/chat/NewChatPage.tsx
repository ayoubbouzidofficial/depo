import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Avatar } from '../../components/ui/Avatar'
import { PageHeader } from '../../components/ui/PageHeader'
import { FullScreenSpinner } from '../../components/ui/Spinner'
import { FormError } from '../auth/AuthLayout'
import { useFriends } from '../friends/api'
import { useStartDirectChat } from './api'

/** Pick a friend to open (or create) your 1-to-1 chat with them. */
export function NewChatPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { data: friends, isLoading } = useFriends()
  const start = useStartDirectChat()

  async function open(friendId: string) {
    const id = await start.mutateAsync(friendId)
    navigate(`/chat/${id}`, { replace: true })
  }

  return (
    <div>
      <PageHeader title={t('chat.newChat')} back="/chat" />
      <FormError message={start.error?.message} />
      {isLoading && <FullScreenSpinner />}
      {!isLoading && friends.length === 0 && (
        <div className="px-6 py-12 text-center text-sm text-muted">
          <p>{t('chat.noFriends')}</p>
          <Link to="/friends" className="mt-4 inline-block font-medium text-accent-fg">
            {t('friends.title')}
          </Link>
        </div>
      )}
      {friends.length > 0 && (
        <div className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-line bg-card shadow-card">
          {friends.map((f) => (
            <button
              key={f.id}
              type="button"
              disabled={start.isPending}
              onClick={() => open(f.id)}
              className="flex w-full items-center gap-3 px-4 py-3 text-start transition hover:bg-raised disabled:opacity-60"
            >
              <Avatar url={f.avatar_url} name={f.full_name || f.username} size={42} />
              <div className="min-w-0">
                <p className="truncate text-[15px] font-medium">{f.full_name || f.username}</p>
                <p className="truncate text-sm text-muted" dir="ltr">
                  @{f.username}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
