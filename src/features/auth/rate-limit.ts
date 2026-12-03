// Sign-in attempt cap for the Server Action path (FR-1 / NFR-S1): 5 attempts
// per 10 minutes, keyed by email+client IP, in-memory store — the exact cap
// the better-auth config pins (src/core/auth/index.ts).
//
// Honest guarantee: this is a PER WARM SERVER INSTANCE cap. Buckets live in
// this module's Map, so counters reset on every cold start and each instance
// keeps its own. Acceptable for single-instance v1 (same posture as
// better-auth's own memory store); shared storage is deferred work.
//
// Why this exists next to the better-auth rateLimit config: better-auth 1.7
// enforces its limiter inside the HTTP handler (auth.handler), keyed by
// IP+path. v1's sign-in goes through a Server Action calling auth.api
// directly (AD-3: no API routes), so without this the configured cap would
// never bind on the real login path. Same numbers, enforced where the
// attempts actually arrive — and keyed by email+IP as the spec pins.

export const SIGN_IN_WINDOW_MS = 10 * 60 * 1000
export const SIGN_IN_MAX_ATTEMPTS = 5

// Guard against unbounded growth from rotating email/IP keys: whenever the
// store reaches this size, expired buckets are swept — and if a fresh-key
// flood leaves it at/over the cap anyway, the oldest-window buckets are
// evicted until it is under. Hard bound regardless of traffic shape.
const PRUNE_THRESHOLD = 10_000

type Bucket = { count: number; windowStart: number }

const attempts = new Map<string, Bucket>()

function prune(now: number): void {
  if (attempts.size < PRUNE_THRESHOLD) return
  for (const [key, bucket] of attempts) {
    if (now - bucket.windowStart >= SIGN_IN_WINDOW_MS) attempts.delete(key)
  }
  if (attempts.size < PRUNE_THRESHOLD) return
  // All keys still fresh (flood): evict oldest-window-first until under.
  const oldestFirst = [...attempts].sort((a, b) => a[1].windowStart - b[1].windowStart)
  for (const [key] of oldestFirst) {
    if (attempts.size < PRUNE_THRESHOLD) break
    attempts.delete(key)
  }
}

/**
 * Builds the bucket key from the request's raw client-IP token and the email.
 * The IP token is sanitized to [0-9a-fA-F:.] — everything else stripped — so
 * a forged header value can never inject the `|` separator and collide with
 * (or squat on) another client's bucket. An IP that sanitizes to nothing
 * shares the deliberate 'unknown-ip' bucket (actions.ts explains why
 * fail-closed was rejected). The email is lowercased so casing can never
 * fork a bucket.
 */
export function signInAttemptKey(rawIp: string | undefined, email: string): string {
  const ip = (rawIp ?? '').replace(/[^0-9a-fA-F:.]/g, '') || 'unknown-ip'
  return `${ip}|${email.toLowerCase()}`
}

/**
 * Records one sign-in attempt for `key` and reports whether it is within the
 * cap. `now` is injectable for deterministic tests.
 */
export function consumeSignInAttempt(
  key: string,
  now: number = Date.now(),
): { allowed: boolean; retryAfterMs: number } {
  prune(now)
  const bucket = attempts.get(key)
  if (!bucket || now - bucket.windowStart >= SIGN_IN_WINDOW_MS) {
    attempts.set(key, { count: 1, windowStart: now })
    return { allowed: true, retryAfterMs: 0 }
  }
  if (bucket.count >= SIGN_IN_MAX_ATTEMPTS) {
    return { allowed: false, retryAfterMs: bucket.windowStart + SIGN_IN_WINDOW_MS - now }
  }
  bucket.count += 1
  return { allowed: true, retryAfterMs: 0 }
}

/**
 * Clears one key's bucket. Called after a SUCCESSFUL sign-in: success is
 * proof of legitimacy, so the account holder is never throttled by their own
 * earlier typos — the cap targets credential stuffing, not the owner.
 */
export function clearSignInAttempts(key: string): void {
  attempts.delete(key)
}

/** Test seam: clears all buckets. Never call from app code. */
export function resetSignInAttempts(): void {
  attempts.clear()
}

/** Test seam: current bucket count (bounded-growth proofs). */
export function attemptStoreSize(): number {
  return attempts.size
}
