import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { BellRing, Check, Info, Smartphone, TriangleAlert } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { ListSection } from '../../components/ui/List'
import { PageHeader } from '../../components/ui/PageHeader'
import { FullScreenSpinner } from '../../components/ui/Spinner'
import { currentSubscription, disablePushOnThisDevice, enablePushOnThisDevice, pushSupport } from '../../lib/push'
import { supabase } from '../../lib/supabase'
import { errorMessage } from '../../lib/errors'
import { FormError } from '../auth/AuthLayout'
import { useUserId } from '../auth/useAuth'

type Frequency = 'twice_daily' | 'daily' | 'weekly' | 'custom'
interface Settings {
  enabled: boolean
  frequency: Frequency
  custom_hours: number
}
const DEFAULTS: Settings = { enabled: false, frequency: 'daily', custom_hours: 48 }

function useReminderSettings() {
  const uid = useUserId()
  return useQuery({
    queryKey: ['reminders', uid],
    enabled: !!uid,
    queryFn: async () => {
      const { data, error } = await supabase.from('reminder_settings').select('enabled, frequency, custom_hours').maybeSingle()
      if (error) throw error
      return (data as Settings | null) ?? DEFAULTS
    },
  })
}

function useSaveReminderSettings() {
  const uid = useUserId()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (s: Settings) => {
      const { error } = await supabase.from('reminder_settings').upsert({ user_id: uid!, ...s }, { onConflict: 'user_id' })
      if (error) throw error
      return s
    },
    onSuccess: (s) => qc.setQueryData(['reminders', uid], s),
  })
}

export function NotificationsPage() {
  const { t } = useTranslation()
  const support = pushSupport()
  const settings = useReminderSettings()
  const save = useSaveReminderSettings()
  const [deviceOn, setDeviceOn] = useState<boolean>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const [testResult, setTestResult] = useState<string>()

  // Is THIS device subscribed? (Reminders can be on for the account but not set up on this phone yet.)
  useEffect(() => {
    currentSubscription().then((s) => setDeviceOn(!!s)).catch(() => setDeviceOn(false))
  }, [])

  if (settings.isLoading || deviceOn === undefined) return <FullScreenSpinner />
  const s = settings.data ?? DEFAULTS

  function explain(e: unknown) {
    const msg = errorMessage(e)
    return msg === 'denied' ? 'notif.denied' : msg === 'no-sw' ? 'notif.noServiceWorker' : msg
  }

  async function toggle(on: boolean) {
    setBusy(true)
    setError(undefined)
    try {
      if (on) {
        await enablePushOnThisDevice()
        setDeviceOn(true)
      } else {
        await disablePushOnThisDevice()
        setDeviceOn(false)
      }
      await save.mutateAsync({ ...s, enabled: on })
    } catch (e) {
      setError(explain(e))
    } finally {
      setBusy(false)
    }
  }

  async function setupThisDevice() {
    setBusy(true)
    setError(undefined)
    try {
      await enablePushOnThisDevice()
      setDeviceOn(true)
    } catch (e) {
      setError(explain(e))
    } finally {
      setBusy(false)
    }
  }

  async function sendTest() {
    setTestResult(undefined)
    setError(undefined)
    const { data, error } = await supabase.functions.invoke('send-reminders', { body: { test: true } })
    if (error) return setError(errorMessage(error))
    setTestResult(data?.sent > 0 ? 'notif.testSent' : 'notif.testNoDevice')
  }

  const frequencies: { value: Frequency; label: string }[] = [
    { value: 'twice_daily', label: t('notif.twiceDaily') },
    { value: 'daily', label: t('notif.daily') },
    { value: 'weekly', label: t('notif.weekly') },
    { value: 'custom', label: t('notif.custom') },
  ]

  return (
    <div className="space-y-5">
      <PageHeader title={t('settings.notifications')} />

      {support !== 'ok' && (
        <p className="flex gap-2.5 rounded-xl bg-warning/10 px-4 py-3 text-sm text-warning">
          {support === 'ios-needs-install' ? <Smartphone size={18} className="mt-px shrink-0" /> : <TriangleAlert size={18} className="mt-px shrink-0" />}
          <span>{t(`notif.support.${support}`)}</span>
        </p>
      )}
      <FormError message={error ?? (save.error ? errorMessage(save.error) : undefined)} />

      <ListSection>
        <label className="flex min-h-16 cursor-pointer items-center gap-3 px-4 py-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-fg">
            <BellRing size={18} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px]">{t('notif.debtReminders')}</span>
            <span className="block text-sm text-muted">{t('notif.onlyWhenOwing')}</span>
          </span>
          <input
            type="checkbox"
            role="switch"
            checked={s.enabled}
            disabled={busy || support !== 'ok'}
            onChange={(e) => toggle(e.target.checked)}
            className="peer sr-only"
          />
          <span
            aria-hidden
            className="relative h-7 w-12 shrink-0 rounded-full bg-line transition peer-checked:bg-accent peer-disabled:opacity-50 peer-focus-visible:ring-3 peer-focus-visible:ring-accent/30 after:absolute after:top-0.5 after:start-0.5 after:size-6 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5 rtl:peer-checked:after:-translate-x-5"
          />
        </label>
      </ListSection>

      {s.enabled && (
        <>
          {!deviceOn && support === 'ok' && (
            <div className="flex items-center gap-3 rounded-[var(--radius-card)] border border-line bg-card shadow-card p-4">
              <Smartphone size={20} className="shrink-0 text-muted" />
              <p className="flex-1 text-sm text-muted">{t('notif.notOnThisDevice')}</p>
              <Button onClick={setupThisDevice} loading={busy} className="h-10 px-4 text-sm">
                {t('notif.enableHere')}
              </Button>
            </div>
          )}

          <ListSection title={t('notif.howOften')}>
            {frequencies.map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => save.mutate({ ...s, frequency: f.value })}
                className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-start transition hover:bg-raised"
                aria-pressed={s.frequency === f.value}
              >
                <span className="flex-1 text-[15px]">{f.label}</span>
                <Check size={20} className={s.frequency === f.value ? 'text-accent-fg' : 'invisible'} />
              </button>
            ))}
            {s.frequency === 'custom' && (
              <div className="flex items-center gap-3 px-4 py-3">
                <span className="flex-1 text-[15px]">{t('notif.everyHours')}</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={720}
                  dir="ltr"
                  defaultValue={s.custom_hours}
                  aria-label={t('notif.everyHours')}
                  onBlur={(e) => {
                    const h = Math.min(720, Math.max(1, Math.round(Number(e.target.value) || 48)))
                    e.target.value = String(h)
                    if (h !== s.custom_hours) save.mutate({ ...s, custom_hours: h })
                  }}
                  className="h-10 w-20 rounded-lg border border-line bg-bg px-2 text-end tabular-nums outline-none focus:border-focus"
                />
                <span className="text-sm text-muted">{t('notif.hours')}</span>
              </div>
            )}
          </ListSection>

          <div className="space-y-2">
            <Button variant="secondary" onClick={sendTest} disabled={!deviceOn} className="w-full">
              {t('notif.sendTest')}
            </Button>
            {testResult && <p className="text-center text-sm text-accent-fg">{t(testResult)}</p>}
          </div>
        </>
      )}

      <p className="flex gap-2 px-1 text-xs text-muted">
        <Info size={14} className="mt-0.5 shrink-0" /> {t('notif.howItWorks')}
      </p>
    </div>
  )
}
