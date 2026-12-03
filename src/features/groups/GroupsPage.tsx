import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Plus, Users } from 'lucide-react'
import { AvatarStack } from '../../components/ui/AvatarStack'
import { FullScreenSpinner } from '../../components/ui/Spinner'
import { FormError } from '../auth/AuthLayout'
import { useGroups } from './api'

export function GroupsPage() {
  const { t } = useTranslation()
  const { data, isLoading, error } = useGroups()

  return (
    <div>
      <header className="mb-5 flex items-center justify-between">
        <h1 className="text-2xl font-semibold tracking-tight">{t('groups.title')}</h1>
        <Link
          to="/groups/new"
          className="flex h-10 items-center gap-1.5 rounded-full bg-accent px-4 text-sm font-medium text-white transition active:scale-95"
        >
          <Plus size={18} /> {t('groups.newGroup')}
        </Link>
      </header>

      {isLoading && <FullScreenSpinner />}
      <FormError message={error?.message} />

      {data?.length === 0 && (
        <div className="flex flex-col items-center px-6 py-14 text-center">
          <span className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-accent-soft text-accent-fg">
            <Users size={26} />
          </span>
          <p className="font-medium">{t('groups.empty')}</p>
          <p className="mt-1 text-sm text-muted">{t('groups.emptyHint')}</p>
        </div>
      )}

      <div className="space-y-3">
        {data?.map((g) => (
          <Link
            key={g.id}
            to={`/groups/${g.id}`}
            className="flex items-center gap-4 rounded-[var(--radius-card)] border border-line bg-card shadow-card p-4 transition hover:border-accent/40 active:scale-[0.99]"
          >
            <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-accent-fg">
              <Users size={22} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-semibold">{g.name}</p>
              <p className="text-sm text-muted">{t('groups.memberCount', { count: g.members.length })}</p>
            </div>
            <AvatarStack people={g.members} max={3} />
          </Link>
        ))}
      </div>
    </div>
  )
}
