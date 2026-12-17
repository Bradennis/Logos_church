// Story 1.3 — the AD-10 auth crawl (NFR-S1: "no unauthenticated surface";
// epics: "CI test: crawl route tree, assert unauthenticated GET returns
// redirect for every non-allowlisted path"). Derives the route tree from
// `app/` and asserts the FIRST hop of every non-allowlisted request —
// including unknown paths and `/api/*` — is a 3xx to `/login`, via
// APIRequestContext with `maxRedirects: 0`. A naive `page.goto` follows
// redirects and would pass even if the guard regressed (spec B5) — this is
// the mechanics pin.
//
// The suite must pass with the DB unreachable (env keys present, values may
// be dead): anonymous traffic never touches Mongo (better-auth's verified
// no-cookie short-circuit), which pins the zero-DB design empirically.
import { existsSync, readdirSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { expect, test } from '@playwright/test'

const BASE = 'http://localhost:3000'
const BASE_ORIGIN = new URL(BASE).origin

// Mirror of src/core/auth/guard.ts PUBLIC_PATHS — deliberate duplication: if
// the policy allowlist grows, this crawl fails until the addition is
// consciously reviewed here too (the U-3 unit snapshot pins the constant).
const PUBLIC_PAGES = ['/login']

const APP_DIR = join(process.cwd(), 'app')

// Route-shaping file conventions (Next App Router).
const PAGE_FILE = /^(page|route)\.(ts|tsx|js|jsx|mjs)$/
// Metadata routes default to GUARDED if ever added (spec Never rule) — the
// walker derives them anyway, so the crawl covers them from day one.
const METADATA_FILE =
  /^(robots|sitemap|manifest|icon|apple-icon|opengraph-image|twitter-image)\.(ts|tsx|js|jsx|mjs)$/

/** Maps one directory relative to app/ into URL segments. */
function toRouteSegments(relativeDir: string): string[] {
  const segments = relativeDir === '' ? [] : relativeDir.split(/[\\/]/)
  const out: string[] = []
  for (const segment of segments) {
    if (segment.startsWith('@')) continue // parallel-route slots — never URL segments
    if (segment.startsWith('(') && segment.includes('.')) continue // intercepting routes
    if (/^\(.*\)$/.test(segment)) continue // route groups — descend, not in the URL
    if (/^\[\.{3}.+\]$/.test(segment) || /^\[.+\]$/.test(segment)) {
      out.push('sample') // dynamic / catch-all → one sample segment
    } else {
      out.push(segment)
    }
  }
  return out
}

/** Walks app/ and derives every routable pathname. */
function deriveRoutes(): string[] {
  const routes = new Set<string>()
  function walk(dir: string): void {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name)
      if (entry.isDirectory()) {
        walk(full)
      } else if (PAGE_FILE.test(entry.name) || METADATA_FILE.test(entry.name)) {
        const segments = toRouteSegments(relative(APP_DIR, dirname(full)))
        routes.add(segments.length ? `/${segments.join('/')}` : '/')
      }
    }
  }
  if (existsSync(APP_DIR)) walk(APP_DIR)
  return [...routes].sort()
}

