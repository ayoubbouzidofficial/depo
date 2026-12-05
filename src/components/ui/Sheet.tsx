import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, m } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import { Button } from './Button'

const spring = { type: 'spring', stiffness: 380, damping: 38, mass: 1 } as const

interface SheetProps {
  open: boolean
  onClose: () => void
  children: ReactNode
  label?: string
}

/** Bottom sheet that slides up with a spring (iOS-like). Tap the dimmed backdrop or press Esc to close. */
export function Sheet({ open, onClose, children, label }: SheetProps) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true" aria-label={label}>
          <m.div
            className="absolute inset-0 bg-black/40"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            onClick={onClose}
          />
          <m.div
            className="glass relative mx-2 mb-[max(0.5rem,env(safe-area-inset-bottom))] w-full max-w-lg rounded-[1.75rem] p-4 pt-2"
            initial={{ y: '110%' }}
            animate={{ y: 0 }}
            exit={{ y: '110%' }}
            transition={spring}
          >
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-muted/30" aria-hidden />
            {children}
          </m.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

interface ConfirmProps {
  open: boolean
  title: string
  message?: string
  confirmLabel: string
  danger?: boolean
  loading?: boolean
  error?: ReactNode
  onConfirm: () => void
  onCancel: () => void
}

/** A simple "Are you sure?" sheet with Cancel / Confirm. */
export function ConfirmDialog({ open, title, message, confirmLabel, danger, loading, error, onConfirm, onCancel }: ConfirmProps) {
  const { t } = useTranslation()
  return (
    <Sheet open={open} onClose={onCancel} label={title}>
      <div className="px-2 pb-2 text-center">
        <h2 className="text-lg font-semibold">{title}</h2>
        {message && <p className="mt-1.5 text-[15px] text-muted">{message}</p>}
        {error && <div className="mt-3 text-start">{error}</div>}
        <div className="mt-5 grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={onCancel} disabled={loading}>
            {t('common.cancel')}
          </Button>
          <Button
            onClick={onConfirm}
            loading={loading}
            className={danger ? 'bg-danger! text-white!' : ''}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Sheet>
  )
}
