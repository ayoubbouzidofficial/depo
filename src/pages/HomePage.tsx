import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowDownLeft, ArrowUpRight, Plus, UserPlus } from 'lucide-react'
import { formatMoney } from '../lib/money'
import { HomeBalances } from '../features/debts/HomeBalances'
import { MonthSpentCard } from '../features/personal/MonthSpentCard'
import { useMyBalances } from '../features/debts/api'
import { Avatar } from '../components/ui/Avatar'
import { CountBadge } from '../components/ui/Badge'
import { SweepHeadline } from '../components/ui/SweepHeadline'
import { useMyProfile } from '../features/profile/api'
import { useIncomingCount } from '../features/friends/api'

export function HomePage() {
  const { t, i18n } = useTranslation()
  const lang = i18n.language
  const { data: profile } = useMyProfile()
  const balances = useMyBalances()
  const incoming = useIncomingCount()
  const firstName = profile?.full_name.split(' ')[0] || profile?.username
  const currency = profile?.main_currency ?? 'DZD'
  const ready = !!profile && !balances.isLoading

  return (
    <div className="space-y-6">
      {/* Greeting: quiet, so the balance below leads */}
      <header className="flex items-center gap-3">
        <Link to="/profile" aria-label={t('tabs.profile')} className="rounded-full">
          <Avatar url={profile?.avatar_url} name={profile?.full_name} size={40} />
        </Link>
        <p className="min-w-0 flex-1 truncate text-[15px] text-muted">
          {t('home.hello')}
          {firstName && <span className="font-medium text-ink">{lang === 'ar' ? '، ' : ', '}{firstName}</span>}
        </p>
        <Link
          to="/friends"
          aria-label={t('friends.open')}
          className="relative flex size-11 items-center justify-center rounded-full border border-line bg-card text-ink shadow-card transition-colors duration-150 hover:bg-raised active:scale-95"
        >
          <UserPlus size={19} strokeWidth={1.75} />
          <CountBadge count={incoming} className="absolute -end-1 -top-1" />
        </Link>
      </header>

      {/* Hero: the signature moment. Total balance, then what makes it up, then the next action. */}
      <section aria-labelledby="balance-label" className="hero-surface rounded-[1.5rem] p-6">
        <p id="balance-label" className="text-sm font-medium text-muted">
          {t('home.totalBalance')}
        </p>

        <div className="mt-2 min-h-[2.75rem]">
          {ready ? (
            <SweepHeadline dir="ltr" className="text-[2.5rem] leading-[1.1] font-semibold tracking-[-0.035em] tabular-nums sm:text-5xl rtl:text-right">
              {formatMoney(balances.owedToMe - balances.iOwe, currency, lang)}
            </SweepHeadline>
          ) : (
            <div className="skeleton h-11 w-56" aria-hidden />
          )}
        </div>

        <dl className="mt-6 grid grid-cols-2 divide-x divide-line">
          <div className="pe-4">
            <dt className="flex items-center gap-2 text-[13px] text-muted">
              <span className="flex size-6 items-center justify-center rounded-full bg-cyan/12 text-cyan">
                <ArrowDownLeft size={14} strokeWidth={2} className="rtl:-scale-x-100" />
              </span>
              {t('home.owed')}
            </dt>
            <dd className="mt-1.5 text-[15px] font-semibold tabular-nums sm:text-[17px]" dir="ltr">
              {ready ? formatMoney(balances.owedToMe, currency, lang) : <span className="skeleton inline-block h-5 w-24 align-middle" />}
            </dd>
          </div>
          <div className="ps-4">
            <dt className="flex items-center gap-2 text-[13px] text-muted">
              <span className="flex size-6 items-center justify-center rounded-full bg-accent-soft text-accent-fg">
                <ArrowUpRight size={14} strokeWidth={2} className="rtl:-scale-x-100" />
              </span>
              {t('home.owe')}
            </dt>
            <dd className="mt-1.5 text-[15px] font-semibold tabular-nums sm:text-[17px]" dir="ltr">
              {ready ? formatMoney(balances.iOwe, currency, lang) : <span className="skeleton inline-block h-5 w-24 align-middle" />}
            </dd>
          </div>
        </dl>

        <Link
          to="/expenses/new"
          className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-[var(--radius-control)] bg-accent text-[15px] font-medium text-on-accent shadow-[0_1px_0_rgb(255_255_255/0.12)_inset] transition-[transform,filter] duration-150 hover:brightness-110 active:scale-[0.97]"
        >
          <Plus size={18} strokeWidth={2} /> {t('home.addExpense')}
        </Link>
      </section>

      <MonthSpentCard />

      <HomeBalances />
    </div>
  )
}
