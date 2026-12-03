import { useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Check, ChevronDown, TriangleAlert } from 'lucide-react'
import { Avatar } from '../../components/ui/Avatar'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { PageHeader } from '../../components/ui/PageHeader'
import { FullScreenSpinner } from '../../components/ui/Spinner'
import { currencies } from '../../lib/currencies'
import { todayISO } from '../../lib/dates'
import { formatMoney } from '../../lib/money'
import { computeSplit, parseAmount, type SplitType } from '../../lib/split'
import { FormError } from '../auth/AuthLayout'
import { useUserId } from '../auth/useAuth'
import { useFriends, type PublicProfile } from '../friends/api'
import { useGroups } from '../groups/api'
import { useMyProfile } from '../profile/api'
import { categories, categoryIcon, type Category } from './categories'
import { useExpense, useSaveExpense, type Expense } from './api'

/** "g:<groupId>" or "f:<friendId>": who the expense is shared with. */
type Ctx = string

function ctxFromExpense(e: Expense, uid: string | undefined): Ctx {
  if (e.group_id) return `g:${e.group_id}`
  const other = [e.paid_by, ...e.splits.map((s) => s.user_id)].find((id) => id !== uid)
  return `f:${other}`
}

/** Add (/expenses/new?group=… or ?friend=…) or edit (/expenses/:id/edit) an expense. */
export function ExpenseFormPage() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const { t } = useTranslation()
  const navigate = useNavigate()
  const uid = useUserId()
  const { data: me } = useMyProfile()
  const groups = useGroups()
  const friends = useFriends()
  const existing = useExpense(id)
  const [chosen, setChosen] = useState<Ctx>()

  const fromUrl = params.get('group') ? `g:${params.get('group')}` : params.get('friend') ? `f:${params.get('friend')}` : ''
  const ctx = id ? (existing.data ? ctxFromExpense(existing.data, uid) : '') : (chosen ?? fromUrl)

  // Who can share the expense in this context
  const { people, groupId, defaultCurrency } = useMemo(() => {
    const none = { people: [] as PublicProfile[], groupId: null as string | null, defaultCurrency: me?.main_currency ?? 'DZD' }
    if (!ctx || !me) return none
    const [kind, ctxId] = [ctx[0], ctx.slice(2)]
    if (kind === 'g') {
      const g = groups.data?.find((x) => x.id === ctxId)
      return g ? { people: g.members, groupId: g.id, defaultCurrency: g.currency } : none
    }
    const friend =
      friends.data.find((f) => f.id === ctxId) ??
      existing.data?.splits.find((s) => s.user_id === ctxId)?.profile ??
      (existing.data?.payer.id === ctxId ? existing.data.payer : undefined)
    return friend ? { ...none, people: [me, friend] } : none
  }, [ctx, me, groups.data, friends.data, existing.data])

  const back = id ? `/expenses/${id}` : params.get('group') ? `/groups/${params.get('group')}` : '/activity'
  const loading = !me || groups.isLoading || friends.isLoading || (!!id && existing.isLoading)
  const noOptions = !loading && !groups.data?.length && !friends.data.length

  return (
    <div>
      <PageHeader title={id ? t('expenses.edit') : t('expenses.add')} back={back} />
      <FormError message={existing.error?.message} />
      {loading ? (
        <FullScreenSpinner />
      ) : noOptions ? (
        <Card className="text-center text-sm text-muted">
          <p>{t('expenses.noContext')}</p>
          <div className="mt-4 flex justify-center gap-4 font-medium text-accent">
            <Link to="/groups/new">{t('groups.newGroup')}</Link>
            <Link to="/friends">{t('friends.title')}</Link>
          </div>
        </Card>
      ) : (
        <div className="space-y-5">
          {!id && (
            <WithSelect
              value={ctx}
              onChange={setChosen}
              groups={groups.data ?? []}
              friends={friends.data}
            />
          )}
          {people.length > 0 && (
            <ExpenseForm
              key={ctx}
              people={people}
              groupId={groupId}
              defaultCurrency={defaultCurrency}
              existing={existing.data}
              onSaved={(savedId) => navigate(`/expenses/${savedId}`, { replace: true })}
            />
          )}
        </div>
      )}
    </div>
  )
}

