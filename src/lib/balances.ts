/** One "debtor owes creditor" line, from an expense share, a loan or a settlement. */
export interface LedgerEntry {
  kind: 'expense' | 'loan' | 'settlement'
  ref_id: string
  debtor: string
  creditor: string
  amount: number
  currency: string
  group_id: string | null
  happened_at: string
  note: string | null
  created_by: string | null
}

/** Amounts per currency, e.g. { DZD: 1500, EUR: -12.5 }. */
export type ByCurrency = Record<string, number>

const cents = (n: number) => Math.round(n * 100)

/**
 * My balance with each other person, per currency.
 * Positive = they owe me, negative = I owe them. Zero balances are dropped.
 */
export function balancesByPerson(entries: LedgerEntry[], me: string): Map<string, ByCurrency> {
  const raw = new Map<string, Record<string, number>>() // in cents
  const add = (person: string, cur: string, c: number) => {
    const row = raw.get(person) ?? {}
    row[cur] = (row[cur] ?? 0) + c
    raw.set(person, row)
  }
  for (const e of entries) {
    if (e.creditor === me && e.debtor !== me) add(e.debtor, e.currency, cents(e.amount))
    else if (e.debtor === me && e.creditor !== me) add(e.creditor, e.currency, -cents(e.amount))
  }
  const out = new Map<string, ByCurrency>()
  for (const [person, row] of raw) {
    const kept: ByCurrency = {}
    for (const [cur, c] of Object.entries(row)) if (c !== 0) kept[cur] = c / 100
    if (Object.keys(kept).length) out.set(person, kept)
  }
  return out
}

/** Adds up amounts in different currencies after converting them. `missing` = a rate was unavailable. */
export function sumConverted(by: ByCurrency, conv: (amount: number, currency: string) => number | null) {
  let total = 0
  let missing = false
  for (const [cur, amount] of Object.entries(by)) {
    const v = conv(amount, cur)
    if (v === null) missing = true
    else total += v
  }
  return { total: Math.round(total * 100) / 100, missing }
}

/**
 * Each person's net position in one currency (positive = should receive money).
 * Every entry is converted first; entries without a rate are skipped and reported.
 */
export function memberNets(entries: LedgerEntry[], conv: (amount: number, currency: string) => number | null) {
  const nets = new Map<string, number>()
  let missing = false
  for (const e of entries) {
    const v = conv(e.amount, e.currency)
    if (v === null) {
      missing = true
      continue
    }
    nets.set(e.creditor, (nets.get(e.creditor) ?? 0) + v)
    nets.set(e.debtor, (nets.get(e.debtor) ?? 0) - v)
  }
  return { nets, missing }
}

export interface Transfer {
  from: string
  to: string
  amount: number
}

/**
 * "Who pays whom" with as few payments as possible: repeatedly match the person who owes
 * the most with the person who is owed the most. Works in cents so it always balances.
 */
export function simplifyDebts(nets: Map<string, number>): Transfer[] {
  const creditors: { id: string; c: number }[] = []
  const debtors: { id: string; c: number }[] = []
  for (const [id, v] of nets) {
    const c = cents(v)
    if (c > 0) creditors.push({ id, c })
    else if (c < 0) debtors.push({ id, c: -c })
  }
  creditors.sort((a, b) => b.c - a.c)
  debtors.sort((a, b) => b.c - a.c)

  const out: Transfer[] = []
  let i = 0
  let j = 0
  while (i < debtors.length && j < creditors.length) {
    const pay = Math.min(debtors[i].c, creditors[j].c)
    if (pay > 0) out.push({ from: debtors[i].id, to: creditors[j].id, amount: pay / 100 })
    debtors[i].c -= pay
    creditors[j].c -= pay
    if (debtors[i].c === 0) i++
    if (creditors[j].c === 0) j++
  }
  return out
}
