import { useTranslation } from 'react-i18next'
import { ChevronDown } from 'lucide-react'
import { currencies } from '../../lib/currencies'

/** Big amount box + currency picker, shared by the loan and settle-up forms. */
export function MoneyFields({
  amount,
  onAmount,
  currency,
  onCurrency,
  error,
}: {
  amount: string
  onAmount: (v: string) => void
  currency: string
  onCurrency: (v: string) => void
  error?: string
}) {
  const { t } = useTranslation()
  return (
    <div>
      <label htmlFor="money-amount" className="mb-1.5 block text-sm font-medium text-muted">
        {t('expenses.amount')}
      </label>
      <div className="flex items-center gap-2" dir="ltr">
        <input
          id="money-amount"
          inputMode="decimal"
          autoComplete="off"
          placeholder="0.00"
          value={amount}
          onChange={(e) => onAmount(e.target.value)}
          className={`h-14 min-w-0 flex-1 rounded-xl border bg-card px-3.5 text-3xl font-semibold tabular-nums outline-none focus:border-accent ${
            error ? 'border-red-500' : 'border-line'
          }`}
        />
        <div className="relative">
          <select
            value={currency}
            onChange={(e) => onCurrency(e.target.value)}
            aria-label={t('expenses.currency')}
            className="h-14 appearance-none rounded-xl border border-line bg-card ps-3 pe-8 text-[15px] font-medium outline-none focus:border-accent"
          >
            {[...new Set([currency, ...currencies])].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <ChevronDown size={16} className="pointer-events-none absolute end-2.5 top-1/2 -translate-y-1/2 text-muted" />
        </div>
      </div>
      {error && <p className="mt-1.5 text-sm text-red-600 dark:text-red-400">{t(error)}</p>}
    </div>
  )
}

/** Two-option segmented control (e.g. "I lent" / "I borrowed"). */
export function Toggle<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <div className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-card p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          aria-pressed={value === o.value}
          className={`truncate rounded-lg px-2 py-2.5 text-sm font-medium transition ${value === o.value ? 'bg-accent text-white' : 'text-muted hover:text-ink'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
