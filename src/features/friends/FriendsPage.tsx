import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Check, Clock, Search, UserMinus, UserPlus, Users, X } from 'lucide-react'
import { Avatar } from '../../components/ui/Avatar'
import { ListSection } from '../../components/ui/List'
import { PageHeader } from '../../components/ui/PageHeader'
import { FullScreenSpinner } from '../../components/ui/Spinner'
import { FormError } from '../auth/AuthLayout'
import {
  useAcceptRequest,
  useFriendships,
  useRemoveFriendship,
  useSendRequest,
  useUserSearch,
  type Friendship,
  type PublicProfile,
} from './api'

export function FriendsPage() {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const searching = query.trim().replace(/^@/, '').length > 0

  return (
    <div>
      <PageHeader title={t('friends.title')} />
      <label className="mb-6 flex h-12 items-center gap-2.5 rounded-xl border border-line bg-card px-3.5 focus-within:border-accent focus-within:ring-3 focus-within:ring-accent/15">
        <Search size={18} className="shrink-0 text-muted" />
        <input
          type="search"
          dir="ltr"
          autoCapitalize="none"
          autoCorrect="off"
          placeholder={t('friends.searchPlaceholder')}
          aria-label={t('friends.searchPlaceholder')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="h-full w-full bg-transparent text-[15px] outline-none placeholder:text-muted/70 rtl:text-right"
        />
      </label>
      {searching ? <SearchResults query={query} /> : <FriendLists />}
    </div>
  )
}

/** A person row: photo, name, @username, and buttons on the end side. */
function PersonRow({ person, children, to }: { person: PublicProfile; children?: ReactNode; to?: string }) {
  const who = (
    <>
      <Avatar url={person.avatar_url} name={person.full_name || person.username} size={42} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-medium">{person.full_name || person.username}</p>
        <p className="truncate text-sm text-muted" dir="ltr">
          @{person.username}
        </p>
      </div>
    </>
  )
  return (
    <div className="flex min-h-16 items-center gap-3 px-4 py-2.5">
      {to ? (
        <Link to={to} className="flex min-w-0 flex-1 items-center gap-3">
          {who}
        </Link>
      ) : (
        who
      )}
      <div className="flex shrink-0 items-center gap-2">{children}</div>
    </div>
  )
}

function SmallButton({
  onClick,
  children,
  variant = 'primary',
  disabled,
  label,
}: {
  onClick?: () => void
  children: ReactNode
  variant?: 'primary' | 'secondary' | 'icon'
  disabled?: boolean
  label?: string
}) {
  const styles = {
    primary: 'bg-accent text-white px-3.5',
    secondary: 'border border-line text-ink px-3.5',
    icon: 'border border-line text-muted w-9 justify-center',
  }
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={`inline-flex h-9 items-center gap-1.5 rounded-full text-sm font-medium transition active:scale-95 disabled:opacity-50 ${styles[variant]}`}
    >
      {children}
    </button>
  )
}

