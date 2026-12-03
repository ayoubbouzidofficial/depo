import type { HTMLAttributes } from 'react'

/** A surface that groups related content: fine border, soft daylight shadow (none in dark). */
export function Card({ className = '', ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`rounded-[var(--radius-card)] border border-line bg-card p-5 shadow-card ${className}`} {...props} />
}
