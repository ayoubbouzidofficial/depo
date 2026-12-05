import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Check, Clock, Pencil, Trash2, Users, X } from 'lucide-react'
import { ConfirmDialog } from '../../components/ui/Sheet'
import { useCancelDelete, usePending, useRespondDelete, useRespondShare } from '../pending/api'
import { Avatar } from '../../components/ui/Avatar'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { ListSection } from '../../components/ui/List'
import { PageHeader } from '../../components/ui/PageHeader'
import { FullScreenSpinner } from '../../components/ui/Spinner'
import { formatDay } from '../../lib/dates'
import { formatMoney } from '../../lib/money'
import { FormError } from '../auth/AuthLayout'
import { useUserId } from '../auth/useAuth'
import { useConvert } from '../currency/api'
import { categoryIcon } from './categories'
import { canEditExpense, useDeleteExpense, useExpense } from './api'

export function ExpenseDetailPage() {
  const { id = '' } = useParams()
  const { t, i18n } = useTranslation()
  const lang = i18n.language
  const navigate = useNavigate()
  const uid = useUserId()
  const { data: e, isLoading, error } = useExpense(id)
  const del = useDeleteExpense()
  const { toMain, main } = useConvert()
  const respondShare = useRespondShare()
  const respondDelete = useRespondDelete()
  const cancelDelete = useCancelDelete()
  const pending = usePending()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [requested, setRequested] = useState(false)

  if (isLoading) return <FullScreenSpinner />
  if (error || !e)
    return (
      <div>
        <PageHeader title={t('expenses.title')} back="/activity" />
        <FormError message={error?.message ?? 'errors.generic'} />
      </div>
    )

  const back = e.group_id ? `/groups/${e.group_id}` : '/activity'
  const Icon = categoryIcon[e.category] ?? categoryIcon.other
  const nameOf = (p: { id: string; full_name: string; username: string }) => (p.id === uid ? t('expenses.you') : p.full_name || p.username)
  const inMain = e.currency !== main ? toMain(e.amount, e.currency) : null

  const mySplit = e.splits.find((s) => s.user_id === uid)
  const mustAnswerShare = mySplit?.status === 'pending'
  const mustApproveDelete = !!pending.data?.some((p) => p.kind === 'expense_delete' && p.incoming && p.ref_id === e.id)
  const iRequestedDelete = !!e.delete_requested_at && e.delete_requested_by === uid
  const requester = e.splits.find((s) => s.user_id === e.delete_requested_by)?.profile ?? (e.creator?.id === e.delete_requested_by ? e.creator : null)

  async function onDelete() {
    const result = await del.mutateAsync(id)
    setConfirmDelete(false)
    if (result === 'deleted') navigate(back, { replace: true })
    else setRequested(true)
  }

  async function answerDelete(approve: boolean) {
    const result = await respondDelete.mutateAsync({ expenseId: id, approve })
    if (result === 'deleted') navigate(back, { replace: true })
  }

  const statusChip = (status: string | undefined) => {
    if (!status || status === 'accepted') return <Check size={15} className="text-success" aria-label={t('pending.accepted')} />
    if (status === 'declined')
      return (
        <span className="flex items-center gap-1 rounded-full bg-danger/10 px-2 py-0.5 text-[11px] font-semibold text-danger">
          <X size={12} /> {t('pending.declined')}
        </span>
      )
    return (
      <span className="flex items-center gap-1 rounded-full bg-muted/15 px-2 py-0.5 text-[11px] font-semibold text-muted">
        <Clock size={12} /> {t('pending.badge')}
      </span>
    )
  }

  return (
    <div className="space-y-5">
      <PageHeader title={t('expenses.title')} back={back} />
      <FormError message={(del.error ?? respondShare.error ?? respondDelete.error ?? cancelDelete.error)?.message} />

      {mustAnswerShare && (
        <Card className="space-y-3 border-accent/40!">
          <p className="text-[15px] font-semibold">
            {t('pending.yourShareQuestion', { amount: formatMoney(mySplit!.share, e.currency, lang) })}
          </p>
          <p className="text-sm text-muted">{t('pending.notCountedYet')}</p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" disabled={respondShare.isPending} onClick={() => respondShare.mutate({ expenseId: id, accept: false })}>
              {t('pending.decline')}
            </Button>
            <Button loading={respondShare.isPending} onClick={() => respondShare.mutate({ expenseId: id, accept: true })}>
              {t('pending.accept')}
            </Button>
          </div>
        </Card>
      )}

      {e.delete_requested_at && (
        <Card className="space-y-3">
          <p className="text-[15px] font-semibold">
            {iRequestedDelete
              ? t('pending.deleteOut', { note: e.note || t('pending.anExpense') })
              : t('pending.deleteIn', { name: requester ? requester.full_name || requester.username : '…', note: e.note || t('pending.anExpense') })}
          </p>
          {mustApproveDelete && (
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" disabled={respondDelete.isPending} onClick={() => answerDelete(false)}>
                {t('pending.refuse')}
              </Button>
              <Button loading={respondDelete.isPending} onClick={() => answerDelete(true)}>
                {t('pending.approve')}
              </Button>
            </div>
          )}
          {iRequestedDelete && (
            <Button variant="secondary" className="w-full" loading={cancelDelete.isPending} onClick={() => cancelDelete.mutate(id)}>
              {t('pending.cancelRequest')}
            </Button>
          )}
        </Card>
      )}
      {requested && !e.delete_requested_at && <p className="rounded-xl bg-accent-soft px-4 py-3 text-sm text-accent-fg">{t('pending.deleteRequested')}</p>}

      <Card className="text-center">
        <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-accent-soft text-accent-fg">
          <Icon size={26} />
        </span>
        <p dir="auto" className="mt-3 text-lg font-semibold">
          {e.note || t(`categories.${e.category}`)}
        </p>
        <p className="mt-1 text-4xl font-semibold tracking-tight tabular-nums" dir="ltr">
          {formatMoney(e.amount, e.currency, lang)}
        </p>
        {inMain !== null && (
          <p className="mt-1 text-sm text-muted tabular-nums" dir="ltr">
            ≈ {formatMoney(inMain, main, lang)}
          </p>
        )}
        <p className="mt-3 text-sm text-muted">
          {t(`categories.${e.category}`)} · {formatDay(e.spent_at, lang)}
        </p>
        {e.group && (
          <Link to={`/groups/${e.group.id}`} className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-accent-fg">
            <Users size={15} /> {e.group.name}
          </Link>
        )}
      </Card>

      <Card className="flex items-center gap-3">
        <Avatar url={e.payer.avatar_url} name={e.payer.full_name || e.payer.username} size={40} />
        <p className="text-[15px]">
          {t('expenses.paidByLine', { name: nameOf(e.payer), amount: formatMoney(e.amount, e.currency, lang) })}
        </p>
      </Card>

      <ListSection title={`${t('expenses.split')} · ${t(`expenses.${e.split_type}`)}`}>
        {e.splits.map((s) => (
          <div key={s.user_id} className="flex items-center gap-3 px-4 py-3">
            <Avatar url={s.profile.avatar_url} name={s.profile.full_name || s.profile.username} size={34} />
            <span className="min-w-0 flex-1 truncate text-[15px]">{nameOf(s.profile)}</span>
            {s.user_id !== e.paid_by && statusChip(s.status)}
            {s.percent !== null && <span className="text-sm text-muted tabular-nums">{s.percent}%</span>}
            <span className="text-[15px] font-medium tabular-nums" dir="ltr">
              {formatMoney(s.share, e.currency, lang)}
            </span>
          </div>
        ))}
      </ListSection>

      {e.creator && <p className="px-1 text-center text-xs text-muted">{t('expenses.addedBy', { name: nameOf(e.creator) })}</p>}

      {canEditExpense(e, uid) && (
        <div className="grid grid-cols-2 gap-3">
          <Button variant="danger" onClick={() => setConfirmDelete(true)} disabled={!!e.delete_requested_at}>
            <Trash2 size={18} /> {t('expenses.delete')}
          </Button>
          <Link
            to={`/expenses/${e.id}/edit`}
            className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-accent px-5 text-[15px] font-medium text-white transition active:scale-[0.98]"
          >
            <Pencil size={18} /> {t('expenses.edit')}
          </Link>
        </div>
      )}

      <ConfirmDialog
        open={confirmDelete}
        danger
        title={t('expenses.deleteConfirm')}
        message={e.splits.some((s) => s.user_id !== uid && s.user_id !== e.paid_by && (s.status ?? 'accepted') === 'accepted') ? t('pending.deleteNeedsApproval') : undefined}
        confirmLabel={t('expenses.delete')}
        loading={del.isPending}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={onDelete}
      />
    </div>
  )
}
