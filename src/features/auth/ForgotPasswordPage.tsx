import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { supabase } from '../../lib/supabase'
import { validate, type FieldErrors } from '../../lib/forms'
import { Input } from '../../components/ui/Input'
import { Button } from '../../components/ui/Button'
import { AuthLayout, FormError } from './AuthLayout'
import { forgotSchema } from './schemas'

export function ForgotPasswordPage() {
  const { t } = useTranslation()
  const [email, setEmail] = useState('')
  const [errors, setErrors] = useState<FieldErrors>({})
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const errs = validate(forgotSchema, { email })
    setErrors(errs)
    if (Object.keys(errs).length) return

    setLoading(true)
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    setLoading(false)
    if (error) setErrors({ form: error.message })
    else setSent(true)
  }

  const back = (
    <Link to="/login" className="font-medium text-accent-fg">
      {t('auth.backToLogin')}
    </Link>
  )

  if (sent) {
    return (
      <AuthLayout title={t('auth.checkInbox')} subtitle={t('auth.resetSent')} footer={back}>
        {null}
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title={t('auth.resetTitle')} subtitle={t('auth.resetSubtitle')} footer={back}>
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormError message={errors.form} />
        <Input
          label={t('auth.email')}
          type="email"
          dir="ltr"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
        />
        <Button type="submit" loading={loading} className="w-full">
          {t('auth.sendReset')}
        </Button>
      </form>
    </AuthLayout>
  )
}
