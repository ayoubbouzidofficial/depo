import { currencyDecimals } from './money'

export type SplitType = 'equal' | 'percent' | 'exact'

/**
 * Reads an amount typed by the user. Accepts "12.5", "12,5" (French/Spanish/Italian keyboards)
 * and spaces ("1 200"). Returns null when it isn't a valid positive number.
 */
export function parseAmount(text: string): number | null {
  const t = text.replace(/[\s  ]/g, '').replace(',', '.')
  if (!/^\d*\.?\d*$/.test(t) || t === '' || t === '.') return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

// We split in "minor units" (cents) as whole numbers so the parts always add up exactly.
const toMinor = (amount: number, d: number) => Math.round(amount * 10 ** d)
const fromMinor = (minor: number, d: number) => minor / 10 ** d

/** Equal split: 100.00 between 3 → 33.34, 33.33, 33.33 (leftover cents go to the first people). */
function equalMinor(total: number, ids: string[]) {
  const base = Math.floor(total / ids.length)
  const rest = total - base * ids.length
  return ids.map((id, i) => ({ id, minor: base + (i < rest ? 1 : 0) }))
}

/** Percent split: round down, then hand leftover cents to the biggest remainders. */
function percentMinor(total: number, parts: { id: string; percent: number }[]) {
  const raw = parts.map((p) => ({ id: p.id, exact: (total * p.percent) / 100 }))
  const rows = raw.map((r) => ({ id: r.id, minor: Math.floor(r.exact), frac: r.exact - Math.floor(r.exact) }))
  let rest = total - rows.reduce((s, r) => s + r.minor, 0)
  for (const r of [...rows].sort((a, b) => b.frac - a.frac)) {
    if (rest <= 0) break
    r.minor += 1
    rest -= 1
  }
  return rows
}

export interface SplitInput {
  amount: number | null
  currency: string
  type: SplitType
  /** Everyone who could share the expense, in display order. */
  people: string[]
  /** Equal split: who is included. */
  included: Set<string>
  /** Percent split: text typed per person. */
  percents: Record<string, string>
  /** Exact split: text typed per person. */
  exacts: Record<string, string>
}

export interface SplitShare {
  user_id: string
  share: number
  percent?: number
}

export interface SplitResult {
  shares: SplitShare[]
  /** Per person, for showing live amounts next to each name. */
  byPerson: Record<string, number>
  /** For % and exact: what is still missing (positive) or too much (negative). */
  remaining: number
  /** Translation key of the problem, if the split can't be saved yet. */
  error?: string
}

/** Computes everyone's share. Works on whole cents so totals are always exact. */
export function computeSplit(input: SplitInput): SplitResult {
  const d = currencyDecimals(input.currency)
  const amount = input.amount ?? 0
  const total = toMinor(amount, d)
  const empty: SplitResult = { shares: [], byPerson: {}, remaining: 0 }
  if (!input.amount || input.amount <= 0) return { ...empty, error: 'errors.amount' }

  if (input.type === 'equal') {
    const ids = input.people.filter((id) => input.included.has(id))
    if (ids.length === 0) return { ...empty, error: 'errors.noOne' }
    const rows = equalMinor(total, ids)
    const shares = rows.map((r) => ({ user_id: r.id, share: fromMinor(r.minor, d) }))
    return { shares, byPerson: Object.fromEntries(shares.map((s) => [s.user_id, s.share])), remaining: 0 }
  }

  if (input.type === 'percent') {
    const parts = input.people
      .map((id) => ({ id, percent: parseAmount(input.percents[id] ?? '') ?? 0 }))
      .filter((p) => p.percent > 0)
    const sum = parts.reduce((s, p) => s + p.percent, 0)
    const remaining = Math.round((100 - sum) * 100) / 100
    const rows = percentMinor(total, parts)
    const shares = rows.map((r, i) => ({ user_id: r.id, share: fromMinor(r.minor, d), percent: parts[i].percent }))
    const byPerson = Object.fromEntries(shares.map((s) => [s.user_id, s.share]))
    if (parts.length === 0) return { shares, byPerson, remaining, error: 'errors.noOne' }
    if (Math.abs(remaining) > 0.001) return { shares, byPerson, remaining, error: 'errors.percentSum' }
    return { shares, byPerson, remaining: 0 }
  }

  // exact
  const parts = input.people
    .map((id) => ({ id, minor: toMinor(parseAmount(input.exacts[id] ?? '') ?? 0, d) }))
    .filter((p) => p.minor > 0)
  const remainingMinor = total - parts.reduce((s, p) => s + p.minor, 0)
  const shares = parts.map((p) => ({ user_id: p.id, share: fromMinor(p.minor, d) }))
  const byPerson = Object.fromEntries(shares.map((s) => [s.user_id, s.share]))
  const remaining = fromMinor(remainingMinor, d)
  if (parts.length === 0) return { shares, byPerson, remaining, error: 'errors.noOne' }
  if (remainingMinor !== 0) return { shares, byPerson, remaining, error: 'errors.exactSum' }
  return { shares, byPerson, remaining: 0 }
}
