import { useRef, useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Camera, LogOut, Monitor, Moon, Sun } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useTheme, type ThemeMode } from '../../lib/theme'
import { validate, type FieldErrors } from '../../lib/forms'
import { Card } from '../../components/ui/Card'
import { Avatar } from '../../components/ui/Avatar'
import { Input } from '../../components/ui/Input'
import { Button } from '../../components/ui/Button'
import { FullScreenSpinner } from '../../components/ui/Spinner'
import { FormError } from '../auth/AuthLayout'
import { fullNameSchema, usernameSchema } from '../auth/schemas'
import { useAuth } from '../auth/useAuth'
import { uploadAvatar, useMyProfile, useUpdateProfile, type Profile } from './api'
import { z } from 'zod'

const themeOptions: { mode: ThemeMode; label: string; icon: typeof Sun }[] = [
  { mode: 'light', label: 'Light', icon: Sun },
  { mode: 'dark', label: 'Dark', icon: Moon },
  { mode: 'system', label: 'System', icon: Monitor },
]

export function ProfilePage() {
  const { data: profile, isLoading, error } = useMyProfile()
  const { mode, setMode } = useTheme()
  const qc = useQueryClient()

  if (isLoading) return <FullScreenSpinner />
  if (error || !profile) return <FormError message={error?.message ?? 'Profile not found'} />

  async function logout() {
    await supabase.auth.signOut()
    qc.clear() // forget cached data from this account
  }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-semibold tracking-tight">Profile</h1>
      <ProfileHeader profile={profile} />
      <EditProfileCard key={profile.updated_at} profile={profile} />

      <Card>
        <h2 className="font-semibold">Appearance</h2>
        <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-bg p-1">
          {themeOptions.map(({ mode: m, label, icon: Icon }) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-medium transition ${
                mode === m ? 'bg-card text-ink shadow-sm' : 'text-muted'
              }`}
            >
              <Icon size={16} /> {label}
            </button>
          ))}
        </div>
      </Card>

      <Button variant="danger" onClick={logout} className="w-full">
        <LogOut size={18} /> Log out
      </Button>
    </div>
  )
}

function ProfileHeader({ profile }: { profile: Profile }) {
  const email = useAuth((s) => s.session?.user.email)
  const update = useUpdateProfile()
  const fileInput = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string>()

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // allow picking the same file again
    if (!file) return
    setUploading(true)
    setUploadError(undefined)
    try {
      const url = await uploadAvatar(profile.id, file)
      await update.mutateAsync({ avatar_url: url })
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      setUploading(false)
    }
  }

  return (
    <Card className="flex items-center gap-4">
      <button
        onClick={() => fileInput.current?.click()}
        disabled={uploading}
        className="relative shrink-0 rounded-full"
        aria-label="Change profile photo"
      >
        <Avatar url={profile.avatar_url} name={profile.full_name} size={72} className={uploading ? 'opacity-50' : ''} />
        <span className="absolute -end-0.5 -bottom-0.5 flex size-7 items-center justify-center rounded-full border-2 border-card bg-accent text-white">
          <Camera size={14} />
        </span>
      </button>
      <input ref={fileInput} type="file" accept="image/*" hidden onChange={onPick} />
      <div className="min-w-0">
        <p className="truncate text-lg font-semibold">{profile.full_name || profile.username}</p>
        <p className="truncate text-sm text-muted">@{profile.username}</p>
        <p className="truncate text-sm text-muted">{email}</p>
        {uploadError && <p className="mt-1 text-sm text-red-600 dark:text-red-400">{uploadError}</p>}
      </div>
    </Card>
  )
}

const editSchema = z.object({ full_name: fullNameSchema, username: usernameSchema })

function EditProfileCard({ profile }: { profile: Profile }) {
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
      setErrors({ form: err instanceof Error ? err.message : 'Could not save' })
    }
  }

  return (
    <Card>
      <h2 className="font-semibold">Edit profile</h2>
      <form onSubmit={onSubmit} className="mt-4 space-y-4" noValidate>
        <FormError message={errors.form} />
        <Input
          label="Full name"
          value={form.full_name}
          onChange={(e) => setForm({ ...form, full_name: e.target.value })}
          error={errors.full_name}
        />
        <Input
          label="Username"
          leading="@"
          autoCapitalize="none"
          autoCorrect="off"
          value={form.username}
          onChange={(e) => setForm({ ...form, username: e.target.value })}
          error={errors.username}
        />
        <Button type="submit" loading={update.isPending} disabled={!dirty} className="w-full">
          Save changes
        </Button>
        {saved && !dirty && <p className="text-center text-sm text-accent">Saved</p>}
      </form>
    </Card>
  )
}
