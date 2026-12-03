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
  const errorId = `${id}-error`
  const { t } = useTranslation()
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-muted">
        {label}
      </label>
      <div
        className={`flex h-12 items-center rounded-[var(--radius-control)] border bg-card px-3.5 transition-[border-color,box-shadow] duration-150 focus-within:border-focus focus-within:ring-3 focus-within:ring-focus/20 ${
          error ? 'border-danger' : 'border-line hover:border-muted/40'
        }`}
      >
        {leading && <span className="me-1 text-muted">{leading}</span>}
        <input
          id={id}
          aria-invalid={!!error}
          aria-describedby={error ? errorId : undefined}
          className="h-full w-full bg-transparent text-[15px] outline-none placeholder:text-muted/70 disabled:opacity-50"
          {...props}
        />
      </div>
      {error && (
        <p id={errorId} className="mt-1.5 text-sm text-danger">
          {t(error)}
        </p>
      )}
    </div>
  )
}
