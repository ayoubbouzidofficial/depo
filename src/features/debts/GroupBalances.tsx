import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowRight, CircleCheck, TriangleAlert } from 'lucide-react'
import { Avatar } from '../../components/ui/Avatar'
import { ListSection } from '../../components/ui/List'
import { memberNets, simplifyDebts } from '../../lib/balances'
import { convert, formatMoney } from '../../lib/money'
import { useUserId } from '../auth/useAuth'
import { useRates } from '../currency/api'
import type { Group } from '../groups/api'
import { useLedger } from './api'

/** Group page: the fewest payments that settle everyone, in the group's currency. */
export function GroupBalances({ group }: { group: Group }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.language
  const uid = useUserId()
  const ledger = useLedger(group.id)
  const fx = useRates()

  const { transfers, missing } = useMemo(() => {
    const conv = (amount: number, cur: string) => convert(amount, cur, group.currency, fx.data?.rates)
    const { nets, missing } = memberNets(ledger.data ?? [], conv)
    return { transfers: simplifyDebts(nets), missing }
  }, [ledger.data, fx.data, group.currency])

  if (ledger.isLoading || fx.isLoading) return null
  const people = new Map(group.members.map((m) => [m.id, m]))
  const label = (id: string) => (id === uid ? t('expenses.you') : people.get(id)?.full_name || people.get(id)?.username || '…')

  return (
    <section>
      <ListSection title={t('debts.whoOwesWhom')}>
        {transfers.length === 0 ? (
          <p className="flex items-center gap-2 px-4 py-4 text-sm text-muted">
            <CircleCheck size={18} className="text-accent" /> {t('debts.everyoneSettled')}
          </p>
        ) : (
          transfers.map((tr) => {
            const mine = tr.from === uid || tr.to === uid
            const other = tr.from === uid ? tr.to : tr.from
            const amountStr = String(tr.amount)
            return (
              <div key={`${tr.from}-${tr.to}`} className="flex items-center gap-2 px-4 py-3">
                <Avatar url={people.get(tr.from)?.avatar_url} name={label(tr.from)} size={30} />
                <span className="max-w-[28%] truncate text-sm font-medium">{label(tr.from)}</span>
                <ArrowRight size={16} className="shrink-0 text-muted rtl:rotate-180" />
                <Avatar url={people.get(tr.to)?.avatar_url} name={label(tr.to)} size={30} />
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{label(tr.to)}</span>
                <span className="shrink-0 text-sm font-semibold tabular-nums" dir="ltr">
                  {formatMoney(tr.amount, group.currency, lang)}
                </span>
                {mine && (
                  <Link
                    to={`/settle?friend=${other}&group=${group.id}&amount=${amountStr}&currency=${group.currency}&dir=${tr.from === uid ? 'pay' : 'receive'}`}
                    className="ms-1 shrink-0 rounded-full bg-accent px-3 py-1.5 text-xs font-medium text-white"
                  >
                    {t('debts.settle')}
                  </Link>
                )}
              </div>
            )
          })
        )}
      </ListSection>
      <p className="mt-2 px-1 text-xs text-muted">{t('debts.simplified', { currency: group.currency })}</p>
      {missing && (
        <p className="mt-1 flex items-center gap-1.5 px-1 text-xs text-amber-600 dark:text-amber-400">
          <TriangleAlert size={13} /> {t('debts.rateMissing')}
        </p>
      )}
    </section>
  )
}
