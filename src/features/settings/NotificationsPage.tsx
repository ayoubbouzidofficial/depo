import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { BellRing, Check, CircleAlert, CircleCheck, CircleHelp, Info, RefreshCw, Smartphone, Stethoscope, TriangleAlert } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { ListSection } from '../../components/ui/List'
import { PageHeader } from '../../components/ui/PageHeader'
import { FullScreenSpinner } from '../../components/ui/Spinner'
import { deviceDiagnostics, disablePushOnThisDevice, enablePushOnThisDevice, pushSupport, VAPID_PUBLIC_KEY, type DeviceDiagnostics } from '../../lib/push'
import { supabase } from '../../lib/supabase'
import { errorMessage } from '../../lib/errors'
import { formatTime } from '../../lib/dates'
import { FormError } from '../auth/AuthLayout'
import { useUserId } from '../auth/useAuth'

type Frequency = 'twice_daily' | 'daily' | 'weekly' | 'custom'
interface Settings {
  enabled: boolean
  frequency: Frequency
  custom_hours: number
}
const DEFAULTS: Settings = { enabled: false, frequency: 'daily', custom_hours: 48 }

interface ServerDiagnostics {
  my_devices: number
  vault_secret: boolean | null
  cron_job: boolean | null
  cron_last_run?: { status: string; at: string } | null
  recent_calls?: { status: number | null; timed_out: boolean | null; error: string | null; at: string }[] | null
}

interface TestResult {
  at: string
  ok: boolean
  sent?: number
  devices?: number
  keyMatches?: boolean | null
  error?: string
}
const TEST_KEY = 'depo-push-test'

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

function Switch({ checked, disabled, onChange, label }: { checked: boolean; disabled?: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <>
      <input type="checkbox" role="switch" aria-label={label} checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span
        aria-hidden
        className="relative h-7 w-12 shrink-0 rounded-full bg-line transition peer-checked:bg-accent peer-disabled:opacity-50 peer-focus-visible:ring-3 peer-focus-visible:ring-accent/30 after:absolute after:top-0.5 after:start-0.5 after:size-6 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5 rtl:peer-checked:after:-translate-x-5"
      />
    </>
  )
}

export function NotificationsPage() {
  const { t } = useTranslation()
  const support = pushSupport()
  const settings = useReminderSettings()
  const save = useSaveReminderSettings()
  const [device, setDevice] = useState<DeviceDiagnostics>()
  const [server, setServer] = useState<ServerDiagnostics | null>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const [test, setTest] = useState<TestResult | null>(() => {
    try {
      return JSON.parse(localStorage.getItem(TEST_KEY) ?? 'null')
    } catch {
      return null
    }
  })

  const refresh = useCallback(async () => {
    setDevice(await deviceDiagnostics().catch(() => undefined))
    const { data } = await supabase.rpc('push_diagnostics')
    setServer((data as ServerDiagnostics | null) ?? null)
  }, [])

  useEffect(() => {
    Promise.resolve().then(refresh) // first check after mount (state updates happen asynchronously)
  }, [refresh])

  if (settings.isLoading || !device) return <FullScreenSpinner />
  const s = settings.data ?? DEFAULTS
  const deviceOn = device.subscribed && device.permission === 'granted'

  function explain(e: unknown) {
    const msg = errorMessage(e)
    return msg === 'denied' ? 'notif.denied' : msg === 'no-sw' ? 'notif.noServiceWorker' : msg
  }

  async function run(fn: () => Promise<void>) {
    setBusy(true)
    setError(undefined)
    try {
      await fn()
    } catch (e) {
      setError(explain(e))
    } finally {
      setBusy(false)
      refresh()
    }
  }

  const toggleDevice = (on: boolean) => run(async () => (on ? enablePushOnThisDevice() : disablePushOnThisDevice()))
  const toggleReminders = (on: boolean) =>
    run(async () => {
      if (on && !deviceOn) await enablePushOnThisDevice()
      await save.mutateAsync({ ...s, enabled: on })
    })

  async function sendTest() {
    setError(undefined)
    setBusy(true)
    const { data, error } = await supabase.functions.invoke('send-reminders', { body: { test: true, publicKey: VAPID_PUBLIC_KEY } })
    const result: TestResult = error
      ? { at: new Date().toISOString(), ok: false, error: errorMessage(error) }
      : {
          at: new Date().toISOString(),
          ok: (data?.sent ?? 0) > 0,
          sent: data?.sent,
          devices: data?.devices,
          keyMatches: data?.keyMatches,
          error: data?.errors?.[0] ? `${data.errors[0].status ?? ''} ${data.errors[0].message}`.trim() : undefined,
        }
    setTest(result)
    try {
      localStorage.setItem(TEST_KEY, JSON.stringify(result))
    } catch {
      /* storage blocked */
    }
    setBusy(false)
    refresh()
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
            <Smartphone size={18} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px]">{t('notif.thisDevice')}</span>
            <span className="block text-sm text-muted">{t('notif.thisDeviceHint')}</span>
          </span>
          <Switch checked={deviceOn} disabled={busy || support !== 'ok'} onChange={toggleDevice} label={t('notif.thisDevice')} />
        </label>
        <label className="flex min-h-16 cursor-pointer items-center gap-3 px-4 py-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-fg">
            <BellRing size={18} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px]">{t('notif.debtReminders')}</span>
            <span className="block text-sm text-muted">{t('notif.onlyWhenOwing')}</span>
          </span>
          <Switch checked={s.enabled} disabled={busy || support !== 'ok'} onChange={toggleReminders} label={t('notif.debtReminders')} />
        </label>
      </ListSection>

      {s.enabled && (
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
      )}

      <Button variant="secondary" onClick={sendTest} disabled={!deviceOn} loading={busy} className="w-full">
        {t('notif.sendTest')}
      </Button>

      <Diagnostics device={device} server={server} test={test} onRefresh={refresh} />

      <p className="flex gap-2 px-1 text-xs text-muted">
        <Info size={14} className="mt-0.5 shrink-0" /> {t('notif.howItWorks')}
      </p>
    </div>
  )
}

