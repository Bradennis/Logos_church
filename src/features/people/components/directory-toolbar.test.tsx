// Story 2.4 — the directory toolbar's render pins (spec 2.4 Tasks: five pills
// + Clear present, Age honestly disabled, option hrefs carry/stack params,
// tag rows reflect selection). renderToStaticMarkup only — the toolbar is a
// SERVER component of plain markup (forms, details, anchors), so no mocks are
// needed: what renders IS what the browser gets on first paint. The live
// browser check remains the other half (the AD-10 crawl + the operator's
// stacked-filter walk).
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { DirectoryToolbar, type DirectoryTagOption } from './directory-toolbar'
import type { PeopleFilters } from '../queries'

const TAG_A = '507f1f77bcf86cd799439041'
const TAG_B = '507f1f77bcf86cd799439042'
const TAGS: DirectoryTagOption[] = [
  { id: TAG_A, name: 'Choir' },
  { id: TAG_B, name: 'Youth' },
]

function render(filters: PeopleFilters, tags: readonly DirectoryTagOption[] = TAGS): string {
  return renderToStaticMarkup(<DirectoryToolbar filters={filters} tags={tags} />)
}

interface Anchor {
  href: string
  text: string
}

function anchorsOf(markup: string): Anchor[] {
  return [...markup.matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => ({
    // renderToStaticMarkup HTML-escapes & inside attribute values; the href
    // pins compare against the URL as typed.
    href: (m[1] as string).replaceAll('&amp;', '&'),
    text: m[2] as string,
  }))
}

