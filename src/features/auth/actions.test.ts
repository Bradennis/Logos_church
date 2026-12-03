// Sign-in action tests (spec 1.2 matrix rows "Any credential failure" and
// "Missing/malformed fields"). The auth API is stub-injected via vi.mock —
// no database, no network, no Next runtime.
import { APIError } from 'better-auth'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  signInEmail: vi.fn(),
  redirect: vi.fn(),
  // Mutable holder so individual tests steer the request headers the action
  // reads through next/headers.
  requestHeaders: new Headers({ 'x-forwarded-for': '203.0.113.7' }),
}))

// Same specifier actions.ts uses; vitest resolves both to src/core/auth, so
// this factory replaces the real better-auth instance.
vi.mock('../../core/auth', () => ({
  auth: { api: { signInEmail: mocks.signInEmail } },
  handler: vi.fn(),
}))

vi.mock('next/navigation', () => ({
  redirect: mocks.redirect,
}))

vi.mock('next/headers', () => ({
  headers: async () => mocks.requestHeaders,
}))

const { signInAction } = await import('./actions')
const { resetSignInAttempts, SIGN_IN_MAX_ATTEMPTS } = await import('./rate-limit')

const RATE_LIMITED = {
  ok: false,
  error: { code: 'RATE_LIMITED', message: 'Too many attempts, try again later' },
} as const

function formWith(fields: Record<string, string>): FormData {
  const formData = new FormData()
  for (const [key, value] of Object.entries(fields)) formData.append(key, value)
  return formData
}

const VALID = { email: 'ama@logo.church', password: 'worshipsong1' }

const GENERIC = {
  ok: false,
  error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' },
} as const

beforeEach(() => {
  vi.clearAllMocks()
  vi.restoreAllMocks()
  resetSignInAttempts()
  mocks.requestHeaders = new Headers({ 'x-forwarded-for': '203.0.113.7' })
})

describe('credential failures collapse to one generic message (FR-1)', () => {
  it('unknown email → generic INVALID_CREDENTIALS', async () => {
    mocks.signInEmail.mockRejectedValue(
      new APIError('UNAUTHORIZED', { message: 'No account found for this email' }),
    )
    const result = await signInAction(null, formWith(VALID))
    expect(result).toEqual(GENERIC)
  })

  it('wrong password → byte-identical result (no enumeration leak)', async () => {
    mocks.signInEmail.mockRejectedValue(
      new APIError('UNAUTHORIZED', { message: 'Invalid email or password' }),
    )
    const wrongPassword = await signInAction(null, formWith(VALID))

    resetSignInAttempts()
    mocks.signInEmail.mockRejectedValue(new APIError('NOT_FOUND', { message: 'User not found' }))
    const unknownEmail = await signInAction(null, formWith(VALID))

    expect(wrongPassword).toEqual(GENERIC)
    expect(unknownEmail).toEqual(GENERIC)
    expect(JSON.stringify(wrongPassword)).toBe(JSON.stringify(unknownEmail))
  })

  it('an unexpected (non-API) error returns the generic message and logs only safe keys', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    mocks.signInEmail.mockRejectedValue(new Error('mongo selection failure: mongodb+srv://user:pw@h'))
    const result = await signInAction(null, formWith(VALID))
    expect(result).toEqual(GENERIC)
    expect(JSON.stringify(result)).toBe(JSON.stringify(GENERIC))
    // Exactly one operator breadcrumb, with exactly the safe keys — and the
    // thrown error's message text (which could carry the URI/credentials)
    // must not appear anywhere in it.
    expect(spy).toHaveBeenCalledTimes(1)
    const logged = String(spy.mock.calls[0]?.[0])
    expect(logged).not.toContain('mongo selection failure')
    expect(logged).not.toContain('mongodb+srv')
    expect(Object.keys(JSON.parse(logged) as Record<string, unknown>).sort()).toEqual([
      'event',
      'kind',
      'level',
      'route',
    ])
  })

  it('a falsy success response is treated as the same generic failure', async () => {
    mocks.signInEmail.mockResolvedValue(null)
    const result = await signInAction(null, formWith(VALID))
    expect(result).toEqual(GENERIC)
    expect(mocks.redirect).not.toHaveBeenCalled()
  })

  it('rate-limited upstream (429) → the allowed "too many attempts" message', async () => {
    mocks.signInEmail.mockRejectedValue(
      new APIError('TOO_MANY_REQUESTS', { message: 'Too many requests. Please try again later.' }),
    )
    const result = await signInAction(null, formWith(VALID))
    expect(result).toEqual(RATE_LIMITED)
  })
})

