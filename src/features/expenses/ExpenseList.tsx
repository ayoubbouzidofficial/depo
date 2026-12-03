import { useTranslation } from 'react-i18next'
import { Receipt } from 'lucide-react'
import { FullScreenSpinner } from '../../components/ui/Spinner'
import { FormError } from '../auth/AuthLayout'
import { ExpenseRow } from './ExpenseRow'
import { useExpenses } from './api'

/** Expenses of one group, or all of mine (Activity tab). */
export function ExpenseList({ groupId }: { groupId?: string }) {
  const { t } = useTranslation()
  const { data, isLoading, error } = useExpenses({ groupId })

  if (isLoading) return <FullScreenSpinner />
  if (error) return <FormError message={error.message} />
  if (!data?.length)
    return (
      <div className="flex flex-col items-center rounded-2xl border border-dashed border-line px-6 py-10 text-center">
        <span className="mb-3 flex size-12 items-center justify-center rounded-2xl bg-accent-soft text-accent-fg">
          <Receipt size={22} />
        </span>
        <p className="font-medium">{t('expenses.empty')}</p>
        <p className="mt-1 text-sm text-muted">{t('expenses.emptyHint')}</p>
      </div>
    )

  return (
    <div className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-line bg-card shadow-card">
      {data.map((e) => (
        <ExpenseRow key={e.id} expense={e} showGroup={!groupId} />
      ))}
    </div>
  )
}
