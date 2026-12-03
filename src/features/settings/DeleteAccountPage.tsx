import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { TriangleAlert } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { Button } from '../../components/ui/Button'
import { PageHeader } from '../../components/ui/PageHeader'
import { FormError } from '../auth/AuthLayout'
import { useMyProfile } from '../profile/api'

export function DeleteAccountPage() {
  const { t } = useTranslation()
  const { data: profile } = useMyProfile()
  const qc = useQueryClient()
  const [typed, setTyped] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string>()

  const confirmed = !!profile && typed.trim().toLowerCase() === profile.username

  async function onDelete() {
    setLoading(true)
    setError(undefined)
    // The Edge Function runs on Supabase with admin rights and deletes the logged-in user only.
    const { error } = await supabase.functions.invoke('delete-account', { method: 'POST' })
    if (error) {
      setLoading(false)
      setError(error.message)
      return
    }
    await supabase.auth.signOut({ scope: 'local' })
    qc.clear()
  }

  return (
    <div>
      <PageHeader title={t('settings.deleteAccount')} />
      <Card className="space-y-4">
        <div className="flex gap-3 rounded-xl bg-red-500/10 p-4 text-sm text-red-700 dark:text-red-300">
          <TriangleAlert size={20} className="shrink-0" />
          <p>{t('settings.deleteWarning')}</p>
        </div>
        <FormError message={error} />
        <Input
          label={t('settings.deleteConfirm', { username: profile?.username ?? '' })}
          dir="ltr"
          autoCapitalize="none"
          autoCorrect="off"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
        />
        <Button
          onClick={onDelete}
          disabled={!confirmed}
          loading={loading}
          className="w-full bg-red-600! text-white! hover:brightness-110"
        >
          {t('settings.deleteButton')}
        </Button>
      </Card>
    </div>
  )
}