test.describe('AD-10 zero-public-surface crawl', () => {
  test('the derived route tree contains the known admin routes (staleness guard)', () => {
    const routes = deriveRoutes()
    // Stories 4.5/9.3/9.5 lean on this crawl — if the derivation stops
    // seeing the known routes, the walker broke, not the app.
    expect(routes).toContain('/')
    expect(routes).toContain('/dashboard')
    expect(routes).toContain('/ops')
  })

  test('every non-allowlisted derived route: unauthenticated first hop is 3xx → /login', async ({
    request,
  }) => {
    const routes = deriveRoutes().filter((route) => !PUBLIC_PAGES.includes(route))
    expect(routes.length).toBeGreaterThan(0)
    for (const route of routes) {
      const response = await request.get(`${BASE}${route}`, { maxRedirects: 0 })
      expect(
        response.status(),
        `${route} must not render for anonymous visitors`,
      ).toBeGreaterThanOrEqual(300)
      expect(response.status()).toBeLessThan(400)
      const location = response.headers()['location']
      expect(location, `${route} must carry a Location`).toBeTruthy()
      const resolved = new URL(location as string, BASE)
      expect(resolved.pathname, `${route} must redirect to /login`).toBe('/login')
      // `//evil.example/login` parses to pathname /login too, and so does an
      // absolute off-origin URL — the origin check kills the open-redirect
      // shape (review finding).
      expect(resolved.origin, `${route} must not redirect off-origin`).toBe(BASE_ORIGIN)
    }
  })

  test('/login renders 200 for anonymous visitors (the only public page)', async ({ request }) => {
    const response = await request.get(`${BASE}/login`, { maxRedirects: 0 })
    expect(response.status()).toBe(200)
  })

  test('a real _next/static asset serves 200 — the matcher exclusions actually work', async ({
    request,
  }) => {
    // E1's probe: if the inline matcher regressed (e.g. a non-constant value
    // silently disabling the static exclusions), CSS/JS would 3xx to /login
    // and the login page would break — with the crawl otherwise green.
    const login = await request.get(`${BASE}/login`, { maxRedirects: 0 })
    expect(login.status()).toBe(200)
    const html = await login.text()
    const asset = html.match(/\/_next\/static\/[^"'\s>]+/)?.[0]
    expect(asset, 'the /login HTML must reference a built _next/static asset').toBeTruthy()
    const response = await request.get(`${BASE}${asset as string}`, { maxRedirects: 0 })
    expect(response.status()).toBe(200)
  })

  test('unknown paths and /api/* stay guarded (no wholesale exclusions)', async ({ request }) => {
    // E2's probes: the proxy runs before route resolution, so even 404-worthy
    // paths redirect; `/api` is NOT matcher-excluded (9.3's backup route takes
    // its allowlist entry then, via the guard — never via the matcher).
    for (const probe of ['/definitely-not-a-route', '/api/definitely-not-a-route']) {
      const response = await request.get(`${BASE}${probe}`, { maxRedirects: 0 })
      expect(
        response.status(),
        `${probe} must not render or 404 for anonymous visitors`,
      ).toBeGreaterThanOrEqual(300)
      expect(response.status()).toBeLessThan(400)
      const location = response.headers()['location']
      expect(location, `${probe} must carry a Location`).toBeTruthy()
      const resolved = new URL(location as string, BASE)
      expect(resolved.pathname, `${probe} must redirect to /login`).toBe('/login')
      expect(resolved.origin, `${probe} must not redirect off-origin`).toBe(BASE_ORIGIN)
    }
  })

  test('matcher prefix exclusions are anchored — lookalike shapes stay guarded', async ({
    request,
  }) => {
    // The inline matcher must exclude EXACTLY guard.ts's static-asset
    // semantics: the `_next/static/` and `_next/image/` '/'-terminated
    // prefixes and the exact `/favicon.ico`. Bare-prefix exclusions would
    // skip the proxy for `/favicon.ico/x` and `/_next/staticXYZ`, which the
    // guard classifies as protected — a false-confidence seam at the HTTP
    // layer (review finding). These probes are the proof that the anchored
    // matcher literal compiles in the built matcher and behaves as pinned;
    // the real-asset and /login probes above pin the other direction.
    for (const probe of ['/favicon.ico/x', '/_next/staticXYZ']) {
      const response = await request.get(`${BASE}${probe}`, { maxRedirects: 0 })
      expect(
        response.status(),
        `${probe} must not bypass the guard`,
      ).toBeGreaterThanOrEqual(300)
      expect(response.status()).toBeLessThan(400)
      const location = response.headers()['location']
      expect(location, `${probe} must carry a Location`).toBeTruthy()
      const resolved = new URL(location as string, BASE)
      expect(resolved.pathname, `${probe} must redirect to /login`).toBe('/login')
      expect(resolved.origin, `${probe} must not redirect off-origin`).toBe(BASE_ORIGIN)
    }
  })
})
