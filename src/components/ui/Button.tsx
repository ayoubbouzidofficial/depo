import type { ButtonHTMLAttributes } from 'react'
import { LoaderCircle } from 'lucide-react'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'

const styles: Record<Variant, string> = {
  // Violet = the one thing to do next on a screen
  primary: 'bg-accent text-on-accent shadow-[0_1px_0_rgb(255_255_255/0.12)_inset] hover:brightness-110',
  secondary: 'border border-line bg-card text-ink shadow-card hover:bg-raised',
  ghost: 'text-accent-fg hover:bg-accent-soft',
  danger: 'border border-line bg-card text-danger shadow-card hover:bg-danger/5',
}

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  loading?: boolean
}

/** Buttons: medium weight, 48px tall (comfortable touch target), quick press feedback. */
export function Button({ variant = 'primary', loading, disabled, className = '', children, ...props }: Props) {
  return (
    <button
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`inline-flex h-12 select-none items-center justify-center gap-2 rounded-[var(--radius-control)] px-5 text-[15px] font-medium transition-[transform,filter,background-color,opacity] duration-150 ease-out active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 ${styles[variant]} ${className}`}
      {...props}
    >
      {loading && <LoaderCircle size={18} strokeWidth={2} className="animate-spin" />}
      {children}
    </button>
  )
}