describe('rate limit: 5 attempts / 10 min keyed by email+IP (NFR-S1)', () => {
  it('the 6th rapid attempt is refused without calling the auth API', async () => {
    mocks.signInEmail.mockRejectedValue(new APIError('UNAUTHORIZED', {}))
    for (let i = 0; i < SIGN_IN_MAX_ATTEMPTS; i++) {
      const result = await signInAction(null, formWith(VALID))
      expect(result).toEqual(GENERIC)
    }
    const blocked = await signInAction(null, formWith(VALID))
    expect(blocked).toEqual(RATE_LIMITED)
    expect(mocks.signInEmail).toHaveBeenCalledTimes(SIGN_IN_MAX_ATTEMPTS)
  })

  it('a different email is its own bucket', async () => {
    mocks.signInEmail.mockRejectedValue(new APIError('UNAUTHORIZED', {}))
    for (let i = 0; i < SIGN_IN_MAX_ATTEMPTS; i++) {
      await signInAction(null, formWith(VALID))
    }
    await signInAction(null, formWith({ ...VALID, email: 'kwame@logo.church' }))
    expect(mocks.signInEmail).toHaveBeenCalledTimes(SIGN_IN_MAX_ATTEMPTS + 1)
  })

  it('a successful sign-in resets the cap (owner typos never throttle the owner)', async () => {
    mocks.signInEmail.mockRejectedValue(new APIError('UNAUTHORIZED', {}))
    // Burn 4 of 5 attempts with typos.
    for (let i = 0; i < SIGN_IN_MAX_ATTEMPTS - 1; i++) {
      expect(await signInAction(null, formWith(VALID))).toEqual(GENERIC)
    }
    // Success on attempt 5.
    mocks.signInEmail.mockResolvedValue({ token: 't', user: { id: 'u1' } })
    await signInAction(null, formWith(VALID))
    // Fresh allowance afterwards: a FULL window's worth of failures again,
    // none refused (without the reset, the 5th failure here would be #6).
    mocks.signInEmail.mockRejectedValue(new APIError('UNAUTHORIZED', {}))
    for (let i = 0; i < SIGN_IN_MAX_ATTEMPTS; i++) {
      expect(await signInAction(null, formWith(VALID))).toEqual(GENERIC)
    }
    expect(mocks.signInEmail).toHaveBeenCalledTimes(2 * SIGN_IN_MAX_ATTEMPTS)
  })

  it('a forged X-Forwarded-For cannot collide into another client’s bucket', async () => {
    mocks.signInEmail.mockRejectedValue(new APIError('UNAUTHORIZED', {}))
    // Victim exhausts their own bucket on a clean IP.
    for (let i = 0; i < SIGN_IN_MAX_ATTEMPTS; i++) {
      await signInAction(null, formWith(VALID))
    }
    expect(await signInAction(null, formWith(VALID))).toEqual(RATE_LIMITED)

    // Attacker sends an IP token carrying the '|' separator and the victim's
    // address. Sanitization strips it to an inert token, so their own attempt
    // proceeds on its own bucket instead of touching the victim's.
    mocks.requestHeaders = new Headers({
      'x-forwarded-for': '203.0.113.7|ama@logo.church',
    })
    const attacker = await signInAction(
      null,
      formWith({ email: 'kwame@logo.church', password: 'worshipsong1' }),
    )
    expect(attacker).not.toEqual(RATE_LIMITED)
    expect(mocks.signInEmail).toHaveBeenCalledTimes(SIGN_IN_MAX_ATTEMPTS + 1)

    // Victim's bucket is untouched: still blocked on the clean key.
    mocks.requestHeaders = new Headers({ 'x-forwarded-for': '203.0.113.7' })
    expect(await signInAction(null, formWith(VALID))).toEqual(RATE_LIMITED)
  })

  it('garbage IP headers all land in the shared unknown-ip bucket', async () => {
    mocks.signInEmail.mockRejectedValue(new APIError('UNAUTHORIZED', {}))
    // Distinct garbage values that sanitize to nothing share one bucket, so
    // the cap binds across header rotation (5 auth calls total).
    mocks.requestHeaders = new Headers({ 'x-forwarded-for': 'xyzzy-not-qq' })
    for (let i = 0; i < 3; i++) await signInAction(null, formWith(VALID))
    mocks.requestHeaders = new Headers({ 'x-forwarded-for': '!!!' })
    for (let i = 0; i < SIGN_IN_MAX_ATTEMPTS - 3; i++) await signInAction(null, formWith(VALID))
    expect(mocks.signInEmail).toHaveBeenCalledTimes(SIGN_IN_MAX_ATTEMPTS)
    mocks.requestHeaders = new Headers({ 'x-forwarded-for': 'qq-xyzzy' })
    expect(await signInAction(null, formWith(VALID))).toEqual(RATE_LIMITED)
  })

  it('x-real-ip is used when x-forwarded-for is absent, and is its own bucket', async () => {
    mocks.signInEmail.mockRejectedValue(new APIError('UNAUTHORIZED', {}))
    mocks.requestHeaders = new Headers({ 'x-real-ip': '198.51.100.4' })
    for (let i = 0; i < SIGN_IN_MAX_ATTEMPTS; i++) await signInAction(null, formWith(VALID))
    expect(await signInAction(null, formWith(VALID))).toEqual(RATE_LIMITED)
    // Same email from the default test IP is unaffected by that bucket.
    mocks.requestHeaders = new Headers({ 'x-forwarded-for': '203.0.113.7' })
    expect(await signInAction(null, formWith(VALID))).toEqual(GENERIC)
  })

  it('headerless traffic resolves to the shared unknown-ip bucket', async () => {
    mocks.signInEmail.mockRejectedValue(new APIError('UNAUTHORIZED', {}))
    mocks.requestHeaders = new Headers()
    for (let i = 0; i < SIGN_IN_MAX_ATTEMPTS; i++) await signInAction(null, formWith(VALID))
    expect(await signInAction(null, formWith(VALID))).toEqual(RATE_LIMITED)
    expect(mocks.signInEmail).toHaveBeenCalledTimes(SIGN_IN_MAX_ATTEMPTS)
  })
})

