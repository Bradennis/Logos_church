// Story 1.4 — the shell avatar's initials, pure so the layout's best-effort
// session read can be unit-pinned (spec 1.4 I/O matrix: name → email
// local-part → neutral). Decorative only: never an auth signal — 1.3's guard
// in proxy.ts remains the sole gate.
export type SessionUserForInitials = {
  name?: string | null
  email?: string | null
}

/** First + last token's first letters, uppercased (two letters max). */
function initialsFrom(tokens: string[]): string | null {
  const first = tokens[0]?.charAt(0)
  if (!first) return null
  const last = tokens.length > 1 ? (tokens[tokens.length - 1]?.charAt(0) ?? '') : ''
  return (first + last).toUpperCase()
}

function splitTokens(source: string, separator: RegExp): string[] {
  return source.split(separator).filter((token) => token.length > 0)
}

/**
 * Derives the avatar initials: the user's name first ("Pastor Awuah" → "PA"),
 * falling back to the email local-part ("p.kwarteng@church.org" → "PK"), and
 * to null — the neutral placeholder avatar — when neither yields letters.
 */
export function sessionInitials(
  user: SessionUserForInitials | null | undefined,
): string | null {
  if (!user) return null
  const fromName = initialsFrom(splitTokens(user.name?.trim() ?? '', /\s+/))
  if (fromName) return fromName
  const localPart = (user.email ?? '').split('@')[0] ?? ''
  return initialsFrom(splitTokens(localPart, /[^A-Za-z0-9]+/))
}
