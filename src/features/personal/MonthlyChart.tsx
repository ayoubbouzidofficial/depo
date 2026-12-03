import { useTranslation } from 'react-i18next'
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis } from 'recharts'
import { intlLocale } from '../../lib/dates'
import { formatMoney } from '../../lib/money'

interface Row {
  month: string // YYYY-MM
  total: number
}

const monthDate = (m: string) => new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 1)

/**
 * Spending per month: one single-colour bar per month (magnitude, so one hue).
 * The selected month is solid, the others lighter. Tap a bar to pick that month.
 */
export function MonthlyChart({ data, selected, currency, onSelect }: { data: Row[]; selected: string; currency: string; onSelect: (m: string) => void }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.language
  const rtl = i18n.dir() === 'rtl'
  const short = new Intl.DateTimeFormat(intlLocale(lang), { month: 'short' })
  const long = new Intl.DateTimeFormat(intlLocale(lang), { month: 'long', year: 'numeric' })
  const rows = data.map((d) => ({ ...d, label: short.format(monthDate(d.month)) }))

  return (
    <div>
      <div className="h-44" dir="ltr">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 4, bottom: 0, left: 4 }} barCategoryGap="22%">
            <XAxis
              dataKey="label"
              reversed={rtl}
              axisLine={false}
              tickLine={false}
              interval={0}
              tick={{ fill: 'var(--color-muted)', fontSize: 12 }}
            />
            <Tooltip
              cursor={{ fill: 'var(--color-line)', opacity: 0.5, radius: 6 } as object}
              content={(p) => {
                const tip = p as unknown as { active?: boolean; payload?: { payload: Row }[] }
                const row = tip.payload?.[0]?.payload
                if (!tip.active || !row) return null
                return (
                  <div className="rounded-lg border border-line bg-card px-3 py-2 text-sm shadow-sm">
                    <p className="text-muted">{long.format(monthDate(row.month))}</p>
                    <p className="font-semibold tabular-nums">{formatMoney(row.total, currency, lang)}</p>
                  </div>
                )
              }}
            />
            <Bar dataKey="total" radius={[4, 4, 0, 0]} maxBarSize={34} minPointSize={2} onClick={(_, i) => onSelect(rows[i].month)}>
              {rows.map((r) => (
                <Cell key={r.month} cursor="pointer" fill={r.month === selected ? 'var(--color-accent)' : 'var(--color-chart-dim)'} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Same numbers as a table, for screen readers */}
      <table className="sr-only">
        <caption>{t('spending.last6')}</caption>
        <tbody>
          {data.map((d) => (
            <tr key={d.month}>
              <th scope="row">{long.format(monthDate(d.month))}</th>
              <td>{formatMoney(d.total, currency, lang)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