describe('Zod schema validation, no auth call (AD-14)', () => {
  it('missing fields → per-field errors', async () => {
    const result = await signInAction(null, new FormData())
    expect(result).toEqual({
      ok: false,
      error: { email: 'Email is required.', password: 'Password is required.' },
    })
    expect(mocks.signInEmail).not.toHaveBeenCalled()
  })

  it('malformed email → per-field error', async () => {
    const result = await signInAction(
      null,
      formWith({ email: 'not-an-email', password: 'worshipsong1' }),
    )
    expect(result).toEqual({ ok: false, error: { email: 'Enter a valid email address.' } })
    expect(mocks.signInEmail).not.toHaveBeenCalled()
  })

  it('short password → per-field error', async () => {
    const result = await signInAction(
      null,
      formWith({ email: 'ama@logo.church', password: 'short7' }),
    )
    expect(result).toEqual({ ok: false, error: { password: 'Password must be at least 8 characters.' } })
    expect(mocks.signInEmail).not.toHaveBeenCalled()
  })
})

describe('success path', () => {
  it('signs in server-side with body+headers and redirects to /dashboard', async () => {
    mocks.signInEmail.mockResolvedValue({
      token: 'session-token',
      user: { id: 'user-1', name: 'Ama', email: 'ama@logo.church', role: 'staff' },
    })
    await signInAction(null, formWith(VALID))
    expect(mocks.signInEmail).toHaveBeenCalledTimes(1)
    // Contract pin: credentials travel in `body`, and the request headers are
    // handed to better-auth so it can resolve cookies/IP server-side.
    expect(mocks.signInEmail).toHaveBeenCalledWith({
      body: { email: 'ama@logo.church', password: 'worshipsong1' },
      headers: mocks.requestHeaders,
    })
    expect(mocks.redirect).toHaveBeenCalledWith('/dashboard')
  })
})
