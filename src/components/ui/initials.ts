// Story 1.4 — the shell avatar's initials, pure so the layout's best-effort
// session read can be unit-pinned (spec 1.4 I/O matrix: name → email
// local-part → neutral). Decorative only: never an auth signal — 1.3's guard
// in proxy.ts remains the sole gate.
export type SessionUserForInitials = {
  name?: string | null
  email?: string | null
}

/**
 * Code-point-safe first character: Array.from splits astral planes (emoji)
 * into whole code points, so charAt(0)'s lone-surrogate hazard never fires.
 */
function firstChar(token: string | undefined): string {
  return Array.from(token ?? '')[0] ?? ''
}

/** First + last token's first letters, uppercased (two letters max). */
function initialsFrom(tokens: string[]): string | null {
  const first = firstChar(tokens[0])
  if (!first) return null
  const last = tokens.length > 1 ? firstChar(tokens[tokens.length - 1]) : ''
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
  // split() always yields at least one element, so no fallback is needed.
  const localPart = (user.email ?? '').split('@')[0]
  return initialsFrom(splitTokens(localPart, /[^A-Za-z0-9]+/))
}
