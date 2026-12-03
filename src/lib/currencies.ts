/** Currencies offered as "main currency". All are supported by open.er-api.com. */
export const currencies = [
  'DZD', 'EUR', 'USD', 'GBP', 'MAD', 'TND', 'EGP', 'SAR', 'AED', 'QAR', 'TRY', 'CAD', 'CHF', 'JPY', 'CNY',
] as const

export function currencyName(code: string, lang: string) {
  try {
    return new Intl.DisplayNames([lang], { type: 'currency' }).of(code) ?? code
  } catch {
    return code
  }
}
