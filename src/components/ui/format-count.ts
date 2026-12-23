// Story 2.3 — the thousands separator, moved here from features/people/queries
// (Story 2.1) so the tags board can render the same honest count without a
// cross-feature import (the features/tags ↔ features/people zone wall). The
// initials.ts precedent: shared pure presentation helpers live in
// components/ui; features/people/queries re-exports this so its importers and
// pins keep working untouched.
//
// Hand-rolled on purpose: `.toLocaleString()` and `Intl.NumberFormat` are
// lint-banned repo-wide outside tests (Story 1.7's locale ban), and counts
// ("2,384", the handoff's header pattern) must not drift into a
// locale-dependent renderer. Groups of three from the right, comma-joined.
export function formatCount(value: number): string {
  const sign = value < 0 ? '-' : ''
  const digits = Math.trunc(Math.abs(value)).toString()
  const groups: string[] = []
  for (let end = digits.length; end > 0; end -= 3) {
    groups.unshift(digits.slice(Math.max(0, end - 3), end))
  }
  return sign + groups.join(',')
}
