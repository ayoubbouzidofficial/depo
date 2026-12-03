import { describe, expect, it } from 'vitest'
import { balancesByPerson, memberNets, simplifyDebts, sumConverted, type LedgerEntry } from './balances'

let n = 0
const entry = (debtor: string, creditor: string, amount: number, currency = 'DZD', kind: LedgerEntry['kind'] = 'expense'): LedgerEntry => ({
  kind,
  ref_id: String(n++),
  debtor,
  creditor,
  amount,
  currency,
  group_id: null,
  happened_at: '2026-12-03T00:00:00Z',
  note: null,
  created_by: null,
})

describe('balancesByPerson', () => {
  it('positive = they owe me, negative = I owe them, per currency', () => {
    const b = balancesByPerson([entry('bob', 'me', 1500), entry('me', 'bob', 500), entry('me', 'carol', 10, 'EUR')], 'me')
    expect(b.get('bob')).toEqual({ DZD: 1000 })
    expect(b.get('carol')).toEqual({ EUR: -10 })
  })

  it('a settlement cancels the debt (Bob paid me 1000 → stored as "me owes Bob 1000")', () => {
    const b = balancesByPerson([entry('bob', 'me', 1000), entry('me', 'bob', 1000, 'DZD', 'settlement')], 'me')
    expect(b.has('bob')).toBe(false)
  })

  it('handles cents without floating-point drift', () => {
    const b = balancesByPerson([entry('bob', 'me', 0.1), entry('bob', 'me', 0.2)], 'me')
    expect(b.get('bob')).toEqual({ DZD: 0.3 })
  })
})

describe('sumConverted', () => {
  it('converts and flags missing rates', () => {
    const conv = (a: number, c: string) => (c === 'EUR' ? a * 150 : c === 'DZD' ? a : null)
    expect(sumConverted({ DZD: 100, EUR: 2 }, conv)).toEqual({ total: 400, missing: false })
    expect(sumConverted({ DZD: 100, XXX: 5 }, conv)).toEqual({ total: 100, missing: true })
  })
})

describe('simplifyDebts', () => {
  const same = (a: number) => a

  it('chain A→B→C becomes a single payment A→C', () => {
    const { nets } = memberNets([entry('a', 'b', 100), entry('b', 'c', 100)], same)
    expect(simplifyDebts(nets)).toEqual([{ from: 'a', to: 'c', amount: 100 }])
  })

  it('3 friends: Alice paid 3000 dinner split 3 ways → Bob and Carol each pay Alice 1000', () => {
    const { nets } = memberNets([entry('bob', 'alice', 1000), entry('carol', 'alice', 1000)], same)
    const t = simplifyDebts(nets)
    expect(t).toHaveLength(2)
    expect(t.every((x) => x.to === 'alice' && x.amount === 1000)).toBe(true)
  })

  it('payments always add up to what is owed', () => {
    const { nets } = memberNets(
      [entry('a', 'b', 33.33), entry('c', 'b', 33.34), entry('b', 'd', 10), entry('a', 'd', 5.55)],
      same,
    )
    const t = simplifyDebts(nets)
    const paidIn = new Map<string, number>()
    for (const x of t) {
      paidIn.set(x.to, Math.round(((paidIn.get(x.to) ?? 0) + x.amount) * 100) / 100)
      paidIn.set(x.from, Math.round(((paidIn.get(x.from) ?? 0) - x.amount) * 100) / 100)
    }
    for (const [id, v] of nets) expect(paidIn.get(id) ?? 0).toBeCloseTo(v, 2)
  })

  it('nothing to do when everyone is even', () => {
    const { nets } = memberNets([entry('a', 'b', 50), entry('b', 'a', 50)], same)
    expect(simplifyDebts(nets)).toEqual([])
  })

  it('converts currencies first (EUR → DZD at 150)', () => {
    const conv = (a: number, c: string) => (c === 'EUR' ? a * 150 : a)
    const { nets } = memberNets([entry('a', 'b', 10, 'EUR'), entry('b', 'a', 500)], conv)
    expect(simplifyDebts(nets)).toEqual([{ from: 'a', to: 'b', amount: 1000 }])
  })
})
