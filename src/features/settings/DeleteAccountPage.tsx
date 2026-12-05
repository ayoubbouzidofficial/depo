import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { TriangleAlert } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { PageHeader } from '../../components/ui/PageHeader'
import { ConfirmDialog } from '../../components/ui/Sheet'
import { FormError } from '../auth/AuthLayout'

export function DeleteAccountPage() {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string>()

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
        <div className="flex gap-3 rounded-xl bg-danger/10 p-4 text-sm text-danger">
          <TriangleAlert size={20} className="shrink-0" />
          <p>{t('settings.deleteWarning')}</p>
        </div>
        <Button onClick={() => setOpen(true)} className="w-full bg-danger! text-white! hover:brightness-110">
          {t('settings.deleteButton')}
        </Button>
      </Card>
      <ConfirmDialog
        open={open}
        danger
        title={t('settings.deleteConfirmTitle')}
        confirmLabel={t('settings.deleteShort')}
        loading={loading}
        error={<FormError message={error} />}
        onConfirm={onDelete}
        onCancel={() => {
          setOpen(false)
          setError(undefined)
        }}
      />
    </div>
  )
}