describe('DirectoryToolbar render (Story 2.4)', () => {
  it('renders the five pills + Clear', () => {
    // Filtered, so Clear is the real link (the idle Clear is pinned below).
    const markup = render({ q: 'osa' })
    expect(markup).toContain('>Members</a>')
    expect(markup).toContain('>Tags ▾</summary>')
    expect(markup).toContain('>Age ▾</button>')
    expect(markup).toContain('>Joined ▾</summary>')
    expect(markup).toContain('>Status ▾</summary>')
    expect(markup).toContain('>Clear</a>')
  })

  it('the search form is a plain GET to /people carrying the active filters as hidden inputs', () => {
    const markup = render({ q: 'osa', status: 'member', tagIds: [TAG_A], joined: '30d' })
    const form = markup.match(/<form\b[^>]*>/)?.[0] ?? ''
    expect(form).toContain('action="/people"')
    expect(form).toContain('method="get"')
    // The typed q stacks over the active filters instead of replacing them.
    expect(markup).toContain('name="q"')
    expect(markup).toContain('value="osa"')
    expect(markup).toContain('<input type="hidden" name="status" value="member"/>')
    expect(markup).toContain(`<input type="hidden" name="tag" value="${TAG_A}"/>`)
    expect(markup).toContain('<input type="hidden" name="joined" value="30d"/>')
    expect(markup).toContain('placeholder="Search people..."')
  })

  it('option hrefs carry and stack the active params', () => {
    const filters: PeopleFilters = { q: 'osa', status: 'member', joined: '30d' }
    const markup = render(filters)
    const anchors = anchorsOf(markup)
    // Selected option rows render with a ✓ prefix, so match by inclusion.
    const hrefOf = (text: string): string => {
      const match = anchors.find((anchor) => anchor.text.includes(text))
      expect(match, `option ${text} must render`).toBeTruthy()
      return match?.href ?? ''
    }
    // Status dropdown: picking Inactive stacks over q + joined? No — status
    // is ONE param: Inactive REPLACES member (same dimension), joined rides.
    expect(hrefOf('Inactive')).toBe('/people?q=osa&status=inactive&joined=30d')
    // Joined stacks over both.
    expect(hrefOf('Last 30 days')).toBe('/people?q=osa&status=member&joined=30d')
    // Members toggle: status=member is ACTIVE, so the toggle clears it and
    // keeps q + joined.
    expect(hrefOf('Members')).toBe('/people?q=osa&joined=30d')
    // The per-dimension "All" rows clear EXACTLY their own dimension, in DOM
    // order (the Joined dropdown precedes Status): Joined's All keeps q +
    // status, Status's All keeps q + joined.
    const allRows = anchors.filter((anchor) => anchor.text.trim() === 'All')
    expect(allRows.map((anchor) => anchor.href)).toEqual([
      '/people?q=osa&status=member',
      '/people?q=osa&joined=30d',
    ])
    // Clear is /people.
    expect(anchors.find((anchor) => anchor.text.trim() === 'Clear')?.href).toBe('/people')
  })

  it('inactive dimensions emit no hidden inputs in the search form', () => {
    const markup = render({ q: 'osa' })
    expect(markup).toContain('name="q"')
    // Only the ACTIVE dimension's hidden input rides the form — an inactive
    // one would silently re-apply a filter the user never chose.
    expect(markup).not.toContain('name="status"')
    expect(markup).not.toContain('name="tag"')
    expect(markup).not.toContain('name="joined"')
    expect(markup).not.toContain('type="hidden"')
  })

  it('the Members pill shows the active state and toggles back off', () => {
    const on = anchorsOf(render({ status: 'member' })).find((a) => a.text.trim() === 'Members')
    const off = anchorsOf(render({})).find((a) => a.text.trim() === 'Members')
    expect(on?.href).toBe('/people') // active → clicking clears status
    expect(off?.href).toBe('/people?status=member')
  })

  it('tag rows reflect the selection: selected toggles OFF, unselected stacks ON', () => {
    // Both selected: each row's href drops exactly its own tag (ANY-of stays
    // on the other), and both rows show the check.
    const both = anchorsOf(render({ tagIds: [TAG_A, TAG_B] }))
    const choirOff = both.find((a) => a.text.includes('Choir'))
    const youthOff = both.find((a) => a.text.includes('Youth'))
    expect(choirOff?.href).toBe(`/people?tag=${TAG_B}`)
    expect(youthOff?.href).toBe(`/people?tag=${TAG_A}`)
    expect(choirOff?.text).toContain('✓ Choir')
    expect(youthOff?.text).toContain('✓ Youth')
    // One selected: toggling it OFF leaves an empty tag set — the full list.
    const one = anchorsOf(render({ tagIds: [TAG_A] }))
    const choir = one.find((a) => a.text.includes('Choir'))
    const youth = one.find((a) => a.text.includes('Youth'))
    expect(choir?.href).toBe('/people')
    expect(choir?.text).toContain('✓ Choir')
    // Youth is unselected: its href adds it beside the selected one.
    expect(youth?.href).toBe(`/people?tag=${TAG_A}&tag=${TAG_B}`)
    expect(youth?.text).not.toContain('✓')
  })

  it('the Age pill is honestly disabled with the honest reason', () => {
    const markup = render({})
    const pill = markup.match(/<button\b[^>]*disabled[^>]*>[^<]*<\/button>/)?.[0] ?? ''
    expect(pill).toContain('Age')
    expect(pill).toContain('title="No age data yet"')
    // The reason ALSO rides the accessible name (AT often skips title on
    // disabled controls), and the label keeps the visible "Age" text.
    expect(pill).toContain('aria-label="Age: No age data yet"')
    expect(pill).toContain('opacity-40')
  })

  it('Clear is a real link while filtered and honestly inactive on the full register', () => {
    const active = anchorsOf(render({ status: 'member' })).find((a) => a.text.trim() === 'Clear')
    expect(active?.href).toBe('/people')
    const idle = render({})
    expect(idle).toContain('<span aria-disabled="true"')
    expect(idle).toContain('>Clear</span>')
    // The inactive Clear is NOT a link.
    expect(anchorsOf(idle).some((anchor) => anchor.text.trim() === 'Clear')).toBe(false)
  })

  it('an empty tag vocabulary omits the Tags dropdown — no dead dropdown', () => {
    const markup = render({}, [])
    expect(markup).not.toContain('>Tags ▾</summary>')
    // The other four pills survive.
    expect(markup).toContain('>Members</a>')
    expect(markup).toContain('>Joined ▾</summary>')
    expect(markup).toContain('>Status ▾</summary>')
    expect(markup).toContain('>Age ▾</button>')
  })
})
