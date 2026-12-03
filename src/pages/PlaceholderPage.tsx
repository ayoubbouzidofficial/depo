import { useTranslation } from 'react-i18next'
import { Card } from '../components/ui/Card'

export function PlaceholderPage({ titleKey }: { titleKey: string }) {
  const { t } = useTranslation()
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-semibold tracking-tight">{t(titleKey)}</h1>
      <Card>
        <p className="text-sm text-muted">{t('common.comingSoon')}</p>
      </Card>
    </div>
  )
}
