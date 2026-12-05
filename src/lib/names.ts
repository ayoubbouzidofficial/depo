/** First word of the full name, or the username. */
export function firstNameOf(profile?: { full_name?: string | null; username?: string } | null) {
  return profile?.full_name?.trim().split(/\s+/)[0] || profile?.username || ''
}
