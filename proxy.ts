// Story 1.3 — the global auth guard (AD-10 / NFR-S1: zero public surface,
// structurally enforced). Thin shell on purpose: every policy decision
// (allowlist, path classification, session validation, redirect/pass) lives
// in src/core/auth/guard.ts, where the full matrix is unit-tested. This file
// only wires the pieces and holds the matcher.
//
// Matcher: INLINE LITERAL — never an imported or computed value. Next 16's
// build-time matcher analysis ignores non-constant values (proxy.md: "Dynamic
// values such as variables will be ignored"), so a composed matcher would
// silently drop the static exclusions, redirect CSS/JS, and leave the e2e
// crawl falsely green. The exclusions are exactly the static assets of the
// AD-10 allowlist — and segment-anchored to mirror guard.ts's classification
// EXACTLY: `_next/static/` and `_next/image/` only as '/'-terminated
// prefixes, `favicon.ico` only exact ($). Bare prefixes would skip the proxy
// for lookalike shapes the guard protects (`/favicon.ico/x`,
// `/_next/staticXYZ`) — false confidence at the HTTP layer and a trap for any
// future route under those prefixes; the e2e probes pin both shapes. NOT
// `/api` wholesale either (the crawl pins `/api/*` stays guarded with its own
// probe; Story 9.3's backup route takes its allowlist entry then). No
// prefetch/RSC exclusion: a guard that skipped prefetches could let a cached
// RSC payload render for an expired session with no re-check (cost recorded
// in the spec's Design Notes; hardening is 9.4's scope).
import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { classifyPath, decide, requireSession } from '@/core/auth/guard.ts'

export default async function proxy(request: NextRequest) {
  const classification = classifyPath(request.nextUrl.pathname)
  // Public paths pass with OR without a session (an authenticated visit to
  // /login renders the form — no /dashboard redirect; four-quadrant pin in
  // guard.test.ts), so only guarded paths pay for the session lookup.
  const hasSession = classification === 'protected' ? await requireSession(request) : false
  if (decide(classification, hasSession) === 'redirect') {
    // Pinned shape: protected content never renders ahead of the redirect.
    return NextResponse.redirect(new URL('/login', request.nextUrl))
  }
  return NextResponse.next()
}

export const config = {
  matcher: ['/((?!_next/static/|_next/image/|favicon\\.ico$).*)'],
}
