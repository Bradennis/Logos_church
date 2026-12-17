// Story 1.3 — the guard's decision matrix, DB-free (spec Tasks: allowlist
// snapshot fixtures per adversarial U-3 + classification edges + all four
// decision quadrants + requireSession with the auth module mocked). Mirrors
// 1.2's actions.test.ts shape: vi.mock the auth module — no database, no
// network, no Next runtime.
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ getSession: vi.fn() }))

// Same specifier guard.ts uses; vitest resolves both to src/core/auth/index.ts,
// so this factory replaces the real better-auth instance (no adapter, no env
// dependency, no network).
vi.mock('./index.ts', () => ({
  auth: { api: { getSession: mocks.getSession } },
}))

const {
  classifyPath,
  decide,
  requireSession,
  resetSessionValidationLog,
  PUBLIC_PATHS,
  STATIC_ASSET_PATHS,
} = await import('./guard.ts')

describe('allowlist constant — snapshot pin (adversarial U-3)', () => {
  it('PUBLIC_PATHS is exactly the sign-in page', () => {
    expect(PUBLIC_PATHS).toEqual(['/login'])
  })

  it('the static-asset allowlist is exactly _next/static, _next/image, favicon.ico', () => {
    expect(STATIC_ASSET_PATHS).toEqual(['/_next/static/', '/_next/image/', '/favicon.ico'])
  })

  it('both constants are frozen — drift requires editing this pin', () => {
    expect(Object.isFrozen(PUBLIC_PATHS)).toBe(true)
    expect(Object.isFrozen(STATIC_ASSET_PATHS)).toBe(true)
  })
})

describe('classifyPath — normalization edges (spec I/O matrix)', () => {
  it.each<[string, 'public' | 'protected']>([
    ['/login', 'public'],
    ['/login/', 'public'], // trailing slash normalizes
    ['/_next/static/chunks/main-4c3a2b.js', 'public'],
    ['/_next/image', 'public'], // the image optimizer's pathname (query aside)
    ['/favicon.ico', 'public'],
  ])('%s → %s', (pathname, expected) => {
    expect(classifyPath(pathname)).toBe(expected)
  })

  it.each([
    '/', // root is guarded (it redirects to /dashboard once authenticated)
    '/dashboard',
    '/ops',
    '/LOGIN', // case-sensitive: never case-folded
    '/login/x', // nested under the public page → guarded
    '//login', // leading // never collapsed (protocol-relative shape)
    '/log%69n', // never percent-decoded (%69 = 'i' — would widen the allowlist)
    '/nope', // unknown path → guarded (the proxy runs before route resolution)
    '/api/definitely-not-a-route', // /api is NOT excluded wholesale
    '/dashboard/', // trailing slash normalizes to /dashboard — still guarded
    '/_next/staticXYZ', // the prefix match is segment-exact, not substring
    '/favicon.ico/x', // exact-path assets match exactly
  ])('%s → protected', (pathname) => {
    expect(classifyPath(pathname)).toBe('protected')
  })
})

describe('decide — all four quadrants (VG1 pin)', () => {
  it('public + no session → pass (the crawl-asserted exemption)', () => {
    expect(decide('public', false)).toBe('pass')
  })

  it('public + session → pass (authenticated /login renders the form; NO /dashboard redirect — spec Never rule)', () => {
    expect(decide('public', true)).toBe('pass')
  })

  it('protected + session → pass', () => {
    expect(decide('protected', true)).toBe('pass')
  })

  it('protected + no session → redirect', () => {
    expect(decide('protected', false)).toBe('redirect')
  })
})

describe('requireSession — better-auth in-process validation (auth module mocked)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.restoreAllMocks()
    resetSessionValidationLog()
  })

  it('valid session → true; request headers travel to getSession untouched (no cookie name hardcoded)', async () => {
    mocks.getSession.mockResolvedValue({ session: { id: 's1' }, user: { id: 'u1' } })
    const request = new Request('http://localhost:3000/dashboard', {
      headers: { cookie: 'some-better-auth-cookie=token-value' },
    })
    await expect(requireSession(request)).resolves.toBe(true)
    const call = mocks.getSession.mock.calls[0]?.[0] as { headers: Headers }
    expect(call.headers).toBeInstanceOf(Headers)
    // Whatever cookie better-auth issued (dev/prod prefixes are its business)
    // is forwarded verbatim — the guard never reads or constructs cookie names.
    expect(call.headers.get('cookie')).toBe('some-better-auth-cookie=token-value')
  })

  it('server-side-expired or revoked session (getSession → null) → false (fail-closed)', async () => {
    mocks.getSession.mockResolvedValue(null)
    await expect(requireSession(new Request('http://localhost:3000/ops'))).resolves.toBe(false)
  })

  it('absent session (no cookie → getSession → null; better-auth\'s zero-DB short-circuit) → false', async () => {
    mocks.getSession.mockResolvedValue(null)
    await expect(requireSession(new Request('http://localhost:3000/'))).resolves.toBe(false)
  })

  it('a getSession resolving undefined (dependency contract drift) also fails closed', async () => {
    mocks.getSession.mockResolvedValue(undefined)
    await expect(requireSession(new Request('http://localhost:3000/dashboard'))).resolves.toBe(
      false,
    )
  })

  it('validation throw → false (fail-closed, never a 500) + exactly ONE operator-safe log per process', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    mocks.getSession.mockRejectedValue(new Error('MongoServerSelectionError: db unreachable'))
    const first = await requireSession(new Request('http://localhost:3000/dashboard'))
    const second = await requireSession(new Request('http://localhost:3000/ops'))
    expect(first).toBe(false)
    expect(second).toBe(false)
    // No log storm: the first throw per process logs once, later throws silent.
    expect(spy).toHaveBeenCalledTimes(1)
    const logged = String(spy.mock.calls[0]?.[0])
    // Operator-safe: the error NAME only — never the library's message, never
    // cookie values or credentials.
    expect(logged).not.toContain('db unreachable')
    expect(Object.keys(JSON.parse(logged) as Record<string, unknown>).sort()).toEqual([
      'event',
      'kind',
      'level',
    ])
  })

  it('the dedupe resets only through the test seam (a fresh process logs again)', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    mocks.getSession.mockRejectedValue(new Error('rotated BETTER_AUTH_SECRET'))
    await requireSession(new Request('http://localhost:3000/'))
    await requireSession(new Request('http://localhost:3000/'))
    expect(spy).toHaveBeenCalledTimes(1)
    resetSessionValidationLog()
    await requireSession(new Request('http://localhost:3000/'))
    expect(spy).toHaveBeenCalledTimes(2)
  })
})
