import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ChevronLeft, ChevronRight, Lock, Plus, TriangleAlert, Users } from 'lucide-react'
import { Card } from '../components/ui/Card'
import { ListSection } from '../components/ui/List'
import { FullScreenSpinner } from '../components/ui/Spinner'
import { formatDay, intlLocale, todayISO } from '../lib/dates'
import { formatMoney } from '../lib/money'
import { categoriesForMonth, monthOf, monthsEnding, shiftMonth, totalsByMonth } from '../lib/spending'
import { FormError } from '../features/auth/AuthLayout'
import { useConvert } from '../features/currency/api'
import { categoryIcon, type Category } from '../features/expenses/categories'
import { MonthlyChart } from '../features/personal/MonthlyChart'
import { useMySpending } from '../features/personal/api'
import { PendingSection } from '../features/pending/PendingSection'

/** Activity tab: what I spent, by month and category, and every item of the month. */
export function ActivityPage() {
  const { t, i18n } = useTranslation()
  const lang = i18n.language
  const { items, isLoading, error } = useMySpending()
  const { toMain, main } = useConvert()
  const thisMonth = monthOf(todayISO())
  const [month, setMonth] = useState(thisMonth)

  const months = useMemo(() => monthsEnding(month, 6), [month])
  const monthly = useMemo(() => totalsByMonth(items, months, toMain), [items, months, toMain])
  const cats = useMemo(() => categoriesForMonth(items, month, toMain), [items, month, toMain])
  const monthItems = items.filter((it) => monthOf(it.day) === month)

  const monthName = new Intl.DateTimeFormat(intlLocale(lang), { month: 'long', year: 'numeric' }).format(
    new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 1),
  )

  return (
    <div className="space-y-5">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold tracking-tight">{t('tabs.activity')}</h1>
        <Link
          to="/expenses/new"
          aria-label={t('expenses.add')}
          className="flex size-10 items-center justify-center rounded-full bg-accent text-white transition active:scale-95"
        >
          <Plus size={20} />
        </Link>
      </header>

      <PendingSection />

      {/* Month switcher */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => setMonth(shiftMonth(month, -1))}
          aria-label={t('spending.prevMonth')}
          className="flex size-10 items-center justify-center rounded-full border border-line bg-card"
        >
          <ChevronLeft size={20} className="rtl:rotate-180" />
        </button>
        <p className="font-semibold capitalize">{monthName}</p>
        <button
          type="button"
          onClick={() => setMonth(shiftMonth(month, 1))}
          disabled={month >= thisMonth}
          aria-label={t('spending.nextMonth')}
          className="flex size-10 items-center justify-center rounded-full border border-line bg-card disabled:opacity-30"
        >
          <ChevronRight size={20} className="rtl:rotate-180" />
        </button>
      </div>

      <FormError message={error?.message} />
      {isLoading ? (
        <FullScreenSpinner />
      ) : (
        <>
          <Card>
            <p className="text-sm text-muted">{t('spending.spentIn', { month: monthName })}</p>
            <p className="mt-1 text-4xl font-semibold tracking-tight tabular-nums" dir="ltr">
              {formatMoney(cats.total, main, lang)}
            </p>
            <div className="mt-4">
              <MonthlyChart data={monthly.totals} selected={month} currency={main} onSelect={setMonth} />
            </div>
            {(monthly.missing || cats.missing) && (
              <p className="mt-2 flex items-center gap-1.5 text-xs text-warning">
                <TriangleAlert size={13} /> {t('debts.rateMissing')}
              </p>
            )}
          </Card>

          {cats.rows.length > 0 && (
            <ListSection title={t('spending.byCategory')}>
              {cats.rows.map((r) => {
                const Icon = categoryIcon[r.category as Category] ?? categoryIcon.other
                const pct = Math.round(r.share * 100)
                return (
                  <div key={r.category} className="flex items-center gap-3 px-4 py-3" title={`${t(`categories.${r.category}`)}: ${pct}%`}>
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-fg">
                      <Icon size={18} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-[15px]">{t(`categories.${r.category}`)}</span>
                        <span className="shrink-0 text-[15px] font-medium tabular-nums" dir="ltr">
                          {formatMoney(r.total, main, lang)}
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-bg">
                          <div className="h-full rounded-full bg-chart" style={{ width: `${Math.max(pct, 2)}%` }} />
                        </div>
                        <span className="w-9 shrink-0 text-end text-xs text-muted tabular-nums">{pct}%</span>
                      </div>
                    </div>
                  </div>
                )
              })}
            </ListSection>
          )}

          <ListSection title={t('spending.items')}>
            {monthItems.length === 0 && <p className="px-4 py-6 text-center text-sm text-muted">{t('spending.empty')}</p>}
            {monthItems.map((it) => {
              const Icon = categoryIcon[it.category as Category] ?? categoryIcon.other
              const inMain = it.currency !== main ? toMain(it.amount, it.currency) : null
              return (
                <Link
                  key={`${it.kind}-${it.id}`}
                  to={it.kind === 'shared' ? `/expenses/${it.id}` : `/personal/${it.id}`}
                  className="flex items-center gap-3 px-4 py-3 transition hover:bg-raised"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-fg">
                    <Icon size={18} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p dir="auto" className="truncate text-[15px]">
                      {it.note || t(`categories.${it.category}`)}
                    </p>
                    <p className="flex items-center gap-1 truncate text-xs text-muted">
                      {it.kind === 'personal' ? <Lock size={11} /> : <Users size={11} />}
                      {it.kind === 'personal' ? t('personal.label') : it.groupName ?? t('spending.myShare')} · {formatDay(it.day, lang)}
                    </p>
                  </div>
                  <div className="shrink-0 text-end" dir="ltr">
                    <p className="text-[15px] font-medium tabular-nums">{formatMoney(it.amount, it.currency, lang)}</p>
                    {inMain !== null && <p className="text-xs text-muted tabular-nums">≈ {formatMoney(inMain, main, lang)}</p>}
                  </div>
                </Link>
              )
            })}
          </ListSection>
        </>
      )}
    </div>
  )
}