function WithSelect({
  value,
  onChange,
  groups,
  friends,
}: {
  value: Ctx
  onChange: (v: Ctx) => void
  groups: { id: string; name: string }[]
  friends: PublicProfile[]
}) {
  const { t } = useTranslation()
  return (
    <div>
      <label htmlFor="with" className="mb-1.5 block text-sm font-medium text-muted">
        {t('expenses.with')}
      </label>
      <div className="relative">
        <select
          id="with"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-12 w-full appearance-none rounded-xl border border-line bg-card ps-3.5 pe-10 text-[15px] outline-none focus:border-accent"
        >
          <option value="" disabled>
            {t('expenses.chooseWith')}
          </option>
          {groups.length > 0 && (
            <optgroup label={t('groups.title')}>
              {groups.map((g) => (
                <option key={g.id} value={`g:${g.id}`}>
                  {g.name}
                </option>
              ))}
            </optgroup>
          )}
          {friends.length > 0 && (
            <optgroup label={t('friends.title')}>
              {friends.map((f) => (
                <option key={f.id} value={`f:${f.id}`}>
                  {f.full_name || f.username}
                </option>
              ))}
            </optgroup>
          )}
        </select>
        <ChevronDown size={18} className="pointer-events-none absolute end-3.5 top-1/2 -translate-y-1/2 text-muted" />
      </div>
    </div>
  )
}

interface FormProps {
  people: PublicProfile[]
  groupId: string | null
  defaultCurrency: string
  existing?: Expense
  onSaved: (id: string) => void
}

