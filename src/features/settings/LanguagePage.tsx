import { useTranslation } from 'react-i18next'
import { Check } from 'lucide-react'
import { languages, type Lang } from '../../lib/i18n'
import { ListRow, ListSection } from '../../components/ui/List'
import { PageHeader } from '../../components/ui/PageHeader'
import { useUpdateProfile } from '../profile/api'

export function LanguagePage() {
  const { t, i18n } = useTranslation()
  const update = useUpdateProfile()

  function choose(code: Lang) {
    i18n.changeLanguage(code) // instant switch (and RTL for Arabic)
    update.mutate({ language: code }) // remembered on your account for other devices
  }

  return (
    <div>
      <PageHeader title={t('settings.language')} />
      <ListSection>
        {languages.map((l) => (
          <ListRow
            key={l.code}
            label={l.name}
            onClick={() => choose(l.code)}
            trailing={i18n.language === l.code ? <Check size={20} className="text-accent-fg" /> : null}
          />
        ))}
      </ListSection>
    </div>
  )
}
