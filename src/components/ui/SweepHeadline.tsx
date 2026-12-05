import type { ReactNode } from 'react'

interface Props {
  children: ReactNode
  className?: string
  dir?: 'ltr' | 'rtl' | 'auto'
  as?: 'h1' | 'p'
}

/**
 * Signature headline: solid, readable text + an aria-hidden copy clipped to a narrow
 * diagonal band of light that glides across every ~6 s (see .sweep* in index.css).
 * Readable on every frame; reduced-motion users get the static version.
 */
export function SweepHeadline({ children, className = '', dir, as: Tag = 'h1' }: Props) {
  return (
    <Tag className={`sweep ${className}`} dir={dir}>
      <span className="sweep-base">{children}</span>
      <span className="sweep-shine" aria-hidden="true">
        {children}
      </span>
    </Tag>
  )
}
