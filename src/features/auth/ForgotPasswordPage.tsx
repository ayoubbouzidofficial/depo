import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { validate, type FieldErrors } from '../../lib/forms'
import { Input } from '../../components/ui/Input'
import { Button } from '../../components/ui/Button'
import { AuthLayout, FormError } from './AuthLayout'
import { forgotSchema } from './schemas'

export function ForgotPasswordPage() {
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
    <Link to="/login" className="font-medium text-accent">
      Back to log in
    </Link>
  )

  if (sent) {
    return (
      <AuthLayout title="Check your inbox" subtitle="If an account exists for that email, a reset link is on its way." footer={back}>
        {null}
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title="Reset password" subtitle="We'll email you a link to choose a new one." footer={back}>
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormError message={errors.form} />
        <Input label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} />
        <Button type="submit" loading={loading} className="w-full">
          Send reset link
        </Button>
      </form>
    </AuthLayout>
  )
}
