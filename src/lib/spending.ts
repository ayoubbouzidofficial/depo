/** One thing I spent money on: my share of a shared expense, or a personal expense. */
export interface SpendingItem {
  id: string
  kind: 'shared' | 'personal'
  /** My part, in the item's own currency. */
  amount: number
  currency: string
  category: string
  note: string | null
  day: string // YYYY-MM-DD
  groupName: string | null
}

/** "2026-12-03" → "2026-12" */
export const monthOf = (day: string) => day.slice(0, 7)

/** The month before/after "2026-12" → "2026-11" / "2027-01". */
export function shiftMonth(month: string, by: number) {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(y, m - 1 + by, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/** The `count` months ending with `last`, oldest first. */
export const monthsEnding = (last: string, count: number) =>
  Array.from({ length: count }, (_, i) => shiftMonth(last, i - count + 1))

type Conv = (amount: number, currency: string) => number | null
const r2 = (n: number) => Math.round(n * 100) / 100

/** Total per month (converted). `missing` = some items had no exchange rate. */
export function totalsByMonth(items: SpendingItem[], months: string[], conv: Conv) {
  const totals = new Map(months.map((m) => [m, 0]))
  let missing = false
  for (const it of items) {
    const m = monthOf(it.day)
    if (!totals.has(m)) continue
    const v = conv(it.amount, it.currency)
    if (v === null) missing = true
    else totals.set(m, totals.get(m)! + v)
  }
  return { totals: months.map((m) => ({ month: m, total: r2(totals.get(m)!) })), missing }
}

/** Spending per category in one month, biggest first, with share of the month's total (0–1). */
export function categoriesForMonth(items: SpendingItem[], month: string, conv: Conv) {
  const sums = new Map<string, number>()
  let missing = false
  for (const it of items) {
    if (monthOf(it.day) !== month) continue
    const v = conv(it.amount, it.currency)
    if (v === null) {
      missing = true
      continue
    }
    sums.set(it.category, (sums.get(it.category) ?? 0) + v)
  }
  const total = [...sums.values()].reduce((s, v) => s + v, 0)
  const rows = [...sums.entries()]
    .map(([category, sum]) => ({ category, total: r2(sum), share: total > 0 ? sum / total : 0 }))
    .filter((r) => r.total > 0)
    .sort((a, b) => b.total - a.total)
  return { rows, total: r2(total), missing }
}
