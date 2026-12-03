import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, type LucideIcon } from 'lucide-react'

export function ListSection({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section>
      {title && <h2 className="px-1 pb-2 text-[13px] font-medium text-muted">{title}</h2>}
      <div className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-line bg-card shadow-card">{children}</div>
    </section>
  )
}

interface RowProps {
  icon?: LucideIcon
  label: string
  value?: ReactNode
  to?: string
  onClick?: () => void
  danger?: boolean
  disabled?: boolean
  trailing?: ReactNode
}

/** One tappable settings row: icon, label, optional value, and a chevron when it opens a page. */
export function ListRow({ icon: Icon, label, value, to, onClick, danger, disabled, trailing }: RowProps) {
  const body = (
    <>
      {Icon && (
        <span
          className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${
            danger ? 'bg-danger/10 text-danger' : 'bg-accent-soft text-accent-fg'
          }`}
        >
          <Icon size={18} strokeWidth={1.75} />
        </span>
      )}
      <span className={`flex-1 text-start text-[15px] ${danger ? 'text-danger' : ''}`}>{label}</span>
      {value && <span className="truncate text-sm text-muted">{value}</span>}
      {trailing}
      {to && <ChevronRight size={18} className="shrink-0 text-muted rtl:rotate-180" />}
    </>
  )
  const cls = `flex min-h-14 w-full items-center gap-3 px-4 py-2.5 transition-colors duration-150 ${
    disabled ? 'opacity-50' : 'hover:bg-raised active:bg-raised'
  }`

  if (to && !disabled)
    return (
      <Link to={to} className={cls}>
        {body}
      </Link>
    )
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={cls}>
      {body}
    </button>
  )
}
