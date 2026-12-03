import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { CircleCheck } from 'lucide-react'
import { Avatar } from '../../components/ui/Avatar'
import { ListSection } from '../../components/ui/List'
import { formatMoney } from '../../lib/money'
import { BalanceText } from './BalanceText'
import { useMyBalances, useProfiles } from './api'

/** Home: everyone I have a non-zero balance with. */
export function HomeBalances() {
  const { t, i18n } = useTranslation()
  const { people, main, isLoading } = useMyBalances()
  const profiles = useProfiles(people.map((p) => p.id))

  if (isLoading) return null
  if (people.length === 0)
    return (
      <div className="flex items-center gap-3 rounded-[var(--radius-card)] border border-line bg-card shadow-card p-4 text-sm text-muted">
        <CircleCheck size={20} className="text-accent-fg" /> {t('debts.allSettled')}
      </div>
    )

  return (
    <ListSection title={t('debts.balances')}>
      {people.map((p) => {
        const prof = profiles.data?.get(p.id)
        const name = prof ? prof.full_name || prof.username : '…'
        const several = Object.keys(p.byCurrency).length > 1
        return (
          <Link key={p.id} to={`/people/${p.id}`} className="flex items-center gap-3 px-4 py-3 transition hover:bg-raised active:bg-raised">
            <Avatar url={prof?.avatar_url} name={name} size={40} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-medium">{name}</p>
              <BalanceText byCurrency={p.byCurrency} className="text-sm" />
            </div>
            {several && (
              <span className={`text-sm font-medium tabular-nums ${p.total >= 0 ? 'text-accent-fg' : 'text-danger'}`} dir="ltr">
                ≈ {formatMoney(Math.abs(p.total), main, i18n.language)}
              </span>
            )}
          </Link>
        )
      })}
    </ListSection>
  )
}
