import { intlLocale } from './dates'

/** Number of decimals a currency uses (DZD/EUR: 2, JPY: 0). */
export function currencyDecimals(currency: string) {
  try {
    return new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2
  } catch {
    return 2
  }
}

/** Rounds to the currency's smallest unit, e.g. 10.005 EUR → 10.01. */
export function roundMoney(amount: number, currency: string) {
  const f = 10 ** currencyDecimals(currency)
  return Math.round((amount + Number.EPSILON) * f) / f
}

/** "1,234.50 DZD" style: amount then ISO code (clear for multi-currency, same in every language). */
export function formatMoney(amount: number, currency: string, lang: string) {
  const d = currencyDecimals(currency)
  const n = new Intl.NumberFormat(intlLocale(lang), { minimumFractionDigits: d, maximumFractionDigits: d }).format(amount)
  return `${n} ${currency}`
}

export type Rates = Record<string, number>

/**
 * Converts using USD-based rates (rates[X] = how many X for 1 USD).
 * Returns null if a currency is unknown (so the UI can show "rate unavailable" instead of a wrong total).
 */
export function convert(amount: number, from: string, to: string, rates: Rates | undefined): number | null {
  if (from === to) return amount
  const a = rates?.[from]
  const b = rates?.[to]
  if (!a || !b) return null
  return (amount / a) * b
}
