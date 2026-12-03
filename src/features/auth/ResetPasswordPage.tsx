import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { FullScreenSpinner } from '../../components/ui/Spinner'
import { AuthLayout } from './AuthLayout'
import { NewPasswordForm } from './NewPasswordForm'
import { useAuth } from './useAuth'

/** Opened from the email reset link: Supabase logs the user in, then they pick a new password. */
export function ResetPasswordPage() {
  const { t } = useTranslation()
  const { session, ready } = useAuth()
  const navigate = useNavigate()

  if (!ready) return <FullScreenSpinner />
  if (!session) {
    return (
      <AuthLayout
        title={t('auth.linkExpired')}
        subtitle={t('auth.linkExpiredText')}
        footer={
          <Link to="/forgot-password" className="font-medium text-accent-fg">
            {t('auth.requestNewLink')}
          </Link>
        }
      >
        {null}
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title={t('auth.newPasswordTitle')}>
      <NewPasswordForm onDone={() => navigate('/', { replace: true })} />
    </AuthLayout>
  )
}
