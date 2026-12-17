// Story 1.4 — the admin shell nav's data and pure active-state matcher.
// React-free and class-free on purpose: nav.test.ts pins the item order and
// the matcher without a client runtime; the visual layer lives in top-nav.tsx.
// Order is the handoff PNG's (design-handoff/screens/screen-dashboard.png),
// which root AGENTS.md makes the frozen ground truth — NOT epics.md's prose
// order (spec 1.4 Design Notes tie-break).
export type NavItem = {
  readonly label: string
  readonly href: string
}

/** The 8 admin nav items, handoff order, left to right in the top bar. */
export const NAV_ITEMS: readonly NavItem[] = Object.freeze([
  { label: 'Dashboard', href: '/dashboard' },
  { label: 'People', href: '/people' },
  { label: 'Tags', href: '/tags' },
  { label: 'Groups', href: '/groups' },
  { label: 'Events', href: '/events' },
  { label: 'Contributions', href: '/contributions' },
  { label: 'Follow-Ups', href: '/follow-ups' },
  { label: 'Forms', href: '/forms' },
])

function stripTrailingSlash(path: string): string {
  return path.length > 1 ? path.replace(/\/+$/, '') : path
}

/**
 * Segment-prefix active test (spec 1.4 I/O matrix): exact match, or the
 * pathname continuing under the item's segment — `/people/123` activates
 * `/people` once that Epic 2 route lands. Case-sensitive (presentation, not
 * policy: `/People` must NOT light the item) and trailing-slash tolerant.
 */
export function isActive(pathname: string, href: string): boolean {
  const current = stripTrailingSlash(pathname)
  const target = stripTrailingSlash(href)
  if (current === target) return true
  return current.startsWith(`${target}/`)
}
