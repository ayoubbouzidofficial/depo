import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Ellipsis, HandCoins, ListOrdered, Plus, UserPlus, UsersRound, Wallet, type LucideIcon } from 'lucide-react'
import { formatMoney } from '../lib/money'
import { HomeBalances } from '../features/debts/HomeBalances'
import { MonthSpentCard } from '../features/personal/MonthSpentCard'
import { useMyBalances } from '../features/debts/api'
import { Avatar } from '../components/ui/Avatar'
import { CountBadge } from '../components/ui/Badge'
import { SweepHeadline } from '../components/ui/SweepHeadline'
import { Sheet } from '../components/ui/Sheet'
import { useMyProfile } from '../features/profile/api'
import { useIncomingCount } from '../features/friends/api'
import { firstNameOf } from '../lib/names'
import { PendingSection } from '../features/pending/PendingSection'

function RoundAction({ to, onClick, icon: Icon, label, badge }: { to?: string; onClick?: () => void; icon: LucideIcon; label: string; badge?: number }) {
  const inner: ReactNode = (
    <>
      <span className="glass relative flex size-14 items-center justify-center rounded-full text-ink">
        <Icon size={22} strokeWidth={2} />
        {!!badge && <CountBadge count={badge} className="absolute -end-0.5 -top-0.5" />}
      </span>
      <span className="max-w-[5.5rem] truncate text-center text-[12.5px] font-semibold text-ink/85">{label}</span>
    </>
  )
  const cls = 'press flex flex-col items-center gap-2 rounded-2xl'
  return to ? (
    <Link to={to} className={cls}>
      {inner}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={cls}>
      {inner}
    </button>
  )
}

export function HomePage() {
  const { t, i18n } = useTranslation()
  const lang = i18n.language
  const { data: profile } = useMyProfile()
  const balances = useMyBalances()
  const incoming = useIncomingCount()
  const [more, setMore] = useState(false)
  const firstName = firstNameOf(profile)
  const currency = profile?.main_currency ?? 'DZD'
  const ready = !!profile && !balances.isLoading

  const moreItems: { to: string; icon: LucideIcon; label: string }[] = [
    { to: '/loans/new', icon: HandCoins, label: t('home.more.loan') },
    { to: '/personal/new', icon: Wallet, label: t('home.more.personal') },
    { to: '/groups/new', icon: UsersRound, label: t('home.more.group') },
    { to: '/activity', icon: ListOrdered, label: t('tabs.activity') },
  ]

  return (
    <div className="space-y-7">
      {/* Greeting */}
      <header className="flex items-center gap-3">
        <Link to="/profile" aria-label={t('tabs.profile')} className="press rounded-full">
          <Avatar url={profile?.avatar_url} name={profile?.full_name} size={44} />
        </Link>
        <div className="min-w-0 flex-1">
          {profile ? (
            <SweepHeadline className="truncate text-[26px] leading-tight font-bold tracking-[-0.025em]">
              {t('home.helloName', { name: firstName })}
            </SweepHeadline>
          ) : (
            <div className="skeleton h-8 w-40" aria-hidden />
          )}
        </div>
      </header>

      {/* Hero: big centered balance */}
      <section aria-labelledby="balance-label" className="flex flex-col items-center pt-4 text-center">
        <p id="balance-label" className="text-[13px] font-semibold tracking-wide text-muted">
          {t('home.balanceLabel', { currency })}
        </p>
        <div className="mt-2 flex min-h-[3.5rem] items-center">
          {ready ? (
            <p dir="ltr" className="num-xl text-[2.9rem] leading-none sm:text-[3.4rem]">
              {formatMoney(balances.owedToMe - balances.iOwe, currency, lang)}
            </p>
          ) : (
            <div className="skeleton h-12 w-56" aria-hidden />
          )}
        </div>
        <Link to="/activity" className="glass press mt-4 rounded-full px-5 py-2 text-[13.5px] font-semibold">
          {t('home.seeActivity')}
        </Link>

        <div className="mt-8 grid w-full grid-cols-4 gap-2">
          <RoundAction to="/expenses/new" icon={Plus} label={t('home.addExpense')} />
          <RoundAction to="/settle" icon={ArrowLeftRight} label={t('home.settleUp')} />
          <RoundAction to="/friends" icon={UserPlus} label={t('home.friends')} badge={incoming} />
          <RoundAction onClick={() => setMore(true)} icon={Ellipsis} label={t('home.moreLabel')} />
        </div>
      </section>

      {/* What makes up the balance */}
      <dl className="glass grid grid-cols-2 divide-x divide-line rounded-[var(--radius-card)] p-4">
        <div className="pe-4">
          <dt className="flex items-center gap-2 text-[13px] text-muted">
            <span className="flex size-6 items-center justify-center rounded-full bg-cyan/12 text-cyan">
              <ArrowDownLeft size={14} strokeWidth={2.2} className="rtl:-scale-x-100" />
            </span>
            {t('home.owed')}
          </dt>
          <dd className="mt-1.5 text-[16px] font-semibold tracking-tight tabular-nums" dir="ltr">
            {ready ? formatMoney(balances.owedToMe, currency, lang) : <span className="skeleton inline-block h-5 w-24 align-middle" />}
          </dd>
        </div>
        <div className="ps-4">
          <dt className="flex items-center gap-2 text-[13px] text-muted">
            <span className="flex size-6 items-center justify-center rounded-full bg-accent-soft text-accent-fg">
              <ArrowUpRight size={14} strokeWidth={2.2} className="rtl:-scale-x-100" />
            </span>
            {t('home.owe')}
          </dt>
          <dd className="mt-1.5 text-[16px] font-semibold tracking-tight tabular-nums" dir="ltr">
            {ready ? formatMoney(balances.iOwe, currency, lang) : <span className="skeleton inline-block h-5 w-24 align-middle" />}
          </dd>
        </div>
      </dl>

      <PendingSection limit={4} />

      <MonthSpentCard />

      <HomeBalances />

      <Sheet open={more} onClose={() => setMore(false)} label={t('home.moreLabel')}>
        <div className="grid grid-cols-4 gap-2 pb-2">
          {moreItems.map((it) => (
            <RoundAction key={it.to} to={it.to} icon={it.icon} label={it.label} />
          ))}
        </div>
      </Sheet>
    </div>
  )
}
