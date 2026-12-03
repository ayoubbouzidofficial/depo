/** Small red counter, e.g. for pending friend requests. Renders nothing when count is 0. */
export function CountBadge({ count, className = '' }: { count: number; className?: string }) {
  if (count <= 0) return null
  return (
    <span
      className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1.5 text-[11px] font-semibold text-white tabular-nums ${className}`}
    >
      {count > 9 ? '9+' : count}
    </span>
  )
}
