import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { Button } from '../../components/ui/Button'
import { PageHeader } from '../../components/ui/PageHeader'
import { FullScreenSpinner } from '../../components/ui/Spinner'
import { FormError } from '../auth/AuthLayout'
import { useFriends } from '../friends/api'
import { FriendPicker } from '../friends/FriendPicker'
import { toggleInSet } from '../../lib/sets'
import { useMyProfile } from '../profile/api'
import { CurrencySelect } from './CurrencySelect'
import { useCreateGroup } from './api'

export function NewGroupPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { data: profile } = useMyProfile()
  const { data: friends, isLoading } = useFriends()
  const create = useCreateGroup()

  const [name, setName] = useState('')
  const [currency, setCurrency] = useState<string>()
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [nameError, setNameError] = useState<string>()

  const chosenCurrency = currency ?? profile?.main_currency ?? 'DZD'

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed || trimmed.length > 60) return setNameError('errors.groupName')
    setNameError(undefined)
    const id = await create.mutateAsync({ name: trimmed, currency: chosenCurrency, memberIds: [...selected] })
    navigate(`/groups/${id}`, { replace: true })
  }

  return (
    <div>
      <PageHeader title={t('groups.newGroup')} back="/groups" />
      <form onSubmit={onSubmit} className="space-y-6" noValidate>
        <FormError message={create.error?.message} />
        <Card className="space-y-4">
          <Input
            label={t('groups.name')}
            placeholder={t('groups.namePlaceholder')}
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={nameError}
          />
          <CurrencySelect label={t('groups.currency')} value={chosenCurrency} onChange={setCurrency} />
        </Card>

        <section>
          <div className="flex items-baseline justify-between px-1 pb-2">
            <h2 className="text-[13px] font-medium text-muted">{t('groups.selectFriends')}</h2>
            {selected.size > 0 && <span className="text-[13px] text-accent-fg">{t('groups.selected', { count: selected.size })}</span>}
          </div>
          {isLoading ? (
            <FullScreenSpinner />
          ) : (
            <FriendPicker people={friends} selected={selected} onToggle={(id) => setSelected((s) => toggleInSet(s, id))} />
          )}
        </section>

        <Button type="submit" loading={create.isPending} className="w-full">
          {t('groups.create')}
        </Button>
      </form>
    </div>
  )
}
