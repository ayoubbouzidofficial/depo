import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDown } from 'lucide-react'
import { currencies, currencyName } from '../../lib/currencies'

/** Native dropdown (best on phones) styled like our inputs. */
export function CurrencySelect({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const id = useId()
  const { i18n } = useTranslation()
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-muted">
        {label}
      </label>
      <div className="relative">
        <select
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-12 w-full appearance-none rounded-xl border border-line bg-card ps-3.5 pe-10 text-[15px] outline-none focus:border-accent focus:ring-3 focus:ring-accent/15"
        >
          {currencies.map((c) => (
            <option key={c} value={c}>
              {c} · {currencyName(c, i18n.language)}
            </option>
          ))}
        </select>
        <ChevronDown size={18} className="pointer-events-none absolute end-3.5 top-1/2 -translate-y-1/2 text-muted" />
      </div>
    </div>
  )
}
