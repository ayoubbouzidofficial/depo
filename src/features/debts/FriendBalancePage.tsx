import { Link, useLocation, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { CircleCheck, HandCoins, Plus, Receipt, Trash2 } from 'lucide-react'
import { Avatar } from '../../components/ui/Avatar'
import { Card } from '../../components/ui/Card'
import { ListSection } from '../../components/ui/List'
import { PageHeader } from '../../components/ui/PageHeader'
import { FullScreenSpinner } from '../../components/ui/Spinner'
import { balancesByPerson, type LedgerEntry } from '../../lib/balances'
import { formatDay } from '../../lib/dates'
import { formatMoney } from '../../lib/money'
import { FormError } from '../auth/AuthLayout'
import { useUserId } from '../auth/useAuth'
import { useFriends } from '../friends/api'
import { BalanceText } from './BalanceText'
import { PendingSection } from '../pending/PendingSection'
import { useDeleteLedgerEntry, useLedger, useProfiles } from './api'

/** My balance and history with one person (/people/:id). */
export function FriendBalancePage() {
  const { id = '' } = useParams()
  const { t, i18n } = useTranslation()
  const lang = i18n.language
  const uid = useUserId()
  const ledger = useLedger()
  const profiles = useProfiles([id])
  const { data: friends } = useFriends()
  const del = useDeleteLedgerEntry()
  const notice = (useLocation().state as { notice?: string } | null)?.notice

  const person = profiles.data?.get(id)
  const name = person ? person.full_name || person.username : ''
  const isFriend = friends.some((f) => f.id === id)

  const between = (ledger.data ?? []).filter(
    (e) => (e.debtor === uid && e.creditor === id) || (e.debtor === id && e.creditor === uid),
  )
  const byCurrency = uid ? balancesByPerson(between, uid).get(id) : undefined
  const hasDebt = !!byCurrency && Object.keys(byCurrency).length > 0

  if (ledger.isLoading || profiles.isLoading) return <FullScreenSpinner />

  function describe(e: LedgerEntry) {
    if (e.kind === 'loan') return e.creditor === uid ? t('debts.loanYouLent', { name }) : t('debts.loanTheyLent', { name })
    if (e.kind === 'settlement') return e.creditor === uid ? t('debts.youPaid', { name }) : t('debts.paidYou', { name })
    return e.note || t('debts.sharedExpense')
  }

  function remove(e: LedgerEntry) {
    if (e.kind === 'expense') return
    if (window.confirm(t('debts.deleteConfirm'))) del.mutate({ kind: e.kind, id: e.ref_id })
  }

  const btn = 'flex h-12 items-center justify-center gap-2 rounded-xl text-[15px] font-medium transition active:scale-[0.98]'

  return (
    <div className="space-y-5">
      <PageHeader title={name} back="/" />
      <FormError message={ledger.error?.message ?? del.error?.message} />
      {notice && <p className="rounded-xl bg-accent-soft px-4 py-3 text-sm text-accent-fg">{t(notice)}</p>}
      <PendingSection otherId={id} />

      <Card className="flex flex-col items-center text-center">
        <Avatar url={person?.avatar_url} name={name} size={64} />
        <p className="mt-3 text-lg font-semibold">{name}</p>
        {person && (
          <p className="text-sm text-muted" dir="ltr">
            @{person.username}
          </p>
        )}
        <BalanceText byCurrency={byCurrency} className="mt-3 items-center text-[17px] font-semibold tabular-nums" />
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Link
          to={`/settle?friend=${id}`}
          aria-disabled={!hasDebt}
          className={`${btn} col-span-2 bg-accent text-white ${hasDebt ? '' : 'pointer-events-none opacity-50'}`}
        >
          <CircleCheck size={18} /> {t('debts.settleUp')}
        </Link>
        {isFriend && (
          <>
            <Link to={`/loans/new?friend=${id}&dir=lent`} className={`${btn} border border-line bg-card`}>
              <HandCoins size={18} /> {t('debts.iLent')}
            </Link>
            <Link to={`/loans/new?friend=${id}&dir=borrowed`} className={`${btn} border border-line bg-card`}>
              <HandCoins size={18} className="-scale-x-100" /> {t('debts.iBorrowed')}
            </Link>
            <Link to={`/expenses/new?friend=${id}`} className={`${btn} col-span-2 border border-line bg-card`}>
              <Plus size={18} /> {t('expenses.add')}
            </Link>
          </>
        )}
      </div>

      <ListSection title={t('debts.history')}>
        {between.length === 0 && <p className="px-4 py-6 text-center text-sm text-muted">{t('debts.noHistory')}</p>}
        {between.map((e) => {
          const Icon = e.kind === 'loan' ? HandCoins : e.kind === 'settlement' ? CircleCheck : Receipt
          const inMyFavour = e.creditor === uid
          const body = (
            <>
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-fg">
                <Icon size={18} />
              </span>
              <div className="min-w-0 flex-1">
                <p dir="auto" className="truncate text-[15px]">
                  {describe(e)}
                </p>
                <p className="text-xs text-muted">{formatDay(e.happened_at.slice(0, 10), lang)}</p>
              </div>
              <span
                dir="ltr"
                className={`text-sm font-medium tabular-nums ${
                  e.kind === 'settlement' ? 'text-muted' : inMyFavour ? 'text-accent-fg' : 'text-danger'
                }`}
              >
                {e.kind === 'settlement' ? '' : inMyFavour ? '+' : '−'}
                {formatMoney(e.amount, e.currency, lang)}
              </span>
            </>
          )
          return (
            <div key={`${e.kind}-${e.ref_id}-${e.debtor}`} className="flex items-center">
              {e.kind === 'expense' ? (
                <Link to={`/expenses/${e.ref_id}`} className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 hover:bg-raised">
                  {body}
                </Link>
              ) : (
                <div className="flex min-w-0 flex-1 items-center gap-3 py-3 ps-4">{body}</div>
              )}
              {e.kind !== 'expense' && e.created_by === uid && (
                <button
                  type="button"
                  onClick={() => remove(e)}
                  aria-label={t('debts.delete')}
                  title={t('debts.delete')}
                  className="mx-2 flex size-9 shrink-0 items-center justify-center rounded-full text-muted hover:text-danger"
                >
                  <Trash2 size={16} />
                </button>
              )}
              {e.kind !== 'expense' && e.created_by !== uid && <span className="w-4" />}
            </div>
          )
        })}
      </ListSection>
    </div>
  )
}
