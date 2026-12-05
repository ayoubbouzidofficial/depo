import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { m } from 'framer-motion'
import { SweepHeadline } from '../../components/ui/SweepHeadline'

interface Props {
  title: string
  subtitle?: string
  children: ReactNode
  footer?: ReactNode
}

export function AuthLayout({ title, subtitle, children, footer }: Props) {
  return (
    <m.div
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 220, damping: 30 }}
      className="mx-auto flex min-h-full max-w-sm flex-col justify-center px-4 py-10"
    >
      <div className="flex flex-col items-center text-center">
        <img src="/logo.svg" alt="Depo" className="size-14 drop-shadow-[0_8px_24px_rgb(98_54_240/0.35)]" />
        <SweepHeadline className="mt-6 text-[32px] leading-tight font-bold tracking-[-0.03em]">{title}</SweepHeadline>
        {subtitle && <p className="mt-1.5 text-muted">{subtitle}</p>}
      </div>
      <div className="glass mt-8 rounded-[1.75rem] p-5">{children}</div>
      {footer && <div className="mt-8 text-center text-sm text-muted">{footer}</div>}
    </m.div>
  )
}

/** Shows a form-level error. `message` may be a translation key or a raw server message. */
export function FormError({ message }: { message?: string }) {
  const { t } = useTranslation()
  if (!message) return null
  return (
    <p role="alert" className="rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">
      {t(message)}
    </p>
  )
}
