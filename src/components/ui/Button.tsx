import type { ButtonHTMLAttributes } from 'react'
import { LoaderCircle } from 'lucide-react'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'

const styles: Record<Variant, string> = {
  primary: 'bg-accent text-white hover:brightness-105',
  secondary: 'bg-card border border-line text-ink hover:bg-bg',
  ghost: 'text-accent hover:bg-accent-soft',
  danger: 'bg-card border border-line text-red-600 dark:text-red-400 hover:bg-bg',
}

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  loading?: boolean
}

export function Button({ variant = 'primary', loading, disabled, className = '', children, ...props }: Props) {
  return (
    <button
      disabled={disabled || loading}
      className={`inline-flex h-12 items-center justify-center gap-2 rounded-xl px-5 text-[15px] font-medium transition active:scale-[0.98] disabled:pointer-events-none disabled:opacity-60 ${styles[variant]} ${className}`}
      {...props}
    >
      {loading && <LoaderCircle size={18} className="animate-spin" />}
      {children}
    </button>
  )
}
