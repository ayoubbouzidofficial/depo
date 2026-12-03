import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Plus } from 'lucide-react'
import { ExpenseList } from '../features/expenses/ExpenseList'

/** Activity tab: all expenses I'm part of (charts and more come in Phase 9). */
export function ActivityPage() {
  const { t } = useTranslation()
  return (
    <div>
      <header className="mb-5 flex items-center justify-between">
        <h1 className="text-2xl font-semibold tracking-tight">{t('tabs.activity')}</h1>
        <Link
          to="/expenses/new"
          aria-label={t('expenses.add')}
          className="flex size-10 items-center justify-center rounded-full bg-accent text-white transition active:scale-95"
        >
          <Plus size={20} />
        </Link>
      </header>
      <ExpenseList />
    </div>
  )
}
