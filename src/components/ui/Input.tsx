import { useId, type InputHTMLAttributes, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

interface Props extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  /** A translation key (e.g. "errors.email") or a plain message. */
  error?: string
  leading?: ReactNode
}

export function Input({ label, error, leading, className = '', ...props }: Props) {
  const id = useId()
  const { t } = useTranslation()
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-muted">
        {label}
      </label>
      <div
        className={`flex h-12 items-center rounded-xl border bg-card px-3.5 transition focus-within:border-accent focus-within:ring-3 focus-within:ring-accent/15 ${
          error ? 'border-red-500' : 'border-line'
        }`}
      >
        {leading && <span className="me-1 text-muted">{leading}</span>}
        <input
          id={id}
          aria-invalid={!!error}
          className="h-full w-full bg-transparent text-[15px] outline-none placeholder:text-muted/70"
          {...props}
        />
      </div>
      {error && <p className="mt-1.5 text-sm text-red-600 dark:text-red-400">{t(error)}</p>}
    </div>
  )
}