function ExpenseForm({ people, groupId, defaultCurrency, existing, onSaved }: FormProps) {
  const { t, i18n } = useTranslation()
  const lang = i18n.language
  const uid = useUserId()
  const save = useSaveExpense()
  const ids = people.map((p) => p.id)

  const [amountText, setAmountText] = useState(existing ? String(existing.amount) : '')
  const [currency, setCurrency] = useState(existing?.currency ?? defaultCurrency)
  const [category, setCategory] = useState<Category>(existing?.category ?? 'food')
  const [note, setNote] = useState(existing?.note ?? '')
  const [date, setDate] = useState(existing?.spent_at ?? todayISO())
  const [paidBy, setPaidBy] = useState(existing?.paid_by ?? uid ?? ids[0])
  const [type, setType] = useState<SplitType>(existing?.split_type ?? 'equal')
  const [included, setIncluded] = useState<Set<string>>(
    new Set(existing?.split_type === 'equal' ? existing.splits.map((s) => s.user_id) : ids),
  )
  const [percents, setPercents] = useState<Record<string, string>>(
    existing?.split_type === 'percent' ? Object.fromEntries(existing.splits.map((s) => [s.user_id, String(s.percent ?? '')])) : {},
  )
  const [exacts, setExacts] = useState<Record<string, string>>(
    existing?.split_type === 'exact' ? Object.fromEntries(existing.splits.map((s) => [s.user_id, String(s.share)])) : {},
  )
  const [submitted, setSubmitted] = useState(false)

  // The payer is always listed first in the split, so it's obvious whether they're included
  const ordered = useMemo(
    () => [...people].sort((a, b) => (a.id === paidBy ? -1 : b.id === paidBy ? 1 : 0)),
    [people, paidBy],
  )

  const amount = parseAmount(amountText)
  const split = computeSplit({ amount, currency, type, people: ordered.map((p) => p.id), included, percents, exacts })
  const name = (p: PublicProfile) => (p.id === uid ? t('expenses.you') : p.full_name || p.username)

  // Who is actually in the split right now (for the count and the "only 1 person" warning)
  const selectedIds = type === 'equal' ? ordered.filter((p) => included.has(p.id)).map((p) => p.id) : split.shares.map((s) => s.user_id)
  const onlyPerson = selectedIds.length === 1 ? ordered.find((p) => p.id === selectedIds[0]) : undefined
  const allTicked = ordered.every((p) => included.has(p.id))

  function changePayer(id: string) {
    setPaidBy(id)
    setIncluded((s) => new Set(s).add(id)) // the new payer usually shares the cost too
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setSubmitted(true)
    if (split.error || amount === null) return
    const savedId = await save.mutateAsync({
      id: existing?.id,
      groupId,
      paidBy,
      amount,
      currency,
      category,
      note,
      spentAt: date,
      splitType: type,
      splits: split.shares,
    })
    onSaved(savedId)
  }

  const fieldCls = 'h-12 w-full rounded-xl border border-line bg-card px-3.5 text-[15px] outline-none focus:border-accent'

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      <FormError message={save.error?.message} />

      {/* Amount + currency */}
      <Card className="space-y-4">
        <div>
          <label htmlFor="amount" className="mb-1.5 block text-sm font-medium text-muted">
            {t('expenses.amount')}
          </label>
          <div className="flex items-center gap-2" dir="ltr">
            <input
              id="amount"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0.00"
              value={amountText}
              onChange={(e) => setAmountText(e.target.value)}
              className={`h-14 min-w-0 flex-1 rounded-xl border bg-card px-3.5 text-3xl font-semibold tabular-nums outline-none focus:border-accent ${
                submitted && split.error === 'errors.amount' ? 'border-red-500' : 'border-line'
              }`}
            />
            <div className="relative">
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                aria-label={t('expenses.currency')}
                className="h-14 appearance-none rounded-xl border border-line bg-card ps-3 pe-8 text-[15px] font-medium outline-none focus:border-accent"
              >
                {currencies.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <ChevronDown size={16} className="pointer-events-none absolute end-2.5 top-1/2 -translate-y-1/2 text-muted" />
            </div>
          </div>
          {submitted && split.error === 'errors.amount' && (
            <p className="mt-1.5 text-sm text-red-600 dark:text-red-400">{t('errors.amount')}</p>
          )}
        </div>

        <Input label={t('expenses.note')} placeholder={t('expenses.notePlaceholder')} maxLength={200} dir="auto" value={note} onChange={(e) => setNote(e.target.value)} />
      </Card>

      {/* Category */}
      <section>
        <h2 className="px-1 pb-2 text-[13px] font-medium text-muted">{t('expenses.category')}</h2>
        <div className="grid grid-cols-5 gap-2">
          {categories.map((c) => {
            const Icon = categoryIcon[c]
            const on = c === category
            return (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                aria-pressed={on}
                className={`flex flex-col items-center gap-1.5 rounded-xl border px-1 py-2.5 text-[11px] leading-tight transition ${
                  on ? 'border-accent bg-accent-soft text-accent' : 'border-line bg-card text-muted hover:text-ink'
                }`}
              >
                <Icon size={20} />
                <span className="line-clamp-2 text-center">{t(`categories.${c}`)}</span>
              </button>
            )
          })}
        </div>
      </section>

      {/* Date + paid by */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="date" className="mb-1.5 block text-sm font-medium text-muted">
            {t('expenses.date')}
          </label>
          <input id="date" type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} className={fieldCls} />
        </div>
        <div>
          <label htmlFor="paidBy" className="mb-1.5 block text-sm font-medium text-muted">
            {t('expenses.paidBy')}
          </label>
          <div className="relative">
            <select id="paidBy" value={paidBy} onChange={(e) => changePayer(e.target.value)} className={`${fieldCls} appearance-none pe-9`}>
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {name(p)}
                </option>
              ))}
            </select>
            <ChevronDown size={16} className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-muted" />
          </div>
        </div>
      </div>

      {/* Split */}
      <section>
        <h2 className="px-1 pb-2 text-[13px] font-medium text-muted">{t('expenses.split')}</h2>
        <div className="mb-3 grid grid-cols-3 gap-1 rounded-xl border border-line bg-card p-1">
          {(['equal', 'percent', 'exact'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setType(s)}
              aria-pressed={type === s}
              className={`rounded-lg py-2 text-sm font-medium transition ${type === s ? 'bg-accent text-white' : 'text-muted hover:text-ink'}`}
            >
              {t(`expenses.${s}`)}
            </button>
          ))}
        </div>

        <div className="mb-2 flex items-center justify-between px-1 text-[13px]">
          <span className="text-muted">{t('expenses.splitCount', { count: selectedIds.length })}</span>
          {type === 'equal' && !allTicked && (
            <button type="button" onClick={() => setIncluded(new Set(ids))} className="font-medium text-accent">
              {t('expenses.selectAll')}
            </button>
          )}
        </div>

        {onlyPerson && amount !== null && amount > 0 && (
          <p role="status" className="mb-3 flex gap-2 rounded-xl bg-amber-500/10 px-3.5 py-3 text-sm text-amber-700 dark:text-amber-300">
            <TriangleAlert size={18} className="mt-px shrink-0" />
            <span>
              {onlyPerson.id === paidBy
                ? t('expenses.onlyPayer')
                : t('expenses.onlyOne', { name: name(onlyPerson), amount: formatMoney(amount, currency, lang) })}
            </span>
          </p>
        )}

        <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
          {ordered.map((p) => {
            const share = split.byPerson[p.id]
            const shareText = share !== undefined ? formatMoney(share, currency, lang) : formatMoney(0, currency, lang)
            return (
              <div key={p.id} className="flex min-h-15 items-center gap-3 px-4 py-2.5">
                {type === 'equal' ? (
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={included.has(p.id)}
                    aria-label={name(p)}
                    onClick={() =>
                      setIncluded((s) => {
                        const next = new Set(s)
                        if (next.has(p.id)) next.delete(p.id)
                        else next.add(p.id)
                        return next
                      })
                    }
                    className={`flex size-6 shrink-0 items-center justify-center rounded-full border-2 ${
                      included.has(p.id) ? 'border-accent bg-accent text-white' : 'border-line'
                    }`}
                  >
                    {included.has(p.id) && <Check size={14} strokeWidth={3} />}
                  </button>
                ) : null}
                <Avatar url={p.avatar_url} name={p.full_name || p.username} size={34} />
                <span className="flex min-w-0 flex-1 items-center gap-2">
                  <span className="truncate text-[15px]">{name(p)}</span>
                  {p.id === paidBy && (
                    <span className="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent">
                      {t('expenses.payerTag')}
                    </span>
                  )}
                </span>

                {type === 'equal' && (
                  <span className={`text-sm tabular-nums ${included.has(p.id) ? '' : 'text-muted'}`} dir="ltr">
                    {shareText}
                  </span>
                )}
                {type === 'percent' && (
                  <div className="flex flex-col items-end gap-0.5" dir="ltr">
                    <div className="flex items-center rounded-lg border border-line bg-bg pe-2 focus-within:border-accent">
                      <input
                        inputMode="decimal"
                        aria-label={`${name(p)} %`}
                        placeholder="0"
                        value={percents[p.id] ?? ''}
                        onChange={(e) => setPercents({ ...percents, [p.id]: e.target.value })}
                        className="h-9 w-14 bg-transparent px-2 text-end text-sm tabular-nums outline-none"
                      />
                      <span className="text-sm text-muted">%</span>
                    </div>
                    <span className="text-[11px] text-muted tabular-nums">{shareText}</span>
                  </div>
                )}
                {type === 'exact' && (
                  <input
                    inputMode="decimal"
                    dir="ltr"
                    aria-label={name(p)}
                    placeholder="0.00"
                    value={exacts[p.id] ?? ''}
                    onChange={(e) => setExacts({ ...exacts, [p.id]: e.target.value })}
                    className="h-9 w-28 rounded-lg border border-line bg-bg px-2 text-end text-sm tabular-nums outline-none focus:border-accent"
                  />
                )}
              </div>
            )
          })}
        </div>

        {/* Live check for % and exact splits */}
        {type !== 'equal' && amount !== null && amount > 0 && (
          <p
            className={`mt-2 px-1 text-sm tabular-nums ${split.remaining === 0 ? 'text-accent' : 'text-amber-600 dark:text-amber-400'}`}
            dir="auto"
          >
            {split.remaining === 0
              ? t('expenses.balanced')
              : split.remaining > 0
                ? t('expenses.remaining', { value: type === 'percent' ? `${split.remaining}%` : formatMoney(split.remaining, currency, lang) })
                : t('expenses.over', {
                    value: type === 'percent' ? `${-split.remaining}%` : formatMoney(-split.remaining, currency, lang),
                  })}
          </p>
        )}
        {submitted && split.error && split.error !== 'errors.amount' && (
          <p className="mt-2 px-1 text-sm text-red-600 dark:text-red-400">{t(split.error)}</p>
        )}
      </section>

      <Button type="submit" loading={save.isPending} className="w-full">
        {t('expenses.save')}
      </Button>
    </form>
  )
}
