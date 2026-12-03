import { useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Lock, Trash2 } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { PageHeader } from '../../components/ui/PageHeader'
import { FullScreenSpinner } from '../../components/ui/Spinner'
import { todayISO } from '../../lib/dates'
import { parseAmount } from '../../lib/split'
import { FormError } from '../auth/AuthLayout'
import { MoneyFields } from '../debts/MoneyFields'
import { CategoryPicker } from '../expenses/CategoryPicker'
import type { Category } from '../expenses/categories'
import { useMyProfile } from '../profile/api'
import { useDeletePersonal, usePersonalExpenses, useSavePersonal, type PersonalExpense } from './api'

/** Add (/personal/new) or edit (/personal/:id) an expense that's just for me. */
export function PersonalExpensePage() {
  const { id } = useParams()
  const { t } = useTranslation()
  const { data: me } = useMyProfile()
  const list = usePersonalExpenses()
  const existing = id ? list.data?.find((p) => p.id === id) : undefined

  if (!me || list.isLoading) return <FullScreenSpinner />
  if (id && !existing)
    return (
      <div>
        <PageHeader title={t('personal.title')} back="/activity" />
        <FormError message="errors.generic" />
      </div>
    )

  return <PersonalForm key={id ?? 'new'} existing={existing} defaultCurrency={me.main_currency} />
}

function PersonalForm({ existing, defaultCurrency }: { existing?: PersonalExpense; defaultCurrency: string }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const save = useSavePersonal()
  const del = useDeletePersonal()
  const [amountText, setAmountText] = useState(existing ? String(existing.amount) : '')
  const [currency, setCurrency] = useState(existing?.currency ?? defaultCurrency)
  const [category, setCategory] = useState<Category>(existing?.category ?? 'food')
  const [note, setNote] = useState(existing?.note ?? '')
  const [date, setDate] = useState(existing?.spent_at ?? todayISO())
  const [error, setError] = useState<string>()

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const amount = parseAmount(amountText)
    if (!amount || amount <= 0) return setError('errors.amount')
    setError(undefined)
    await save.mutateAsync({ id: existing?.id, amount, currency, category, note, spent_at: date })
    navigate('/activity', { replace: true })
  }

  async function onDelete() {
    if (!existing || !window.confirm(t('expenses.deleteConfirm'))) return
    await del.mutateAsync(existing.id)
    navigate('/activity', { replace: true })
  }

  return (
    <div>
      <PageHeader title={existing ? t('personal.edit') : t('personal.add')} back="/activity" />
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        <FormError message={save.error?.message ?? del.error?.message} />
        <p className="flex items-center gap-2 px-1 text-sm text-muted">
          <Lock size={15} /> {t('personal.privateHint')}
        </p>

        <Card className="space-y-4">
          <MoneyFields amount={amountText} onAmount={setAmountText} currency={currency} onCurrency={setCurrency} error={error} />
          <Input label={t('expenses.note')} placeholder={t('expenses.notePlaceholder')} maxLength={200} dir="auto" value={note} onChange={(e) => setNote(e.target.value)} />
        </Card>

        <CategoryPicker value={category} onChange={setCategory} />

        <div>
          <label htmlFor="p-date" className="mb-1.5 block text-sm font-medium text-muted">
            {t('expenses.date')}
          </label>
          <input
            id="p-date"
            type="date"
            value={date}
            max={todayISO()}
            onChange={(e) => setDate(e.target.value)}
            className="h-12 w-full rounded-xl border border-line bg-card px-3.5 text-[15px] outline-none focus:border-accent"
          />
        </div>

        <Button type="submit" loading={save.isPending} className="w-full">
          {t('expenses.save')}
        </Button>
        {existing && (
          <Button type="button" variant="danger" onClick={onDelete} loading={del.isPending} className="w-full">
            <Trash2 size={18} /> {t('expenses.delete')}
          </Button>
        )}
      </form>
    </div>
  )
}
