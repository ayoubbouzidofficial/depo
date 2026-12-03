import { Avatar } from './Avatar'

interface Person {
  id: string
  full_name: string
  username: string
  avatar_url: string | null
}

/** Overlapping member photos, e.g. on group cards: "(A)(B)(C) +4". */
export function AvatarStack({ people, max = 4, size = 28 }: { people: Person[]; max?: number; size?: number }) {
  const shown = people.slice(0, max)
  const extra = people.length - shown.length
  return (
    <div className="flex items-center">
      {shown.map((p, i) => (
        <Avatar
          key={p.id}
          url={p.avatar_url}
          name={p.full_name || p.username}
          size={size}
          className={`ring-2 ring-card ${i > 0 ? '-ms-2' : ''}`}
        />
      ))}
      {extra > 0 && (
        <span
          style={{ width: size, height: size }}
          className="-ms-2 flex items-center justify-center rounded-full bg-bg text-[11px] font-medium text-muted ring-2 ring-card"
        >
          +{extra}
        </span>
      )}
    </div>
  )
}