type Level = 'ok' | 'bad' | 'unknown'

function DiagRow({ label, level, value }: { label: string; level: Level; value: ReactNode }) {
  const Icon = level === 'ok' ? CircleCheck : level === 'bad' ? CircleAlert : CircleHelp
  const cls = level === 'ok' ? 'text-success' : level === 'bad' ? 'text-danger' : 'text-muted'
  return (
    <div className="flex items-start gap-3 px-4 py-2.5">
      <Icon size={18} className={`mt-0.5 shrink-0 ${cls}`} />
      <span className="flex-1 text-[14px]">{label}</span>
      <span className="max-w-[55%] text-end text-[13px] break-words text-muted">{value}</span>
    </div>
  )
}

function Diagnostics({ device, server, test, onRefresh }: { device: DeviceDiagnostics; server: ServerDiagnostics | null | undefined; test: TestResult | null; onRefresh: () => void }) {
  const { t, i18n } = useTranslation()
  const when = (iso: string | null | undefined) => (iso ? `${new Date(iso).toLocaleDateString(i18n.language)} ${formatTime(iso, i18n.language)}` : '—')
  const yes = t('notif.diag.yes')
  const no = t('notif.diag.no')
  const lastCall = server?.recent_calls?.[0]

  return (
    <section>
      <div className="flex items-center justify-between px-1 pb-2">
        <h2 className="flex items-center gap-2 text-[13px] font-semibold text-muted">
          <Stethoscope size={14} /> {t('notif.diag.title')}
        </h2>
        <button type="button" onClick={onRefresh} aria-label={t('notif.diag.refresh')} className="press flex size-8 items-center justify-center rounded-full text-muted hover:bg-raised">
          <RefreshCw size={15} />
        </button>
      </div>
      <div className="glass divide-y divide-line overflow-hidden rounded-[var(--radius-card)]">
        <DiagRow
          label={t('notif.diag.permission')}
          level={device.permission === 'granted' ? 'ok' : device.permission === 'default' ? 'unknown' : 'bad'}
          value={t(`notif.diag.perm.${device.permission}`)}
        />
        <DiagRow
          label={t('notif.diag.serviceWorker')}
          level={device.serviceWorker === 'active' ? 'ok' : device.serviceWorker === 'installing' ? 'unknown' : 'bad'}
          value={t(`notif.diag.sw.${device.serviceWorker}`)}
        />
        <DiagRow label={t('notif.diag.subscribed')} level={device.subscribed ? 'ok' : 'bad'} value={device.subscribed ? yes : no} />
        <DiagRow label={t('notif.diag.saved')} level={device.savedOnServer ? 'ok' : 'bad'} value={device.savedOnServer ? yes : no} />
        {device.keyMatches === false && <DiagRow label={t('notif.diag.key')} level="bad" value={t('notif.diag.keyOld')} />}
        <DiagRow
          label={t('notif.diag.lastTest')}
          level={!test ? 'unknown' : test.ok ? 'ok' : 'bad'}
          value={
            !test
              ? t('notif.diag.never')
              : test.ok
                ? `${t('notif.diag.delivered', { sent: test.sent ?? 0, devices: test.devices ?? 0 })} · ${when(test.at)}`
                : `${test.error ?? t('notif.testNoDevice')} · ${when(test.at)}`
          }
        />
        {test?.keyMatches === false && <DiagRow label={t('notif.diag.serverKey')} level="bad" value={t('notif.diag.serverKeyMismatch')} />}
        <DiagRow
          label={t('notif.diag.lastDelivered')}
          level={device.lastError ? 'bad' : device.lastSuccessAt ? 'ok' : 'unknown'}
          value={device.lastError ?? when(device.lastSuccessAt)}
        />
        <DiagRow
          label={t('notif.diag.cron')}
          level={server?.cron_job ? (server.cron_last_run?.status === 'failed' ? 'bad' : 'ok') : server?.cron_job === false ? 'bad' : 'unknown'}
          value={server?.cron_job ? `${server.cron_last_run?.status ?? '—'} · ${when(server.cron_last_run?.at)}` : server?.cron_job === false ? no : '—'}
        />
        <DiagRow
          label={t('notif.diag.secret')}
          level={server?.vault_secret ? 'ok' : server?.vault_secret === false ? 'bad' : 'unknown'}
          value={server?.vault_secret ? yes : server?.vault_secret === false ? no : '—'}
        />
        <DiagRow
          label={t('notif.diag.lastCall')}
          level={!lastCall ? 'unknown' : lastCall.status && lastCall.status < 300 ? 'ok' : 'bad'}
          value={lastCall ? `${lastCall.status ?? (lastCall.timed_out ? 'timeout' : lastCall.error ?? '?')} · ${when(lastCall.at)}` : '—'}
        />
      </div>
    </section>
  )
}
