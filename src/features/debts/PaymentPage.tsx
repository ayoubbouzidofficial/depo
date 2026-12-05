import { useParams, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { CircleCheck, Clock, CircleX } from 'lucide-react'
import { Avatar } from '../../components/ui/Avatar'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { PageHeader } from '../../components/ui/PageHeader'
import { FullScreenSpinner } from '../../components/ui/Spinner'
import { formatDay } from '../../lib/dates'
import { formatMoney } from '../../lib/money'
import { supabase } from '../../lib/supabase'
import { FormError } from '../auth/AuthLayout'
import { useUserId } from '../auth/useAuth'
import { useRespondSettlement } from '../pending/api'
import { useDeleteLedgerEntry, useProfiles } from './api'

interface Settlement {
  id: string
  from_user: string
  to_user: string
  created_by: string
  amount: number
  currency: string
  note: string | null
  status: 'pending' | 'confirmed' | 'rejected'
  created_at: string
}

/** One payment (/payments/:id): confirm or reject it when someone says they paid you. */
export function PaymentPage() {
  const { id = '' } = useParams()
  const { t, i18n } = useTranslation()
  const lang = i18n.language
  const navigate = useNavigate()
  const uid = useUserId()
  const respond = useRespondSettlement()
  const del = useDeleteLedgerEntry()
  const q = useQuery({
    queryKey: ['settlement', id],
    queryFn: async () => {
      const { data, error } = await supabase.from('settlements').select('id, from_user, to_user, created_by, amount, currency, note, status, created_at').eq('id', id).single()
      if (error) throw error
      return { ...(data as Settlement), amount: Number(data.amount) }
    },
  })
  const s = q.data
  const profiles = useProfiles(s ? [s.from_user, s.to_user] : [])

  if (q.isLoading) return <FullScreenSpinner />
  if (!s)
    return (
      <div>
        <PageHeader title={t('payment.title')} back="/" />
        <FormError message={q.error?.message ?? 'errors.generic'} />
      </div>
    )

  const name = (pid: string) => {
    if (pid === uid) return t('expenses.you')
    const p = profiles.data?.get(pid)
    return p ? p.full_name || p.username : '…'
  }
  const other = s.from_user === uid ? s.to_user : s.from_user
  const otherProfile = profiles.data?.get(other)
  const canAnswer = s.status === 'pending' && s.to_user === uid
  const canCancel = s.status === 'pending' && s.created_by === uid

  const StatusIcon = s.status === 'confirmed' ? CircleCheck : s.status === 'rejected' ? CircleX : Clock
  const statusCls = s.status === 'confirmed' ? 'text-success' : s.status === 'rejected' ? 'text-danger' : 'text-muted'

  return (
    <div className="space-y-5">
      <PageHeader title={t('payment.title')} back={`/people/${other}`} />
      <FormError message={(respond.error ?? del.error)?.message} />

      <Card className="flex flex-col items-center text-center">
        <Avatar url={otherProfile?.avatar_url} name={name(other)} size={64} />
        <p className="mt-3 text-[15px] text-muted">{t('payment.line', { from: name(s.from_user), to: name(s.to_user) })}</p>
        <p className="num-xl mt-1 text-4xl" dir="ltr">
          {formatMoney(s.amount, s.currency, lang)}
        </p>
        {s.note && (
          <p dir="auto" className="mt-2 text-sm text-muted">
            {s.note}
          </p>
        )}
        <p className="mt-1 text-xs text-muted">{formatDay(s.created_at.slice(0, 10), lang)}</p>
        <p className={`mt-4 flex items-center gap-1.5 text-sm font-semibold ${statusCls}`}>
          <StatusIcon size={16} /> {t(`payment.status.${s.status}`)}
        </p>
      </Card>

      {canAnswer && (
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" disabled={respond.isPending} onClick={() => respond.mutate({ id, confirm: false }, { onSuccess: () => q.refetch() })}>
            {t('pending.notReceived')}
          </Button>
          <Button loading={respond.isPending} onClick={() => respond.mutate({ id, confirm: true }, { onSuccess: () => q.refetch() })}>
            {t('pending.confirm')}
          </Button>
        </div>
      )}
      {canCancel && (
        <Button
          variant="danger"
          className="w-full"
          loading={del.isPending}
          onClick={() => del.mutate({ kind: 'settlement', id }, { onSuccess: () => navigate(`/people/${other}`, { replace: true }) })}
        >
          {t('payment.cancel')}
        </Button>
      )}
    </div>
  )
}
