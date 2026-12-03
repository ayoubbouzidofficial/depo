import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { MailCheck } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { validate, type FieldErrors } from '../../lib/forms'
import { Input } from '../../components/ui/Input'
import { Button } from '../../components/ui/Button'
import { AuthLayout, FormError } from './AuthLayout'
import { signupSchema } from './schemas'

export function SignupPage() {
  const [form, setForm] = useState({ fullName: '', username: '', email: '', password: '' })
  const [errors, setErrors] = useState<FieldErrors>({})
  const [loading, setLoading] = useState(false)
  const [checkEmail, setCheckEmail] = useState(false)

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm({ ...form, [key]: e.target.value })

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const errs = validate(signupSchema, form)
    setErrors(errs)
    if (Object.keys(errs).length) return

    setLoading(true)
    const username = form.username.trim().toLowerCase()
    const { data: available, error: checkError } = await supabase.rpc('username_available', { p_username: username })
    if (checkError || !available) {
      setLoading(false)
      setErrors({ username: checkError ? checkError.message : 'That username is taken' })
      return
    }

    const { data, error } = await supabase.auth.signUp({
      email: form.email.trim(),
      password: form.password,
      options: {
        data: { username, full_name: form.fullName.trim() },
        emailRedirectTo: window.location.origin,
      },
    })
    setLoading(false)
    if (error) return setErrors({ form: error.message })
    // If email confirmation is on, there is no session yet: ask the user to check their inbox.
    if (!data.session) setCheckEmail(true)
  }

  if (checkEmail) {
    return (
      <AuthLayout title="Check your inbox" subtitle={`We sent a confirmation link to ${form.email}.`}>
        <div className="flex justify-center text-accent">
          <MailCheck size={48} strokeWidth={1.5} />
        </div>
        <Link to="/login" className="mt-8 block text-center font-medium text-accent">
          Back to log in
        </Link>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Split costs and settle up with friends."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-accent">
            Log in
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormError message={errors.form} />
        <Input label="Full name" autoComplete="name" value={form.fullName} onChange={set('fullName')} error={errors.fullName} />
        <Input
          label="Username"
          leading="@"
          autoCapitalize="none"
          autoCorrect="off"
          value={form.username}
          onChange={set('username')}
          error={errors.username}
        />
        <Input label="Email" type="email" autoComplete="email" value={form.email} onChange={set('email')} error={errors.email} />
        <Input
          label="Password"
          type="password"
          autoComplete="new-password"
          value={form.password}
          onChange={set('password')}
          error={errors.password}
        />
        <Button type="submit" loading={loading} className="w-full">
          Create account
        </Button>
      </form>
    </AuthLayout>
  )
}