function SearchResults({ query }: { query: string }) {
  const { t } = useTranslation()
  const search = useUserSearch(query)
  const { data: friendships = [] } = useFriendships()
  const send = useSendRequest()
  const accept = useAcceptRequest()
  const remove = useRemoveFriendship()
  const tooShort = query.trim().replace(/^@/, '').length < 2

  if (tooShort) return <Empty text={t('friends.minChars')} />
  if (search.isLoading) return <FullScreenSpinner />
  if (search.error) return <FormError message={search.error.message} />
  if (!search.data?.length) return <Empty text={t('friends.noResults')} />

  const byUser = new Map(friendships.map((f) => [f.other.id, f]))
  const busy = send.isPending || accept.isPending || remove.isPending

  return (
    <>
      <FormError message={send.error?.message} />
      <ListSection>
        {search.data.map((person) => {
          const f = byUser.get(person.id)
          return (
            <PersonRow key={person.id} person={person}>
              {!f && (
                <SmallButton onClick={() => send.mutate(person.id)} disabled={busy}>
                  <UserPlus size={16} /> {t('friends.add')}
                </SmallButton>
              )}
              {f?.status === 'accepted' && (
                <span className="flex items-center gap-1 text-sm text-accent-fg">
                  <Users size={16} /> {t('friends.isFriend')}
                </span>
              )}
              {f?.status === 'pending' && f.direction === 'outgoing' && (
                <SmallButton variant="secondary" onClick={() => remove.mutate(f.id)} disabled={busy}>
                  <Clock size={16} /> {t('friends.requested')}
                </SmallButton>
              )}
              {f?.status === 'pending' && f.direction === 'incoming' && (
                <SmallButton onClick={() => accept.mutate(f.id)} disabled={busy}>
                  <Check size={16} /> {t('friends.accept')}
                </SmallButton>
              )}
            </PersonRow>
          )
        })}
      </ListSection>
    </>
  )
}

function FriendLists() {
  const { t } = useTranslation()
  const { data = [], isLoading, error } = useFriendships()
  const accept = useAcceptRequest()
  const remove = useRemoveFriendship()

  if (isLoading) return <FullScreenSpinner />
  if (error) return <FormError message={error.message} />

  const incoming = data.filter((f) => f.status === 'pending' && f.direction === 'incoming')
  const outgoing = data.filter((f) => f.status === 'pending' && f.direction === 'outgoing')
  const friends = data
    .filter((f) => f.status === 'accepted')
    .sort((a, b) => (a.other.full_name || a.other.username).localeCompare(b.other.full_name || b.other.username))
  const busy = accept.isPending || remove.isPending

  function unfriend(f: Friendship) {
    if (window.confirm(t('friends.removeConfirm', { name: f.other.full_name || f.other.username }))) remove.mutate(f.id)
  }

  return (
    <div className="space-y-6">
      <FormError message={accept.error?.message ?? remove.error?.message} />

      {incoming.length > 0 && (
        <ListSection title={`${t('friends.incoming')} · ${incoming.length}`}>
          {incoming.map((f) => (
            <PersonRow key={f.id} person={f.other}>
              <SmallButton variant="icon" label={t('friends.decline')} onClick={() => remove.mutate(f.id)} disabled={busy}>
                <X size={16} />
              </SmallButton>
              <SmallButton onClick={() => accept.mutate(f.id)} disabled={busy}>
                <Check size={16} /> {t('friends.accept')}
              </SmallButton>
            </PersonRow>
          ))}
        </ListSection>
      )}

      {outgoing.length > 0 && (
        <ListSection title={t('friends.sent')}>
          {outgoing.map((f) => (
            <PersonRow key={f.id} person={f.other}>
              <SmallButton variant="secondary" onClick={() => remove.mutate(f.id)} disabled={busy}>
                {t('friends.cancel')}
              </SmallButton>
            </PersonRow>
          ))}
        </ListSection>
      )}

      {friends.length > 0 ? (
        <ListSection title={`${t('friends.list')} · ${friends.length}`}>
          {friends.map((f) => (
            <PersonRow key={f.id} person={f.other} to={`/people/${f.other.id}`}>
              <SmallButton variant="icon" label={t('friends.remove')} onClick={() => unfriend(f)} disabled={busy}>
                <UserMinus size={16} />
              </SmallButton>
            </PersonRow>
          ))}
        </ListSection>
      ) : (
        incoming.length === 0 && outgoing.length === 0 && <Empty icon text={t('friends.empty')} />
      )}
    </div>
  )
}

function Empty({ text, icon }: { text: string; icon?: boolean }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center text-muted">
      {icon && (
        <span className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-accent-soft text-accent-fg">
          <Users size={26} />
        </span>
      )}
      <p className="text-sm">{text}</p>
    </div>
  )
}
