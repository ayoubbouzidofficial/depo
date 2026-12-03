import type { TFunction } from 'i18next'

/** Locale for number/date formatting. Arabic uses ar-DZ so digits stay 0-9 like most Algerian apps. */
export const intlLocale = (lang: string) => (lang === 'ar' ? 'ar-DZ' : lang)

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
const daysAgo = (iso: string) => Math.round((startOfDay(new Date()) - startOfDay(new Date(iso))) / 86_400_000)

export function formatTime(iso: string, lang: string) {
  return new Intl.DateTimeFormat(intlLocale(lang), { hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
}

/** "Today", "Yesterday", or a date like "3 December" (with year if not this year). */
export function dayLabel(iso: string, lang: string, t: TFunction) {
  const ago = daysAgo(iso)
  if (ago === 0) return t('chat.today')
  if (ago === 1) return t('chat.yesterday')
  const d = new Date(iso)
  const sameYear = d.getFullYear() === new Date().getFullYear()
  return new Intl.DateTimeFormat(intlLocale(lang), {
    day: 'numeric',
    month: 'long',
    ...(sameYear ? {} : { year: 'numeric' }),
  }).format(d)
}

/** Compact time for lists: "14:05" today, "Mon" this week, "03/12/26" otherwise. */
export function shortWhen(iso: string, lang: string) {
  const ago = daysAgo(iso)
  const loc = intlLocale(lang)
  if (ago === 0) return formatTime(iso, lang)
  if (ago < 7) return new Intl.DateTimeFormat(loc, { weekday: 'short' }).format(new Date(iso))
  return new Intl.DateTimeFormat(loc, { day: '2-digit', month: '2-digit', year: '2-digit' }).format(new Date(iso))
}

export const sameDay = (a: string, b: string) => startOfDay(new Date(a)) === startOfDay(new Date(b))

/** "5 minutes ago", "3 hours ago", "yesterday"… in the user's language. */
export function relativeTime(iso: string, lang: string) {
  const rtf = new Intl.RelativeTimeFormat(intlLocale(lang), { numeric: 'auto' })
  const sec = Math.round((new Date(iso).getTime() - Date.now()) / 1000)
  const abs = Math.abs(sec)
  if (abs < 60) return rtf.format(sec, 'second')
  if (abs < 3600) return rtf.format(Math.round(sec / 60), 'minute')
  if (abs < 86400) return rtf.format(Math.round(sec / 3600), 'hour')
  return rtf.format(Math.round(sec / 86400), 'day')
}

/** Today as "YYYY-MM-DD" in the user's own time zone (for <input type="date">). */
export const todayISO = () => new Date().toLocaleDateString('en-CA')

/** Formats a "YYYY-MM-DD" date like "3 Dec" (adds the year if not this year). */
export function formatDay(day: string, lang: string) {
  const [y, m, d] = day.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  const sameYear = y === new Date().getFullYear()
  return new Intl.DateTimeFormat(intlLocale(lang), { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) }).format(date)
}
