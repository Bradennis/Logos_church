// Story 1.3 — the proxy.ts WIRING pin: classify → decide → redirect/next
// composition around requireSession. guard.test.ts pins the policy pieces in
// isolation; this file pins how the root proxy composes them — inverting
// `hasSession` or adding a method check in proxy.ts must fail HERE, not stay
// green everywhere (review finding). Auth module mocked exactly like
// guard.test.ts — DB-free, no Next runtime beyond the real NextRequest objects.
import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ getSession: vi.fn() }))

// Same specifier guard.ts uses (resolved through vitest's "@" alias to
// src/core/auth/index.ts); vitest resolves both to the same module, so this
// factory replaces the real better-auth instance.
vi.mock('./index.ts', () => ({
  auth: { api: { getSession: mocks.getSession } },
}))

const { default: proxy } = await import('../../../proxy.ts')

const BASE = 'http://localhost:3000'
const SESSION = { session: { id: 's1' }, user: { id: 'u1' } }

// Next 16's NextRequest takes its own (narrower) RequestInit — DOM lib's
// `signal: AbortSignal | null` is not assignable — so the init type is
// derived from the constructor rather than spelled as DOM RequestInit.
function request(
  url: string,
  init?: ConstructorParameters<typeof NextRequest>[1],
): NextRequest {
  return new NextRequest(url, init)
}

/** A pass-through response: not a redirect, carries no Location. */
function expectPassThrough(result: NextResponseLike): void {
  expect(result.status).toBe(200)
  expect(result.headers.get('location')).toBeNull()
}

type NextResponseLike = { status: number; headers: Headers }

describe('proxy.ts wiring — the guard in front of every route', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('protected + session → pass-through (not a redirect)', async () => {
    mocks.getSession.mockResolvedValue(SESSION)
    expectPassThrough(await proxy(request(`${BASE}/dashboard`)))
  })

  it('protected + no session → 307 with Location resolving to /login, same origin', async () => {
    mocks.getSession.mockResolvedValue(null)
    const result = await proxy(request(`${BASE}/dashboard`))
    expect(result.status).toBe(307)
    const location = result.headers.get('location')
    expect(location).toBeTruthy()
    const resolved = new URL(location as string, BASE)
    expect(resolved.pathname).toBe('/login')
    expect(resolved.origin).toBe(BASE)
  })

  it('public + session → pass-through (the key quadrant: authenticated /login is NOT redirected)', async () => {
    mocks.getSession.mockResolvedValue(SESSION)
    expectPassThrough(await proxy(request(`${BASE}/login`)))
  })

  it('public + no session → pass-through', async () => {
    mocks.getSession.mockResolvedValue(null)
    expectPassThrough(await proxy(request(`${BASE}/login`)))
  })

  it('POST /login without session → pass-through (sign-in Action POSTs are never guard-redirected)', async () => {
    mocks.getSession.mockResolvedValue(null)
    expectPassThrough(await proxy(request(`${BASE}/login`, { method: 'POST' })))
  })

  it('POST /dashboard with session → pass-through (the proxy is method-blind)', async () => {
    mocks.getSession.mockResolvedValue(SESSION)
    expectPassThrough(await proxy(request(`${BASE}/dashboard`, { method: 'POST' })))
  })
})
