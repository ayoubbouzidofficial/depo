import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowDownLeft, ArrowUpRight, Plus, UserPlus } from 'lucide-react'
import { formatMoney } from '../lib/money'
import { HomeBalances } from '../features/debts/HomeBalances'
import { MonthSpentCard } from '../features/personal/MonthSpentCard'
import { useMyBalances } from '../features/debts/api'
import { Avatar } from '../components/ui/Avatar'
import { CountBadge } from '../components/ui/Badge'
import { useMyProfile } from '../features/profile/api'
import { useIncomingCount } from '../features/friends/api'

export function HomePage() {
  const { t, i18n } = useTranslation()
  const { data: profile } = useMyProfile()
  const balances = useMyBalances()
  const incoming = useIncomingCount()
  const firstName = profile?.full_name.split(' ')[0] || profile?.username
  const currency = profile?.main_currency ?? 'DZD'

  return (
    <div className="space-y-5">
      <header className="flex items-center gap-3">
        <Link to="/profile" aria-label={t('tabs.profile')}>
          <Avatar url={profile?.avatar_url} name={profile?.full_name} size={40} />
        </Link>
        <div>
          <p className="text-sm text-muted">{t('home.hello')}</p>
          <h1 className="text-lg leading-tight font-semibold tracking-tight">{firstName ?? ' '}</h1>
        </div>
        <Link
          to="/friends"
          aria-label={t('friends.open')}
          className="relative ms-auto flex size-10 items-center justify-center rounded-full border border-line bg-card text-ink transition hover:bg-bg"
        >
          <UserPlus size={19} />
          <CountBadge count={incoming} className="absolute -end-1 -top-1" />
        </Link>
      </header>

      <section className="rounded-3xl bg-accent p-6 text-white">
        <p className="text-sm text-white/75">{t('home.totalBalance')}</p>
        <p className="mt-1 text-4xl font-semibold tracking-tight tabular-nums" dir="ltr">
          {formatMoney(balances.owedToMe - balances.iOwe, currency, i18n.language)}
        </p>
        <div className="mt-6 grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-2xl bg-white/12 p-3">
            <div className="flex items-center gap-1.5 text-white/75">
              <ArrowDownLeft size={16} className="rtl:-scale-x-100" /> {t('home.owed')}
            </div>
            <p className="mt-1 font-semibold tabular-nums" dir="ltr">{formatMoney(balances.owedToMe, currency, i18n.language)}</p>
          </div>
          <div className="rounded-2xl bg-white/12 p-3">
            <div className="flex items-center gap-1.5 text-white/75">
              <ArrowUpRight size={16} className="rtl:-scale-x-100" /> {t('home.owe')}
            </div>
            <p className="mt-1 font-semibold tabular-nums" dir="ltr">{formatMoney(balances.iOwe, currency, i18n.language)}</p>
          </div>
        </div>
      </section>

      <Link
        to="/expenses/new"
        className="flex w-full items-center justify-center gap-2 rounded-2xl bg-ink py-3.5 font-medium text-bg transition active:scale-[0.98]"
      >
        <Plus size={18} /> {t('home.addExpense')}
      </Link>

      <MonthSpentCard />

      <HomeBalances />
    </div>
  )
}
