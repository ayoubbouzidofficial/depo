/**
 * Turns anything thrown into readable text.
 * Supabase errors are plain objects ({ message, details, hint, code }), not `Error`s,
 * so `String(err)` would give "[object Object]".
 */
export function errorMessage(err: unknown, fallback = 'errors.generic'): string {
  if (!err) return fallback
  if (typeof err === 'string') return err
  if (typeof err === 'object') {
    const e = err as { message?: unknown; details?: unknown; hint?: unknown; code?: unknown }
    if (typeof e.message === 'string' && e.message) {
      const extra = [e.details, e.hint].filter((x) => typeof x === 'string' && x).join(' · ')
      const code = typeof e.code === 'string' && e.code ? ` [${e.code}]` : ''
      return `${e.message}${extra ? ` (${extra})` : ''}${code}`
    }
  }
  return fallback
}
