// Config invariants of the exported better-auth instance (spec 1.2 matrix
// row "Auth config invariants"): asserted against the plain exported config —
// no database, no network. Importing the module must stay DB-quiet by design
// (lazy singleton in core/db.ts), which is also what keeps `pnpm build` green
// with no database reachable.
import { describe, expect, it } from 'vitest'
import type { BetterAuthOptions } from 'better-auth'
import {
  auth,
  authConfig,
  handler,
  SESSION_EXPIRES_IN_SECONDS,
  SIGN_IN_MAX_ATTEMPTS,
  SIGN_IN_WINDOW_SECONDS,
  STAFF_ROLE,
} from './index.ts'
import { env } from '../env.ts'

describe('auth config invariants (AD-9, FR-1)', () => {
  it('session expires after 12 hours', () => {
    expect(SESSION_EXPIRES_IN_SECONDS).toBe(60 * 60 * 12)
    expect(authConfig.session?.expiresIn).toBe(43_200)
  })

  it('rate limit is enabled with sign-in capped at 5 per 10 minutes (in-memory)', () => {
    expect(authConfig.rateLimit?.enabled).toBe(true)
    expect(authConfig.rateLimit?.storage).toBe('memory')
    const rule = authConfig.rateLimit?.customRules?.['/sign-in/email']
    expect(rule).toEqual({ window: SIGN_IN_WINDOW_SECONDS, max: SIGN_IN_MAX_ATTEMPTS })
    expect(SIGN_IN_WINDOW_SECONDS).toBe(600)
    expect(SIGN_IN_MAX_ATTEMPTS).toBe(5)
  })

  it('email+password is on and no social providers exist', () => {
    expect(authConfig.emailAndPassword?.enabled).toBe(true)
    // Viewed as the full options type so absent-but-relevant keys are visible.
    const options: BetterAuthOptions = authConfig
    expect(options.socialProviders ?? {}).toEqual({})
    // No plugin surface of any kind except the Next cookie bridge — nothing
    // that could add another sign-in method.
    const pluginIds = (authConfig.plugins ?? []).map((plugin) => plugin.id)
    expect(pluginIds).toEqual(['next-cookies'])
    // v1 has no public registration and no forgot-password email flow: these
    // paths are blocked on the HTTP handler surface (better-auth enforces
    // disabledPaths in the router's onRequest — the in-process auth.api stays
    // callable, which the seed CLI depends on; AD-10 trajectory).
    expect(authConfig.disabledPaths).toContain('/sign-up/email')
    expect(authConfig.disabledPaths).toContain('/request-password-reset')
    expect(authConfig.disabledPaths).toContain('/forget-password')
    expect(authConfig.disabledPaths).toContain('/reset-password')
  })

  it('keeps better-auth default scrypt hashing (logged PRD deviation)', () => {
    // Scrypt is better-auth's default hash/verify; custom hooks live on
    // emailAndPassword.hash/.verify — neither is configured, so scrypt stays
    // in force (AD-9, logged deviation from PRD §4.1's "bcrypt/argon2").
    expect('hash' in authConfig.emailAndPassword).toBe(false)
    expect('verify' in authConfig.emailAndPassword).toBe(false)
  })

  it("user.role defaults to the constant 'staff' and is not client-settable", () => {
    const role = authConfig.user?.additionalFields?.role
    expect(role).toBeDefined()
    expect(role?.type).toBe('string')
    expect(role?.defaultValue).toBe(STAFF_ROLE)
    expect(STAFF_ROLE).toBe('staff')
    expect(role?.input).toBe(false)
  })

  it('baseURL and secret come from env, never hardcoded', () => {
    expect(authConfig.baseURL).toBe(env.AUTH_URL)
    expect(authConfig.secret).toBe(env.BETTER_AUTH_SECRET)
  })

  it('exports the auth instance and its handler (for Story 1.3)', () => {
    expect(typeof auth.api.signInEmail).toBe('function')
    expect(typeof auth.api.signUpEmail).toBe('function')
    expect(typeof handler).toBe('function')
    // `auth.options` is the same object passed in — the config above is the
    // config in force.
    expect(auth.options).toBe(authConfig)
  })
})
