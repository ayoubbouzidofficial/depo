import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { supabase } from '../../lib/supabase'
import { validate, type FieldErrors } from '../../lib/forms'
import { Input } from '../../components/ui/Input'
import { Button } from '../../components/ui/Button'
import { AuthLayout, FormError } from './AuthLayout'
import { loginSchema } from './schemas'

/**
 * Email → normal Supabase login. Username → the "login" Edge Function finds the email on the server
 * (the app never sees it) and returns the session. Returns a translation key on failure.
 */
async function logIn(identifier: string, password: string): Promise<string | undefined> {
  if (identifier.includes('@')) {
    const { error } = await supabase.auth.signInWithPassword({ email: identifier, password })
    if (!error) return
    if (error.code === 'email_not_confirmed') return 'auth.emailNotConfirmed'
    return error.status === 429 ? 'auth.tooManyAttempts' : 'auth.wrongCredentials'
  }
  const { data, error } = await supabase.functions.invoke('login', { body: { username: identifier, password } })
  if (error) {
    const status = (error as { context?: Response }).context?.status
    return status === 429 ? 'auth.tooManyAttempts' : status === 401 || status === 400 ? 'auth.wrongCredentials' : 'errors.generic'
  }
  const { error: sessionError } = await supabase.auth.setSession({ access_token: data.access_token, refresh_token: data.refresh_token })
  return sessionError ? 'errors.generic' : undefined
}

export function LoginPage() {
  const { t } = useTranslation()
  const [form, setForm] = useState({ identifier: '', password: '' })
  const [errors, setErrors] = useState<FieldErrors>({})
  const [loading, setLoading] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const errs = validate(loginSchema, form)
    setErrors(errs)
    if (Object.keys(errs).length) return

    setLoading(true)
    const error = await logIn(form.identifier.trim(), form.password)
    setLoading(false)
    if (error) setErrors({ form: error })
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
          label={t('auth.usernameOrEmail')}
          type="text"
          dir="ltr"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={form.identifier}
          onChange={(e) => setForm({ ...form, identifier: e.target.value })}
          error={errors.identifier}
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
