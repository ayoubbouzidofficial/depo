import { useTranslation } from 'react-i18next'
import { Check } from 'lucide-react'
import { Avatar } from '../../components/ui/Avatar'
import type { PublicProfile } from './api'

interface Props {
  people: PublicProfile[]
  selected: Set<string>
  onToggle: (id: string) => void
}

/** Tick-box list of friends (used when creating a group and adding members). */
export function FriendPicker({ people, selected, onToggle }: Props) {
  const { t } = useTranslation()
  return (
    <div className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-line bg-card shadow-card">
      {people.map((p) => {
        const on = selected.has(p.id)
        return (
          <button
            key={p.id}
            type="button"
            role="checkbox"
            aria-checked={on}
            onClick={() => onToggle(p.id)}
            className="flex w-full items-center gap-3 px-4 py-3 text-start transition hover:bg-raised"
          >
            <Avatar url={p.avatar_url} name={p.full_name || p.username} size={40} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-medium">{p.full_name || p.username}</p>
              <p className="truncate text-sm text-muted" dir="ltr">
                @{p.username}
              </p>
            </div>
            <span
              aria-hidden
              className={`flex size-6 shrink-0 items-center justify-center rounded-full border-2 transition ${
                on ? 'border-accent bg-accent text-white' : 'border-line'
              }`}
            >
              {on && <Check size={14} strokeWidth={3} />}
            </span>
          </button>
        )
      })}
      {people.length === 0 && <p className="px-4 py-6 text-center text-sm text-muted">{t('groups.noFriendsToAdd')}</p>}
    </div>
  )
}

