import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { supabase } from '../../lib/supabase'
import { validate, type FieldErrors } from '../../lib/forms'
import { Input } from '../../components/ui/Input'
import { Button } from '../../components/ui/Button'
import { AuthLayout, FormError } from './AuthLayout'
import { loginSchema } from './schemas'

export function LoginPage() {
  const { t } = useTranslation()
  const [form, setForm] = useState({ email: '', password: '' })
  const [errors, setErrors] = useState<FieldErrors>({})
  const [loading, setLoading] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const errs = validate(loginSchema, form)
    setErrors(errs)
    if (Object.keys(errs).length) return

    setLoading(true)
    const { error } = await supabase.auth.signInWithPassword({ email: form.email.trim(), password: form.password })
    setLoading(false)
    if (error) setErrors({ form: error.message })
    // On success the auth listener updates the session and the router sends you home.
  }

  return (
    <AuthLayout
      title={t('auth.loginTitle')}
      subtitle={t('auth.loginSubtitle')}
      footer={
        <>
          {t('auth.newHere')}{' '}
          <Link to="/signup" className="font-medium text-accent-fg">
            {t('auth.createAccount')}
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormError message={errors.form} />
        <Input
          label={t('auth.email')}
          type="email"
          dir="ltr"
          autoComplete="email"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          error={errors.email}
        />
        <Input
          label={t('auth.password')}
          type="password"
          dir="ltr"
          autoComplete="current-password"
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          error={errors.password}
        />
        <div className="text-end">
          <Link to="/forgot-password" className="text-sm font-medium text-accent-fg">
            {t('auth.forgot')}
          </Link>
        </div>
        <Button type="submit" loading={loading} className="w-full">
          {t('auth.login')}
        </Button>
      </form>
    </AuthLayout>
  )
}
