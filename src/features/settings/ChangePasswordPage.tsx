import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CircleCheck } from 'lucide-react'
import { Card } from '../../components/ui/Card'
import { PageHeader } from '../../components/ui/PageHeader'
import { NewPasswordForm } from '../auth/NewPasswordForm'

export function ChangePasswordPage() {
  const { t } = useTranslation()
  const [done, setDone] = useState(false)
  return (
    <div>
      <PageHeader title={t('settings.changePassword')} />
      <Card>
        {done && (
          <p className="mb-4 flex items-center gap-2 rounded-xl bg-accent-soft px-4 py-3 text-sm text-accent-fg">
            <CircleCheck size={18} /> {t('settings.passwordChanged')}
          </p>
        )}
        <NewPasswordForm onDone={() => setDone(true)} />
      </Card>
    </div>
  )
}
