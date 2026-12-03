import { useEffect, useState, type ReactNode } from 'react'

// The sweep plays once per app session (first time Home shows a real balance).
// Coming back to Home later shows the calm, finished type.
let playedThisSession = false

interface Props {
  children: ReactNode
  className?: string
  dir?: 'ltr' | 'rtl' | 'auto'
}

/**
 * Signature headline: solid, readable text + an aria-hidden copy clipped to a narrow
 * diagonal band of light that glides across once (see .sweep* in index.css).
 * Readable from the first frame; reduced-motion users get the static version immediately.
 */
export function SweepHeadline({ children, className = '', dir }: Props) {
  const [done] = useState(() => playedThisSession)
  useEffect(() => {
    playedThisSession = true
  }, [])

  return (
    <h1 className={`sweep ${done ? 'sweep--done' : ''} ${className}`} dir={dir}>
      <span className="sweep-base">{children}</span>
      <span className="sweep-shine" aria-hidden="true">
        {children}
      </span>
    </h1>
  )
}
