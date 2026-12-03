import { useTranslation } from 'react-i18next'
import { formatMoney } from '../../lib/money'
import type { ByCurrency } from '../../lib/balances'

/**
 * "owes you 1,500.00 DZD" / "you owe 12.00 EUR" / "settled up".
 * With several currencies, one line per currency.
 */
export function BalanceText({ byCurrency, className = '' }: { byCurrency: ByCurrency | undefined; className?: string }) {
  const { t, i18n } = useTranslation()
  const entries = Object.entries(byCurrency ?? {})
  if (entries.length === 0) return <span className={`text-muted ${className}`}>{t('debts.settled')}</span>
  return (
    <span className={`flex flex-col ${className}`}>
      {entries.map(([cur, v]) => (
        <span key={cur} className={v > 0 ? 'text-accent' : 'text-red-600 dark:text-red-400'}>
          {v > 0
            ? t('debts.owesYou', { amount: formatMoney(v, cur, i18n.language) })
            : t('debts.youOwe', { amount: formatMoney(-v, cur, i18n.language) })}
        </span>
      ))}
    </span>
  )
}
