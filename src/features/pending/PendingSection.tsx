import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Clock, Hourglass } from 'lucide-react'
import { Avatar } from '../../components/ui/Avatar'
import { formatMoney } from '../../lib/money'
import { FormError } from '../auth/AuthLayout'
import { useProfiles } from '../debts/api'
import { usePending, useRespondDelete, useRespondSettlement, useRespondShare, type PendingItem } from './api'

/**
 * "Pending": things waiting for an answer. Incoming items (mine to answer) get Accept / Decline buttons;
 * outgoing ones (waiting on someone else) are shown greyed out. Hidden when there is nothing.
 */
export function PendingSection({ limit, otherId }: { limit?: number; otherId?: string }) {
  const { t } = useTranslation()
  const { data } = usePending()
  const items = (data ?? []).filter((i) => !otherId || i.other_id === otherId)
  const profiles = useProfiles(items.map((i) => i.other_id).filter((x): x is string => !!x))
  const share = useRespondShare()
  const del = useRespondDelete()
  const settle = useRespondSettlement()
  const error = share.error ?? del.error ?? settle.error

  if (items.length === 0) return null
  const sorted = [...items].sort((a, b) => Number(b.incoming) - Number(a.incoming))
  const shown = limit ? sorted.slice(0, limit) : sorted
  const incoming = items.filter((i) => i.incoming).length

  return (
    <section aria-labelledby="pending-title">
      <h2 id="pending-title" className="flex items-center gap-2 px-1 pb-2 text-[13px] font-semibold text-muted">
        <Hourglass size={14} /> {t('pending.title')}
        {incoming > 0 && <span className="rounded-full bg-accent px-1.5 text-[11px] text-on-accent">{incoming}</span>}
      </h2>
      <FormError message={error?.message} />
      <div className="glass divide-y divide-line overflow-hidden rounded-[var(--radius-card)]">
        {shown.map((it) => (
          <Row
            key={`${it.kind}-${it.ref_id}-${it.other_id}-${it.incoming}`}
            item={it}
            name={nameOf(profiles.data?.get(it.other_id ?? ''))}
            avatar={profiles.data?.get(it.other_id ?? '')?.avatar_url ?? null}
            busy={share.isPending || del.isPending || settle.isPending}
            onAnswer={(yes) => {
              if (it.kind === 'expense_share') share.mutate({ expenseId: it.ref_id, accept: yes })
              else if (it.kind === 'expense_delete') del.mutate({ expenseId: it.ref_id, approve: yes })
              else settle.mutate({ id: it.ref_id, confirm: yes })
            }}
          />
        ))}
      </div>
      {limit && items.length > limit && (
        <Link to="/activity" className="mt-2 block text-center text-sm font-semibold text-accent-fg">
          {t('pending.seeAll', { count: items.length })}
        </Link>
      )}
    </section>
  )
}

const nameOf = (p?: { full_name: string; username: string }) => (p ? p.full_name.trim().split(/\s+/)[0] || p.username : '…')

function Row({ item: it, name, avatar, busy, onAnswer }: { item: PendingItem; name: string; avatar: string | null; busy: boolean; onAnswer: (yes: boolean) => void }) {
  const { t, i18n } = useTranslation()
  const amount = formatMoney(it.amount, it.currency, i18n.language)
  const note = it.note || t('pending.anExpense')
  const href = it.kind === 'settlement' ? `/payments/${it.ref_id}` : `/expenses/${it.ref_id}`

  let text: string
  let yes = t('pending.accept')
  let no = t('pending.decline')
  if (it.kind === 'expense_share') text = it.incoming ? t('pending.shareIn', { name, note, amount }) : t('pending.shareOut', { name, note, amount })
  else if (it.kind === 'expense_delete') {
    text = it.incoming ? t('pending.deleteIn', { name, note }) : t('pending.deleteOut', { note })
    yes = t('pending.approve')
    no = t('pending.refuse')
  } else {
    text = it.incoming ? t('pending.paidIn', { name, amount }) : t('pending.paidOut', { name, amount })
    yes = t('pending.confirm')
    no = t('pending.notReceived')
  }

  return (
    <div className={`px-4 py-3 ${it.incoming ? '' : 'opacity-70'}`}>
      <Link to={href} className="flex items-center gap-3">
        {it.other_id ? <Avatar url={avatar} name={name} size={36} /> : <span className="flex size-9 items-center justify-center rounded-full bg-raised text-muted"><Clock size={17} /></span>}
        <p dir="auto" className="min-w-0 flex-1 text-[14.5px] leading-snug">
          {text}
        </p>
        {!it.incoming && <span className="shrink-0 rounded-full bg-muted/15 px-2 py-0.5 text-[11px] font-semibold text-muted">{t('pending.badge')}</span>}
      </Link>
      {it.incoming && (
        <div className="mt-2.5 grid grid-cols-2 gap-2 ps-12">
          <button type="button" disabled={busy} onClick={() => onAnswer(false)} className="press h-9 rounded-full border border-line text-[13.5px] font-semibold text-muted disabled:opacity-50">
            {no}
          </button>
          <button type="button" disabled={busy} onClick={() => onAnswer(true)} className="press h-9 rounded-full bg-accent text-[13.5px] font-semibold text-on-accent disabled:opacity-50">
            {yes}
          </button>
        </div>
      )}
    </div>
  )
}
