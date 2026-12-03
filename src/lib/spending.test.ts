import { describe, expect, it } from 'vitest'
import { categoriesForMonth, monthsEnding, shiftMonth, totalsByMonth, type SpendingItem } from './spending'

const item = (day: string, amount: number, category = 'food', currency = 'DZD'): SpendingItem => ({
  id: day + amount + category,
  kind: 'personal',
  amount,
  currency,
  category,
  note: null,
  day,
  groupName: null,
})
const conv = (a: number, c: string) => (c === 'DZD' ? a : c === 'EUR' ? a * 150 : null)

describe('months', () => {
  it('shifts across years', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(shiftMonth('2026-01', -1)).toBe('2025-12')
  })
  it('lists months oldest first', () => {
    expect(monthsEnding('2026-02', 3)).toEqual(['2025-12', '2026-01', '2026-02'])
  })
})

describe('totalsByMonth', () => {
  it('adds up per month, converting currencies, and ignores other months', () => {
    const items = [item('2026-11-30', 100), item('2026-12-01', 200), item('2026-12-15', 2, 'food', 'EUR'), item('2026-06-01', 999)]
    const r = totalsByMonth(items, ['2026-11', '2026-12'], conv)
    expect(r.totals).toEqual([
      { month: '2026-11', total: 100 },
      { month: '2026-12', total: 500 },
    ])
    expect(r.missing).toBe(false)
  })
  it('flags items without a rate', () => {
    expect(totalsByMonth([item('2026-12-01', 5, 'food', 'XXX')], ['2026-12'], conv).missing).toBe(true)
  })
})

describe('categoriesForMonth', () => {
  it('ranks categories and gives each share of the total', () => {
    const items = [item('2026-12-01', 300, 'food'), item('2026-12-02', 100, 'transport'), item('2026-12-03', 600, 'food')]
    const r = categoriesForMonth(items, '2026-12', conv)
    expect(r.total).toBe(1000)
    expect(r.rows.map((x) => [x.category, x.total, x.share])).toEqual([
      ['food', 900, 0.9],
      ['transport', 100, 0.1],
    ])
  })
})
