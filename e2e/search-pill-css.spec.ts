// Step-04 review round — token↔utility mapping pin for the shell search pill.
// The unit/render pins assert class STRINGS only: renaming `--color-search-pill`
// in globals.css would make Tailwind silently stop emitting `.bg-search-pill`
// (unknown utilities are not build errors) and every gate would stay green
// while the pill rendered invisible on every admin route. This probe follows
// the crawl's static-asset precedent: fetch the served global stylesheet(s)
// from the served HTML — anonymous and DB-free (/login is the public page and
// the root layout's CSS is linked from every page) — and assert BOTH halves
// of the mapping survive in the built CSS.
import { expect, test } from '@playwright/test'

const BASE = 'http://localhost:3000'

test('the built CSS carries both halves of the search-pill mapping', async ({ request }) => {
  const login = await request.get(`${BASE}/login`, { maxRedirects: 0 })
  expect(login.status()).toBe(200)
  const html = await login.text()
  const cssUrls = [...html.matchAll(/\/_next\/static\/[^"'\s>]+\.css/g)].map((m) => m[0])
  expect(cssUrls.length, 'the served HTML must reference built stylesheet(s)').toBeGreaterThan(0)

  let css = ''
  for (const url of cssUrls) {
    const res = await request.get(`${BASE}${url}`, { maxRedirects: 0 })
    expect(res.status(), `${url} must serve 200`).toBe(200)
    css += await res.text()
  }

  // The token half: the @theme variable the utility resolves through.
  expect(css).toContain('--color-search-pill')
  // The utility half: the class top-nav.tsx renders. Renaming either side
  // fails here instead of silently shipping an invisible pill.
  expect(css).toContain('.bg-search-pill')
})
