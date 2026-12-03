import { describe, expect, it } from 'vitest'
import { errorMessage } from './errors'

describe('errorMessage', () => {
  it('reads Supabase error objects instead of printing [object Object]', () => {
    const pg = { message: 'permission denied for table reminder_settings', details: null, hint: null, code: '42501' }
    expect(errorMessage(pg)).toBe('permission denied for table reminder_settings [42501]')
  })
  it('includes details and hint when present', () => {
    expect(errorMessage({ message: 'Bad', details: 'row 1', hint: 'check grants' })).toBe('Bad (row 1 · check grants)')
  })
  it('handles Error, strings and unknowns', () => {
    expect(errorMessage(new Error('boom'))).toBe('boom')
    expect(errorMessage('denied')).toBe('denied')
    expect(errorMessage({})).toBe('errors.generic')
    expect(errorMessage(undefined)).toBe('errors.generic')
  })
})
