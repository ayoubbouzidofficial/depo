import { useTranslation } from 'react-i18next'
import { Check } from 'lucide-react'
import { currencies, currencyName } from '../../lib/currencies'
import { ListRow, ListSection } from '../../components/ui/List'
import { PageHeader } from '../../components/ui/PageHeader'
import { useMyProfile, useUpdateProfile } from '../profile/api'

export function CurrencyPage() {
  const { t, i18n } = useTranslation()
  const { data: profile } = useMyProfile()
  const update = useUpdateProfile()
  const current = update.isPending ? update.variables?.main_currency : profile?.main_currency

  return (
    <div>
      <PageHeader title={t('settings.currency')} />
      <p className="mb-4 px-1 text-sm text-muted">{t('settings.currencyHint')}</p>
      <ListSection>
        {currencies.map((code) => (
          <ListRow
            key={code}
            label={currencyName(code, i18n.language)}
            value={<span dir="ltr">{code}</span>}
            onClick={() => update.mutate({ main_currency: code })}
            trailing={
              <Check size={20} className={current === code ? 'text-accent' : 'invisible'} aria-hidden={current !== code} />
            }
          />
        ))}
      </ListSection>
    </div>
  )
}
