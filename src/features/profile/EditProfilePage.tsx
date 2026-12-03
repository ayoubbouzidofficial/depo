import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'
import { validate, type FieldErrors } from '../../lib/forms'
import { errorMessage } from '../../lib/errors'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { Button } from '../../components/ui/Button'
import { PageHeader } from '../../components/ui/PageHeader'
import { FullScreenSpinner } from '../../components/ui/Spinner'
import { FormError } from '../auth/AuthLayout'
import { fullNameSchema, usernameSchema } from '../auth/schemas'
import { useMyProfile, useUpdateProfile, type Profile } from './api'

const editSchema = z.object({ full_name: fullNameSchema, username: usernameSchema })

export function EditProfilePage() {
  const { t } = useTranslation()
  const { data: profile } = useMyProfile()
  return (
    <div>
      <PageHeader title={t('profile.edit')} />
      {profile ? <EditForm key={profile.updated_at} profile={profile} /> : <FullScreenSpinner />}
    </div>
  )
}

function EditForm({ profile }: { profile: Profile }) {
  const { t } = useTranslation()
  const update = useUpdateProfile()
  const [form, setForm] = useState({ full_name: profile.full_name, username: profile.username })
  const [errors, setErrors] = useState<FieldErrors>({})
  const [saved, setSaved] = useState(false)
  const dirty = form.full_name !== profile.full_name || form.username !== profile.username

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const errs = validate(editSchema, form)
    setErrors(errs)
    setSaved(false)
    if (Object.keys(errs).length) return
    try {
      await update.mutateAsync(editSchema.parse(form))
      setSaved(true)
    } catch (err) {
      setErrors({ form: errorMessage(err) })
    }
  }

  return (
    <Card>
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormError message={errors.form} />
        <Input
          label={t('auth.fullName')}
          value={form.full_name}
          onChange={(e) => setForm({ ...form, full_name: e.target.value })}
          error={errors.full_name}
        />
        <Input
          label={t('auth.username')}
          leading="@"
          dir="ltr"
          autoCapitalize="none"
          autoCorrect="off"
          value={form.username}
          onChange={(e) => setForm({ ...form, username: e.target.value })}
          error={errors.username}
        />
        <Button type="submit" loading={update.isPending} disabled={!dirty} className="w-full">
          {t('common.save')}
        </Button>
        {saved && !dirty && <p className="text-center text-sm text-accent-fg">{t('common.saved')}</p>}
      </form>
    </Card>
  )
}
