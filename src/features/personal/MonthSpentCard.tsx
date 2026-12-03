import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ChartColumn, ChevronRight } from 'lucide-react'
import { todayISO } from '../../lib/dates'
import { formatMoney } from '../../lib/money'
import { monthOf, totalsByMonth } from '../../lib/spending'
import { useConvert } from '../currency/api'
import { useMySpending } from './api'

/** Home: "Spent this month" with a link to the Activity charts. */
export function MonthSpentCard() {
  const { t, i18n } = useTranslation()
  const { items, isLoading } = useMySpending()
  const { toMain, main } = useConvert()
  const month = monthOf(todayISO())
  const total = useMemo(() => totalsByMonth(items, [month], toMain).totals[0].total, [items, month, toMain])

  if (isLoading) return null
  return (
    <Link to="/activity" className="flex items-center gap-3 rounded-[var(--radius-card)] border border-line bg-card shadow-card p-4 transition hover:border-accent/40">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-fg">
        <ChartColumn size={20} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm text-muted">{t('spending.thisMonth')}</p>
        <p className="text-lg font-semibold tabular-nums" dir="ltr">
          {formatMoney(total, main, i18n.language)}
        </p>
      </div>
      <ChevronRight size={18} className="text-muted rtl:rotate-180" />
    </Link>
  )
}
