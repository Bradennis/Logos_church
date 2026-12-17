// Story 1.3 — the guard's policy layer (AD-10 / NFR-S1: "staff-only, zero
// public surface"). Everything here is pure or DB-free by design so the full
// decision matrix is unit-testable (guard.test.ts) and the root proxy.ts stays
// a thin shell. The matcher-side static-asset exclusions live in proxy.ts as
// an INLINE literal — Next 16's build-time matcher analysis ignores non-
// constant values, so an imported matcher would silently disable them.
// The allowlist constants below are the policy pin that adversarial review
// U-3 snapshots (reviews/review-adversarial.md).
import { auth } from './index.ts'

/**
 * The page-level public allowlist (AD-10 / Story 1.3 AC): exactly the sign-in
 * page. U-3 pins this constant against an enumerated fixture — any addition
 * is a deliberate, reviewed allowlist decision, never a side effect (metadata
 * routes default to GUARDED if ever added; no sign-out entry exists in v1 —
 * an Action-based sign-out POSTs to the guarded page URL, and no story's AC
 * ships a standalone sign-out route yet).
 */
export const PUBLIC_PATHS: readonly string[] = Object.freeze(['/login'])

/**
 * Static-asset allowlist — the second half of AD-10's "exactly /login + static
 * assets". Mirrored by proxy.ts's inline matcher literal (the two must agree;
 * the e2e crawl pins the matcher's real behavior with a real-asset probe).
 * Entries ending in '/' are prefixes; the rest match exactly.
 */
export const STATIC_ASSET_PATHS: readonly string[] = Object.freeze([
  '/_next/static/',
  '/_next/image/',
  '/favicon.ico',
])

export type PathClassification = 'public' | 'protected'

export type GuardDecision = 'pass' | 'redirect'

/**
 * Normalizes a pathname for classification. Deliberately minimal:
 * - trailing slashes normalize (except root), so `/login/` == `/login`;
 * - NEVER percent-decode: `/log%69n` must not become `/login` (a decoding
 *   normalizer would widen the allowlist);
 * - NEVER collapse a leading `//`: `//login` must not become `/login`
 *   (protocol-relative shapes stay guarded);
 * - NEVER case-fold: `/LOGIN` is not `/login` (case-sensitive exact match).
 */
function normalizePathname(pathname: string): string {
  let normalized = pathname
  while (normalized.length > 1 && normalized.endsWith('/')) {
    normalized = normalized.slice(0, -1)
  }
  return normalized
}

function isPublicPath(normalized: string): boolean {
  if (PUBLIC_PATHS.includes(normalized)) return true
  return STATIC_ASSET_PATHS.some((asset) => {
    const base = asset.endsWith('/') ? asset.slice(0, -1) : asset
    if (normalized === base) return true
    // Subpath matching applies only to prefix-style entries (trailing '/' in
    // the source); exact-path assets like /favicon.ico match exactly, so
    // /favicon.ico/x stays guarded.
    return asset.endsWith('/') && normalized.startsWith(`${base}/`)
  })
}

/**
 * Classifies a request pathname as public or protected. Unknown paths,
 * subpaths of public pages (`/login/x`), and `/api/*` are all protected —
 * the proxy runs before route resolution, so even a 404-worthy path is
 * guarded before it 404s.
 */
export function classifyPath(pathname: string): PathClassification {
  return isPublicPath(normalizePathname(pathname)) ? 'public' : 'protected'
}

/**
 * The pure redirect/pass decision — all four quadrants are unit-pinned in
 * guard.test.ts. The load-bearing one: authenticated + public (`/login`) →
 * pass — the sign-in form renders for a signed-in user; there is NO redirect
 * to `/dashboard` (spec Never rule; the official authentication.md example
 * does exactly that — cite for mechanics only, never copy its behavior).
 */
export function decide(classification: PathClassification, hasSession: boolean): GuardDecision {
  if (classification === 'public') return 'pass'
  return hasSession ? 'pass' : 'redirect'
}

// First-throw-per-process dedupe: persistent misconfiguration (rotated
// BETTER_AUTH_SECRET, unreachable DB) leaves exactly ONE operator signal
// instead of a per-request log storm (spec E10).
let sessionValidationLogged = false

/**
 * Validates the request's session through better-auth's in-process API —
 * never the HTTP handler (AD-3: `auth.handler` stays unmounted permanently),
 * never hardcoded cookie names (better-auth owns the dev/prod `__Secure-`/
 * `__Host-` prefix business; the guard forwards headers untouched).
 *
 * Fail-CLOSED: a cookie that fails validation (DB unreachable mid-session,
 * server-side expiry, revocation) is unauthenticated → the proxy redirects to
 * `/login`. A broken lock never becomes an open door — the deliberate contrast
 * with the sign-in rate limiter's documented fail-open (rate-limit.ts).
 *
 * DB-free when no session cookie is present: better-auth's verified internal
 * (session.mjs L49 — no cookie token → null before any adapter call;
 * `cookieCache` off by default). The e2e suite pins this empirically by
 * passing with `MONGODB_URI` unreachable.
 */
export async function requireSession(request: Request): Promise<boolean> {
  try {
    const session = await auth.api.getSession({ headers: request.headers })
    // Deliberately loose inequality: fail closed on BOTH null and undefined —
    // a getSession resolving undefined (dependency contract drift) must never
    // pass the guard (frozen fail-closed rule).
    return session != null
  } catch (error) {
    if (!sessionValidationLogged) {
      sessionValidationLogged = true
      // Operator-safe breadcrumb (1.2 style): error NAME only — never the
      // library's message, never cookie values or credentials.
      console.error(
        JSON.stringify({
          level: 'error',
          event: 'guard_session_validation_failed',
          kind: error instanceof Error ? error.name : 'unknown',
        }),
      )
    }
    return false
  }
}

/** Test seam: clears the first-throw log dedupe. Never call from app code. */
export function resetSessionValidationLog(): void {
  sessionValidationLogged = false
}
