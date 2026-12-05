import { useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Bell, Camera, Coins, KeyRound, Languages, LogOut, Monitor, Moon, Sun, Trash2, UserPen, Users } from 'lucide-react'
import { CountBadge } from '../../components/ui/Badge'
import { useIncomingCount } from '../friends/api'
import { supabase } from '../../lib/supabase'
import { useTheme, type ThemeMode } from '../../lib/theme'
import { languages } from '../../lib/i18n'
import { Card } from '../../components/ui/Card'
import { Avatar } from '../../components/ui/Avatar'
import { ViewableAvatar } from '../../components/ui/PhotoViewer'
import { ListRow, ListSection } from '../../components/ui/List'
import { FullScreenSpinner } from '../../components/ui/Spinner'
import { FormError } from '../auth/AuthLayout'
import { useAuth } from '../auth/useAuth'
import { preparePhoto, uploadAvatar, useMyProfile, useUpdateProfile, type CropArea, type Profile } from './api'
import { AvatarCropper } from './AvatarCropper'

const themeOptions: { mode: ThemeMode; icon: typeof Sun }[] = [
  { mode: 'light', icon: Sun },
  { mode: 'dark', icon: Moon },
  { mode: 'system', icon: Monitor },
]

/** Profile tab: your card on top, then all settings. */
export function ProfilePage() {
  const { t, i18n } = useTranslation()
  const { data: profile, isLoading, error } = useMyProfile()
  const { mode, setMode } = useTheme()
  const update = useUpdateProfile()
  const qc = useQueryClient()
  const incoming = useIncomingCount()

  if (isLoading) return <FullScreenSpinner />
  if (error || !profile) return <FormError message={error?.message ?? 'errors.generic'} />

  function changeTheme(m: ThemeMode) {
    setMode(m)
    update.mutate({ theme: m })
  }

  async function logout() {
    await supabase.auth.signOut()
    qc.clear() // forget cached data from this account
  }

  const langName = languages.find((l) => l.code === i18n.language)?.name

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t('profile.title')}</h1>
      <ProfileHeader profile={profile} />

      <ListSection title={t('settings.account')}>
        <ListRow icon={Users} label={t('friends.title')} to="/friends" trailing={<CountBadge count={incoming} />} />
        <ListRow icon={UserPen} label={t('profile.edit')} to="/profile/edit" />
        <ListRow icon={KeyRound} label={t('settings.changePassword')} to="/settings/password" />
      </ListSection>

      <ListSection title={t('settings.preferences')}>
        <ListRow icon={Languages} label={t('settings.language')} value={langName} to="/settings/language" />
        <ListRow icon={Coins} label={t('settings.currency')} value={profile.main_currency} to="/settings/currency" />
        <ListRow icon={Bell} label={t('settings.notifications')} to="/settings/notifications" />
        <div className="px-4 py-3.5">
          <p className="mb-3 text-[15px]">{t('settings.theme')}</p>
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-bg p-1">
            {themeOptions.map(({ mode: m, icon: Icon }) => (
              <button
                key={m}
                onClick={() => changeTheme(m)}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-medium transition ${
                  mode === m ? 'bg-card text-ink shadow-sm' : 'text-muted'
                }`}
              >
                <Icon size={16} /> {t(`settings.${m}`)}
              </button>
            ))}
          </div>
        </div>
      </ListSection>

      <ListSection>
        <ListRow icon={LogOut} label={t('settings.logout')} onClick={logout} />
        <ListRow icon={Trash2} label={t('settings.deleteAccount')} to="/settings/delete" danger />
      </ListSection>
    </div>
  )
}

function ProfileHeader({ profile }: { profile: Profile }) {
  const { t } = useTranslation()
  const email = useAuth((s) => s.session?.user.email)
  const update = useUpdateProfile()
  const fileInput = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string>()
  // The prepared photo + a temporary local URL to preview it. While set, the cropper is shown.
  const [picked, setPicked] = useState<{ file: Blob; url: string }>()
  const [preparing, setPreparing] = useState(false)

  function closeCropper() {
    if (picked) URL.revokeObjectURL(picked.url) // free the preview's memory
    setPicked(undefined)
  }

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // allow picking the same file again
    if (!file) return
    setUploadError(undefined)
    setPreparing(true)
    try {
      // Decode + shrink first, so the cropper always gets an image it can show
      const prepared = await preparePhoto(file)
      setPicked({ file: prepared, url: URL.createObjectURL(prepared) })
    } catch {
      setUploadError('errors.photoFormat')
    } finally {
      setPreparing(false)
    }
  }

  async function onCropConfirm(area: CropArea) {
    if (!picked) return
    setUploading(true)
    setUploadError(undefined)
    try {
      const url = await uploadAvatar(profile.id, picked.file, area)
      await update.mutateAsync({ avatar_url: url })
    } catch {
      setUploadError('errors.uploadFailed')
    } finally {
      setUploading(false)
      closeCropper()
    }
  }

  return (
    <Card className="flex items-center gap-4">
      {/* Tap the photo to view it full screen (or to add one if there is none); the camera badge changes it */}
      <div className="relative shrink-0">
        {profile.avatar_url ? (
          <ViewableAvatar url={profile.avatar_url} name={profile.full_name} size={72} className={uploading || preparing ? 'opacity-50' : ''} />
        ) : (
          <button onClick={() => fileInput.current?.click()} disabled={uploading || preparing} className="rounded-full" aria-label={t('profile.changePhoto')}>
            <Avatar url={null} name={profile.full_name} size={72} className={uploading || preparing ? 'opacity-50' : ''} />
          </button>
        )}
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          disabled={uploading || preparing}
          aria-label={t('profile.changePhoto')}
          className="press absolute -end-0.5 -bottom-0.5 flex size-7 items-center justify-center rounded-full border-2 border-card bg-accent text-white"
        >
          <Camera size={14} />
        </button>
      </div>
      <input ref={fileInput} type="file" accept="image/*" hidden onChange={onPick} />
      {picked && (
        <AvatarCropper src={picked.url} busy={uploading} onCancel={closeCropper} onConfirm={onCropConfirm} />
      )}
      <div className="min-w-0">
        <p className="truncate text-lg font-semibold">{profile.full_name || profile.username}</p>
        <p className="truncate text-sm text-muted" dir="ltr">@{profile.username}</p>
        <p className="truncate text-sm text-muted">{email}</p>
        {uploadError && <p className="mt-1 text-sm text-danger">{t(uploadError)}</p>}
      </div>
    </Card>
  )
}
