import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { formatDay } from '../../lib/dates'
import { formatMoney } from '../../lib/money'
import { useUserId } from '../auth/useAuth'
import { categoryIcon } from './categories'
import { myNet, type Expense } from './api'

/** One expense in a list: icon, title, who paid, and what it means for me. */
export function ExpenseRow({ expense: e, showGroup }: { expense: Expense; showGroup?: boolean }) {
  const { t, i18n } = useTranslation()
  const uid = useUserId()
  const lang = i18n.language
  const Icon = categoryIcon[e.category] ?? categoryIcon.other
  const { myShare, net, involved, pending, myStatus } = myNet(e, uid)
  const payerName = e.paid_by === uid ? t('expenses.you') : e.payer.full_name || e.payer.username

  let status: { text: string; cls: string }
  if (myStatus === 'pending') status = { text: t('pending.waitingForYou'), cls: 'text-muted' }
  else if (myStatus === 'declined') status = { text: t('pending.declined'), cls: 'text-muted' }
  else if (!involved) status = { text: t('expenses.notInvolved'), cls: 'text-muted' }
  else if (net > 0.004) status = { text: t('expenses.youLent', { amount: formatMoney(net, e.currency, lang) }), cls: 'text-accent-fg' }
  else if (net < -0.004) status = { text: t('expenses.youOwe', { amount: formatMoney(myShare, e.currency, lang) }), cls: 'text-danger' }
  else status = { text: t('expenses.settledShare'), cls: 'text-muted' }

  return (
    <Link to={`/expenses/${e.id}`} className="flex items-center gap-3 px-4 py-3 transition hover:bg-raised active:bg-raised">
      <span className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${pending ? 'bg-raised text-muted' : 'bg-accent-soft text-accent-fg'}`}>
        <Icon size={20} />
      </span>
      <div className="min-w-0 flex-1">
        <p dir="auto" className="truncate text-[15px] font-medium">
          {e.note || t(`categories.${e.category}`)}
        </p>
        <p className="truncate text-sm text-muted">
          {t('expenses.paidByLine', { name: payerName, amount: formatMoney(e.amount, e.currency, lang) })}
          {showGroup && e.group && ` · ${e.group.name}`}
        </p>
      </div>
      <div className="shrink-0 text-end">
        <p className="text-xs text-muted">{formatDay(e.spent_at, lang)}</p>
        <p className={`text-sm font-medium tabular-nums ${status.cls}`}>{status.text}</p>
        {pending && myStatus !== 'pending' && (
          <span className="mt-0.5 inline-block rounded-full bg-muted/15 px-2 py-0.5 text-[11px] font-semibold text-muted">{t('pending.badge')}</span>
        )}
      </div>
    </Link>
  )
}
