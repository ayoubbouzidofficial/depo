import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { validate, type FieldErrors } from '../../lib/forms'
import { Input } from '../../components/ui/Input'
import { Button } from '../../components/ui/Button'
import { FullScreenSpinner } from '../../components/ui/Spinner'
import { AuthLayout, FormError } from './AuthLayout'
import { newPasswordSchema } from './schemas'
import { useAuth } from './useAuth'

/** Opened from the email reset link: Supabase logs the user in, then they pick a new password. */
export function ResetPasswordPage() {
  const { session, ready } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ password: '', confirm: '' })
  const [errors, setErrors] = useState<FieldErrors>({})
  const [loading, setLoading] = useState(false)

  if (!ready) return <FullScreenSpinner />
  if (!session) {
    return (
      <AuthLayout
        title="Link expired"
        subtitle="This reset link is invalid or has expired."
        footer={
          <Link to="/forgot-password" className="font-medium text-accent">
            Request a new link
          </Link>
        }
      >
        {null}
      </AuthLayout>
    )
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const errs = validate(newPasswordSchema, form)
    setErrors(errs)
    if (Object.keys(errs).length) return

    setLoading(true)
    const { error } = await supabase.auth.updateUser({ password: form.password })
    setLoading(false)
    if (error) setErrors({ form: error.message })
    else navigate('/', { replace: true })
  }

  return (
    <AuthLayout title="Choose a new password">
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormError message={errors.form} />
        <Input
          label="New password"
          type="password"
          autoComplete="new-password"
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          error={errors.password}
        />
        <Input
          label="Confirm password"
          type="password"
          autoComplete="new-password"
          value={form.confirm}
          onChange={(e) => setForm({ ...form, confirm: e.target.value })}
          error={errors.confirm}
        />
        <Button type="submit" loading={loading} className="w-full">
          Save password
        </Button>
      </form>
    </AuthLayout>
  )
}
