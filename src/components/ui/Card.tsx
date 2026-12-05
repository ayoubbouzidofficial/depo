import type { HTMLAttributes } from 'react'

/** A surface that groups related content: fine border, soft daylight shadow (none in dark). */
export function Card({ className = '', ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`glass rounded-[var(--radius-card)] p-5 ${className}`} {...props} />
}
