/** Toggles an id in a Set (returns a new Set so React re-renders). */
export function toggleInSet(set: Set<string>, id: string) {
  const next = new Set(set)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  return next
}
