import { useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Info } from 'lucide-react'
import { Avatar } from '../../components/ui/Avatar'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { PageHeader } from '../../components/ui/PageHeader'
import { FullScreenSpinner } from '../../components/ui/Spinner'
import { balancesByPerson } from '../../lib/balances'
import { parseAmount } from '../../lib/split'
import { FormError } from '../auth/AuthLayout'
import { useUserId } from '../auth/useAuth'
import { useGroup } from '../groups/api'
import { useMyProfile } from '../profile/api'
import { MoneyFields, Toggle } from './MoneyFields'
import { useCreateSettlement, useLedger, useProfiles } from './api'

/**
 * Record a payment made outside the app.
 * /settle?friend=ID                       → overall balance with that person (amount suggested)
 * /settle?friend=ID&group=G&amount=…&currency=…&dir=pay|receive → a group balance
 */
export function SettleUpPage() {
  const [params] = useSearchParams()
  const uid = useUserId()
  const otherId = params.get('friend') ?? ''
  const groupId = params.get('group')
  const ledger = useLedger()
  const profiles = useProfiles([otherId])
  const group = useGroup(groupId ?? '')
  const { data: me } = useMyProfile()

  if (ledger.isLoading || profiles.isLoading || (groupId && group.isLoading) || !me) return <FullScreenSpinner />

  // Suggestion: from the URL (group page), otherwise the biggest open balance with this person
  let amount = params.get('amount') ?? ''
  let currency = params.get('currency') ?? me.main_currency
  let direction: 'pay' | 'receive' = params.get('dir') === 'receive' ? 'receive' : 'pay'
  if (!params.get('amount') && uid && ledger.data) {
    const mine = balancesByPerson(ledger.data, uid).get(otherId) ?? {}
    const biggest = Object.entries(mine).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0]
    if (biggest) {
      currency = biggest[0]
      amount = String(Math.abs(biggest[1]))
      direction = biggest[1] > 0 ? 'receive' : 'pay'
    }
  }

  const other = profiles.data?.get(otherId)
  return (
    <SettleForm
      otherId={otherId}
      otherName={other ? other.full_name || other.username : ''}
      otherAvatar={other?.avatar_url ?? null}
      groupId={groupId}
      groupName={group.data?.name}
      initial={{ amount, currency, direction }}
    />
  )
}

function SettleForm({
  otherId,
  otherName,
  otherAvatar,
  groupId,
  groupName,
  initial,
}: {
  otherId: string
  otherName: string
  otherAvatar: string | null
  groupId: string | null
  groupName?: string
  initial: { amount: string; currency: string; direction: 'pay' | 'receive' }
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const create = useCreateSettlement()
  const [direction, setDirection] = useState(initial.direction)
  const [amountText, setAmountText] = useState(initial.amount)
  const [currency, setCurrency] = useState(initial.currency)
  const [note, setNote] = useState('')
  const [error, setError] = useState<string>()
  const back = groupId ? `/groups/${groupId}` : `/people/${otherId}`

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const amount = parseAmount(amountText)
    if (!amount || amount <= 0) return setError('errors.amount')
    setError(undefined)
    await create.mutateAsync({ otherId, direction, groupId, amount, currency, note })
    navigate(back, { replace: true })
  }

  return (
    <div>
      <PageHeader title={t('debts.settleUp')} back={back} />
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        <FormError message={create.error?.message} />

        <div className="flex flex-col items-center py-2">
          <Avatar url={otherAvatar} name={otherName} size={64} />
          <p className="mt-2 font-semibold">{otherName}</p>
        </div>

        <Toggle
          value={direction}
          onChange={setDirection}
          options={[
            { value: 'pay', label: t('debts.pay', { name: otherName }) },
            { value: 'receive', label: t('debts.receive', { name: otherName }) },
          ]}
        />

        <Card className="space-y-4">
          <MoneyFields amount={amountText} onAmount={setAmountText} currency={currency} onCurrency={setCurrency} error={error} />
          <Input label={t('expenses.note')} placeholder={t('debts.settleNotePlaceholder')} maxLength={200} dir="auto" value={note} onChange={(e) => setNote(e.target.value)} />
        </Card>

        <p className="flex gap-2 px-1 text-sm text-muted">
          <Info size={16} className="mt-0.5 shrink-0" />
          {groupId ? t('debts.groupSettleHint', { group: groupName ?? '' }) : t('debts.settleHint')}
        </p>

        <Button type="submit" loading={create.isPending} className="w-full">
          {t('debts.save')}
        </Button>
      </form>
    </div>
  )
}
