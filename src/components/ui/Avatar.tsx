interface Props {
  url?: string | null
  name?: string
  size?: number
  className?: string
}

export function Avatar({ url, name = '', size = 40, className = '' }: Props) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('')

  return (
    <div
      style={{ width: size, height: size, fontSize: size * 0.38 }}
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent-soft font-semibold text-accent-fg ${className}`}
    >
      {url ? <img src={url} alt="" className="size-full object-cover" /> : initials || '?'}
    </div>
  )
}
