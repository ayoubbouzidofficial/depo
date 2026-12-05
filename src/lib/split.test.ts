import { describe, expect, it } from 'vitest'
import { computeSplit, parseAmount, type SplitInput } from './split'
import { myNet, type Expense } from '../features/expenses/api'

const A = 'alice'
const B = 'bob'
const C = 'carol'

function input(over: Partial<SplitInput>): SplitInput {
  return {
    amount: 100,
    currency: 'EUR',
    type: 'equal',
    people: [A, B],
    included: new Set([A, B]),
    percents: {},
    exacts: {},
    ...over,
  }
}

const total = (r: { shares: { share: number }[] }) => Math.round(r.shares.reduce((s, x) => s + x.share, 0) * 100) / 100

describe('equal split', () => {
  it('0.50 EUR between 2 people → 0.25 each', () => {
    const r = computeSplit(input({ amount: 0.5 }))
    expect(r.error).toBeUndefined()
    expect(r.byPerson).toEqual({ [A]: 0.25, [B]: 0.25 })
    expect(total(r)).toBe(0.5)
  })

  it('100 between 3 → 33.34 + 33.33 + 33.33 (adds up exactly)', () => {
    const r = computeSplit(input({ amount: 100, people: [A, B, C], included: new Set([A, B, C]) }))
    expect(r.shares.map((s) => s.share)).toEqual([33.34, 33.33, 33.33])
    expect(total(r)).toBe(100)
  })

  it('only counts people who are ticked', () => {
    const r = computeSplit(input({ amount: 0.5, included: new Set([B]) }))
    expect(r.byPerson).toEqual({ [B]: 0.5 })
  })

  it('needs at least one person', () => {
    expect(computeSplit(input({ included: new Set() })).error).toBe('errors.noOne')
  })

  it('currencies without decimals (JPY) split in whole units', () => {
    const r = computeSplit(input({ amount: 100, currency: 'JPY', people: [A, B, C], included: new Set([A, B, C]) }))
    expect(r.shares.map((s) => s.share)).toEqual([34, 33, 33])
  })
})

describe('percent split', () => {
  it('70% / 30% of 1000', () => {
    const r = computeSplit(input({ amount: 1000, type: 'percent', percents: { [A]: '70', [B]: '30' } }))
    expect(r.error).toBeUndefined()
    expect(r.byPerson).toEqual({ [A]: 700, [B]: 300 })
    expect(r.shares.map((s) => s.percent)).toEqual([70, 30])
  })

  it('33.33% x3 of 100 still adds up to 100 (leftover cent goes to the biggest remainder)', () => {
    const r = computeSplit(
      input({ amount: 100, type: 'percent', people: [A, B, C], percents: { [A]: '33.34', [B]: '33.33', [C]: '33.33' } }),
    )
    expect(r.error).toBeUndefined()
    expect(total(r)).toBe(100)
  })

  it('reports what is missing when % does not reach 100', () => {
    const r = computeSplit(input({ amount: 1000, type: 'percent', percents: { [A]: '70', [B]: '20' } }))
    expect(r.error).toBe('errors.percentSum')
    expect(r.remaining).toBe(10)
  })
})

describe('exact split', () => {
  it('200 + 300 = 500 is valid', () => {
    const r = computeSplit(input({ amount: 500, type: 'exact', exacts: { [A]: '200', [B]: '300' } }))
    expect(r.error).toBeUndefined()
    expect(r.byPerson).toEqual({ [A]: 200, [B]: 300 })
  })

  it('accepts a comma as decimal separator', () => {
    const r = computeSplit(input({ amount: 0.5, type: 'exact', exacts: { [A]: '0,25', [B]: '0,25' } }))
    expect(r.error).toBeUndefined()
    expect(r.byPerson).toEqual({ [A]: 0.25, [B]: 0.25 })
  })

  it('reports the amount still to assign', () => {
    const r = computeSplit(input({ amount: 500, type: 'exact', exacts: { [A]: '200', [B]: '200' } }))
    expect(r.error).toBe('errors.exactSum')
    expect(r.remaining).toBe(100)
  })
})

describe('parseAmount', () => {
  it('reads dots, commas and spaces', () => {
    expect(parseAmount('12.5')).toBe(12.5)
    expect(parseAmount('12,5')).toBe(12.5)
    expect(parseAmount('1 200')).toBe(1200)
    expect(parseAmount('abc')).toBeNull()
    expect(parseAmount('')).toBeNull()
  })
})

describe('myNet (what an expense means for me)', () => {
  const profile = (id: string) => ({ id, username: id, full_name: id, avatar_url: null })
  // 0.50 EUR paid by Alice, split equally with Bob: rows as saved in expense_splits
  const expense = {
    paid_by: A,
    amount: 0.5,
    splits: [
      { user_id: A, share: 0.25, percent: null, profile: profile(A) },
      { user_id: B, share: 0.25, percent: null, profile: profile(B) },
    ],
  } as unknown as Expense

  it('the other person owes 0.25, not 0.50', () => {
    expect(myNet(expense, B)).toMatchObject({ myShare: 0.25, net: -0.25, involved: true, pending: false })
  })

  it('the payer lent 0.25', () => {
    expect(myNet(expense, A)).toMatchObject({ myShare: 0.25, net: 0.25, involved: true })
  })

  const pendingExpense = {
    ...expense,
    splits: [
      { user_id: A, share: 0.25, percent: null, status: 'accepted', profile: profile(A) },
      { user_id: B, share: 0.25, percent: null, status: 'pending', profile: profile(B) },
    ],
  } as unknown as Expense

  it('a pending share does not count yet, for either side', () => {
    expect(myNet(pendingExpense, A)).toMatchObject({ net: 0, pending: true })
    expect(myNet(pendingExpense, B)).toMatchObject({ net: 0, pending: true, myStatus: 'pending' })
  })

  it('a declined share never counts', () => {
    const declined = { ...pendingExpense, splits: pendingExpense.splits.map((s) => (s.user_id === B ? { ...s, status: 'declined' } : s)) } as Expense
    expect(myNet(declined, A).net).toBe(0)
    expect(myNet(declined, B).net).toBe(0)
  })
})
