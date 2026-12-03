import { useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ChevronDown } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { PageHeader } from '../../components/ui/PageHeader'
import { FullScreenSpinner } from '../../components/ui/Spinner'
import { parseAmount } from '../../lib/split'
import { FormError } from '../auth/AuthLayout'
import { useFriends } from '../friends/api'
import { useMyProfile } from '../profile/api'
import { MoneyFields, Toggle } from './MoneyFields'
import { useCreateLoan } from './api'

/** "I lent / I borrowed" between me and a friend (/loans/new?friend=…&dir=lent|borrowed). */
export function LoanFormPage() {
  const [params] = useSearchParams()
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { data: me } = useMyProfile()
  const { data: friends, isLoading } = useFriends()
  const create = useCreateLoan()

  const [friendId, setFriendId] = useState(params.get('friend') ?? '')
  const [direction, setDirection] = useState<'lent' | 'borrowed'>(params.get('dir') === 'borrowed' ? 'borrowed' : 'lent')
  const [amountText, setAmountText] = useState('')
  const [currency, setCurrency] = useState<string>()
  const [note, setNote] = useState('')
  const [errors, setErrors] = useState<{ amount?: string; friend?: string }>({})

  const friend = friends.find((f) => f.id === friendId)
  const friendName = friend ? friend.full_name || friend.username : '…'
  const cur = currency ?? me?.main_currency ?? 'DZD'
  const back = params.get('friend') ? `/people/${params.get('friend')}` : '/'

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const amount = parseAmount(amountText)
    const errs = {
      amount: !amount || amount <= 0 ? 'errors.amount' : undefined,
      friend: !friendId ? 'expenses.chooseWith' : undefined,
    }
    setErrors(errs)
    if (errs.amount || errs.friend || !amount) return
    await create.mutateAsync({ friendId, direction, amount, currency: cur, note })
    navigate(`/people/${friendId}`, { replace: true })
  }

  if (isLoading) return <FullScreenSpinner />

  return (
    <div>
      <PageHeader title={t('debts.addLoan')} back={back} />
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        <FormError message={create.error?.message} />

        {!params.get('friend') && (
          <div>
            <label htmlFor="loan-friend" className="mb-1.5 block text-sm font-medium text-muted">
              {t('debts.friend')}
            </label>
            <div className="relative">
              <select
                id="loan-friend"
                value={friendId}
                onChange={(e) => setFriendId(e.target.value)}
                className={`h-12 w-full appearance-none rounded-xl border bg-card ps-3.5 pe-10 text-[15px] outline-none focus:border-accent ${
                  errors.friend ? 'border-red-500' : 'border-line'
                }`}
              >
                <option value="" disabled>
                  {t('debts.chooseFriend')}
                </option>
                {friends.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.full_name || f.username}
                  </option>
                ))}
              </select>
              <ChevronDown size={18} className="pointer-events-none absolute end-3.5 top-1/2 -translate-y-1/2 text-muted" />
            </div>
          </div>
        )}

        <Toggle
          value={direction}
          onChange={setDirection}
          options={[
            { value: 'lent', label: t('debts.lentTo', { name: friendName }) },
            { value: 'borrowed', label: t('debts.borrowedFrom', { name: friendName }) },
          ]}
        />

        <Card className="space-y-4">
          <MoneyFields amount={amountText} onAmount={setAmountText} currency={cur} onCurrency={setCurrency} error={errors.amount} />
          <Input label={t('expenses.note')} placeholder={t('debts.loanNotePlaceholder')} maxLength={200} dir="auto" value={note} onChange={(e) => setNote(e.target.value)} />
        </Card>

        <Button type="submit" loading={create.isPending} className="w-full">
          {t('debts.save')}
        </Button>
      </form>
    </div>
  )
}
