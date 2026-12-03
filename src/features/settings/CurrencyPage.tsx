import { useTranslation } from 'react-i18next'
import { Check, RefreshCw, TriangleAlert } from 'lucide-react'
import { currencies, currencyName } from '../../lib/currencies'
import { relativeTime } from '../../lib/dates'
import { convert, formatMoney } from '../../lib/money'
import { ListRow, ListSection } from '../../components/ui/List'
import { PageHeader } from '../../components/ui/PageHeader'
import { useMyProfile, useUpdateProfile } from '../profile/api'
import { useRates } from '../currency/api'

export function CurrencyPage() {
  const { t, i18n } = useTranslation()
  const { data: profile } = useMyProfile()
  const update = useUpdateProfile()
  const fx = useRates()
  const current = (update.isPending ? update.variables?.main_currency : profile?.main_currency) ?? 'DZD'
  const lang = i18n.language

  return (
    <div>
      <PageHeader title={t('settings.currency')} />
      <p className="mb-2 px-1 text-sm text-muted">{t('settings.currencyHint')}</p>

      <p className="mb-4 flex items-center gap-1.5 px-1 text-xs text-muted">
        {fx.isLoading ? (
          <RefreshCw size={13} className="animate-spin" />
        ) : fx.data ? (
          t('currency.updated', { when: relativeTime(fx.data.fetched_at, lang) })
        ) : (
          <>
            <TriangleAlert size={13} className="text-warning" /> {t('currency.unavailable')}
          </>
        )}
      </p>

      <ListSection>
        {currencies.map((code) => {
          // "1 EUR = 146.20 DZD" relative to the selected main currency
          const rate = code === current ? null : convert(1, code, current, fx.data?.rates)
          return (
            <ListRow
              key={code}
              label={currencyName(code, lang)}
              value={
                <span dir="ltr" className="flex flex-col items-end leading-tight">
                  <span>{code}</span>
                  {rate !== null && <span className="text-[11px]">= {formatMoney(rate, current, lang)}</span>}
                </span>
              }
              onClick={() => update.mutate({ main_currency: code })}
              trailing={<Check size={20} className={current === code ? 'text-accent-fg' : 'invisible'} aria-hidden={current !== code} />}
            />
          )
        })}
      </ListSection>

      <p className="mt-4 px-1 text-center text-xs text-muted">
        <a href="https://www.exchangerate-api.com" target="_blank" rel="noreferrer" className="underline-offset-2 hover:underline">
          {t('currency.attribution')}
        </a>
      </p>
    </div>
  )
}
