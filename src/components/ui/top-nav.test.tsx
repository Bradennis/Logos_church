// Story 1.4 — render-side pin for the shell top bar (I/O matrix rows: wordmark,
// pill, avatar-valid). renderToStaticMarkup only — no DOM, no new dependencies
// (react-dom is pinned); next/navigation and next/link are mocked so the
// component renders outside a Next runtime, exactly like the browser's first
// paint but deterministic. The live-browser check remains the other half;
// this file makes the matrix reproducible in `pnpm test`.
import { renderToStaticMarkup } from 'react-dom/server'
import type { ComponentProps } from 'react'
import { describe, expect, it, vi } from 'vitest'

// Mutable holder so each test can steer usePathname; hoisted because the
// vi.mock factories run before this module's imports are evaluated.
const router = vi.hoisted(() => ({ pathname: '/dashboard' }))

vi.mock('next/navigation', () => ({
  usePathname: () => router.pathname,
}))

vi.mock('next/link', async () => {
  const { createElement } = await import('react')
  // Plain anchor: TopNav only passes href/className/aria-current, so the
  // rendered markup carries exactly the attributes the pin asserts on.
  return {
    default: (props: ComponentProps<'a'>) => {
      const { href, children, ...rest } = props
      return createElement('a', { ...rest, href }, children)
    },
  }
})

import { NAV_ITEMS } from './nav'
import { TopNav } from './top-nav'

type Anchor = { tag: string; text: string }

function anchorsOf(markup: string): Anchor[] {
  return [...markup.matchAll(/<a\b[^>]*>.*?<\/a>/gs)].map((m) => ({
    tag: m[0],
    text: m[0].replace(/<[^>]*>/g, ''),
  }))
}

function render(pathname: string, initials: string | null): string {
  router.pathname = pathname
  return renderToStaticMarkup(<TopNav initials={initials} />)
}

describe('TopNav render', () => {
  it('renders the wordmark "Logos" linking to /dashboard', () => {
    const [wordmark] = anchorsOf(render('/dashboard', null))
    expect(wordmark.text).toBe('Logos')
    expect(wordmark.tag).toContain('href="/dashboard"')
  })

  it('renders the 64px indigo-900 bar and the 24/700 wordmark', () => {
    const markup = render('/dashboard', null)
    expect(markup).toContain('bg-indigo-900')
    expect(markup).toContain('h-[var(--topbar-h)]')
    const [wordmark] = anchorsOf(markup)
    expect(wordmark.tag).toContain('text-2xl')
    expect(wordmark.tag).toContain('font-bold')
  })

  it('renders the 8 nav labels in handoff order', () => {
    const labels = anchorsOf(render('/dashboard', null)).slice(1).map((a) => a.text)
    expect(labels).toEqual(NAV_ITEMS.map((item) => item.label))
  })

  it('marks the exact-match item active: white + gold underline + aria-current', () => {
    const anchors = anchorsOf(render('/dashboard', null)).slice(1)
    const active = anchors.filter((a) => a.tag.includes('aria-current="page"'))
    expect(active.map((a) => a.text)).toEqual(['Dashboard'])
    expect(active[0].tag).toContain('border-gold')
    expect(active[0].tag).toContain('text-white')
    const idle = anchors.filter((a) => !a.tag.includes('aria-current'))
    expect(idle).toHaveLength(7)
    for (const a of idle) {
      expect(a.tag).toContain('border-transparent')
      expect(a.tag).toContain('text-indigo-200')
    }
  })

  it('activates by segment prefix on nested paths', () => {
    const anchors = anchorsOf(render('/people/123', null)).slice(1)
    const active = anchors.filter((a) => a.tag.includes('aria-current="page"'))
    expect(active.map((a) => a.text)).toEqual(['People'])
    expect(active[0].tag).toContain('border-gold')
  })

  it('leaves every item idle on a path outside the 8 (e.g. /ui)', () => {
    const anchors = anchorsOf(render('/ui', null)).slice(1)
    expect(anchors.some((a) => a.tag.includes('aria-current'))).toBe(false)
    expect(anchors.some((a) => a.tag.includes('border-gold'))).toBe(false)
  })

  it('renders the search pill as a GET form to /people (Story 2.4 flip)', () => {
    // The Story 1.4 pin asserted a static, tab-skipped readOnly field; Story
    // 2.4 flips the readOnly+tabindex half to interactive pins while the
    // placeholder + token assertions stay (e2e/search-pill-css.spec.ts pins
    // the built-CSS half of bg-search-pill).
    const markup = render('/dashboard', null)
    const form = markup.match(/<form\b[^>]*>/)?.[0] ?? ''
    expect(form).toContain('action="/people"')
    expect(form).toContain('method="get"')
    const tag = markup.match(/<input\b[^>]*>/)?.[0] ?? ''
    expect(tag).toContain('placeholder="Search…"')
    expect(tag).toContain('name="q"')
    expect(tag).toContain('aria-label="Search"')
    expect(tag).toContain('bg-search-pill')
    // The frozen static-field attributes are GONE: the pill is interactive.
    expect(tag).not.toContain('readOnly')
    expect(tag).not.toContain('tabindex')
    // Review fix: the interactive pill keeps focus:outline-none but replaces
    // it with a token focus-visible ring (2.3's G4 precedent, no new hex).
    expect(tag).toContain('focus-visible:ring-2')
    expect(tag).toContain('focus-visible:ring-indigo-200')
    // Review decision pin: the global pill carries NO hidden inputs —
    // submitting it resets the filter scope by design (the toolbar's search
    // form stacks q over the active filters; the pill does not).
    expect(markup).not.toContain('type="hidden"')
  })

  it('renders the session initials in the avatar', () => {
    const markup = render('/dashboard', 'SV')
    expect(markup).toContain('bg-indigo-500')
    const avatar = markup.match(/<span aria-hidden="true"[^>]*>([^<]*)<\/span>/)?.[1]
    expect(avatar).toBe('SV')
  })

  it('renders the neutral avatar variant when initials are null', () => {
    const markup = render('/dashboard', null)
    expect(markup).toContain('bg-indigo-700')
    expect(markup).not.toContain('bg-indigo-500')
    const avatar = markup.match(/<span aria-hidden="true"[^>]*>([^<]*)<\/span>/)?.[1]
    expect(avatar).toBe('')
  })
})
