// better-auth instance (AD-9): email+password only, no providers, 12h session,
// rate-limited sign-in, flat `role: 'staff'` default. baseURL/secret come from
// env (AUTH_URL / BETTER_AUTH_SECRET); hashing stays on better-auth's verified
// default, scrypt — the logged deviation from PRD §4.1's "bcrypt/argon2".
// Explicit .ts relative imports: the seed CLI loads this module through plain
// Node type-stripping, which requires full specifiers.
import { mongodbAdapter } from '@better-auth/mongo-adapter'
import { betterAuth, type BetterAuthOptions } from 'better-auth'
import { nextCookies } from 'better-auth/next-js'
import { getDb, getMongoClient } from '../db.ts'
import { env } from '../env.ts'

// Config invariants, exported as named constants so the unit test (and every
// later reader) sees the exact numbers FR-1 pins.
export const SESSION_EXPIRES_IN_SECONDS = 60 * 60 * 12 // 12h (FR-1)
export const SIGN_IN_WINDOW_SECONDS = 60 * 10 // 10 min
export const SIGN_IN_MAX_ATTEMPTS = 5 // 5 attempts per window (NFR-S1)
export const STAFF_ROLE = 'staff' // AD-9 flat role

// The plain config object — exported (alongside `auth`) so config invariants
// are asserted against the ground truth without touching the database.
export const authConfig = {
  appName: 'Logos ChM',
  baseURL: env.AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  // Lazy singleton — no connection at import/build time (src/core/db.ts).
  // Passing `client` enables the adapter's transaction path, which Story 1.6's
  // mutate() consumes (Atlas M0 is a replica set: transactions are available).
  database: mongodbAdapter(getDb(), { client: getMongoClient() }),
  // Email + password only; no social providers — ever (AD-9).
  emailAndPassword: { enabled: true },
  session: {
    expiresIn: SESSION_EXPIRES_IN_SECONDS,
  },
  // Config-level cap: sign-in gets 5 attempts / 10 min, in-memory store.
  // Note (logged): this limiter wraps better-auth's HTTP handler and keys by
  // IP+path; the Server Action path calls auth.api directly, so the effective
  // cap for form sign-ins — keyed email+IP as the spec pins — lives in
  // src/features/auth/rate-limit.ts with the same numbers.
  rateLimit: {
    enabled: true,
    storage: 'memory',
    customRules: {
      '/sign-in/email': {
        window: SIGN_IN_WINDOW_SECONDS,
        max: SIGN_IN_MAX_ATTEMPTS,
      },
    },
  },
  // AD-9: flat role, constant default, never client-settable (input: false).
  // A future RBAC (OQ-1) adds fields here, not re-plumbing.
  user: {
    additionalFields: {
      role: {
        type: 'string',
        required: false,
        defaultValue: STAFF_ROLE,
        input: false,
      },
    },
  },
  // Zero public surface (AD-10 trajectory): v1 has no public registration and
  // no forgot-password email flow (no email transport configured). Note the
  // exact scope: disabledPaths gates the HTTP HANDLER surface only (better-auth
  // 1.7.29 enforces it in the router's onRequest) — it does NOT remove the
  // endpoints from the in-process auth.api. That is exactly what the seed CLI
  // depends on: it calls auth.api.signUpEmail in-process.
  disabledPaths: [
    '/sign-up/email',
    '/request-password-reset',
    '/forget-password',
    '/reset-password',
  ],
  // Writes Set-Cookie through next/headers so the Server-Action sign-in works
  // without an app/api route (AD-3 forbids API routes). Must stay the last
  // plugin (better-auth's cookie-plugin ordering guard).
  plugins: [nextCookies()],
} satisfies BetterAuthOptions

export const auth = betterAuth(authConfig)

// The raw fetch handler — PERMANENTLY UNMOUNTED by design (AD-3): the only
// HTTP surface in v1 is Story 9.3's `api/backup` route; there is no
// `app/api/auth/**` route and none will be added (1.2's live-checklist step 6
// — "re-run when 1.3 mounts the handler" — is permanently N/A). The global
// guard validates sessions in-process via `auth.api.getSession`
// (src/core/auth/guard.ts), and sign-out — when a story ships its surface —
// arrives as a Server Action, never as a handler mount.
export const handler = auth.handler
