// Story 2.1 — the /people page's pins. The page lives outside src/ (vitest's
// include is src/**/*.test.{ts,tsx}), so — like src/ui-page.test.ts — the pin
// file lives at the src/ root and reaches across. Unlike ui-page's byte pin,
// this one is FUNCTIONAL: the Assembly resolver and the directory query are
// stub-injected (vi.mock, resolved-module-id based — the page's
// '@/features/people/queries' and the table's '../queries' are the same
// module), everything else renders for real. The live-browser check remains
// the other half (the AD-10 crawl auto-covers /people).
//
// Mocked: the Assembly resolver (context + its AssemblyError), listPeoplePage
// (one world), next/link (plain anchor — top-nav.test.tsx precedent), and the
// Next-runtime seams the action module imports (headers/cache/auth) so the
// header's Add Person trigger renders without a Next server.
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { ReactElement, ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AssemblyContext } from '@/core/assembly'
import { AssemblyError } from '@/core/assembly'
import type { DirectoryPageView } from '@/features/people/queries'
import {
  tagChipSelectedClassName,
  tagPillClassName,
} from '@/features/tags/components/tag-styles'

const CTX: AssemblyContext = {
  assemblyId: '507f1f77bcf86cd799439011',
  code: 'PAGE-A',
  name: 'Assembly A',
  level: 'assembly',
}

const holder = vi.hoisted(() => ({
  resolveAssemblyContext: vi.fn(),
  listPeoplePage: vi.fn(),
  // Story 2.3: the page composes the tags join at the app layer — stubbed so
  // the pin never touches a directory DB (the dead-URI posture).
  listTagSummaries: vi.fn(),
}))

vi.mock('@/core/assembly', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/core/assembly')>()
  return { ...actual, resolveAssemblyContext: holder.resolveAssemblyContext }
})

vi.mock('@/features/people/queries', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/people/queries')>()
  return { ...actual, listPeoplePage: holder.listPeoplePage }
})

vi.mock('@/features/tags/queries', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/tags/queries')>()
  return { ...actual, listTagSummaries: holder.listTagSummaries }
})

vi.mock('@/core/auth', () => ({
  auth: { api: { getSession: vi.fn() } },
  handler: vi.fn(),
}))
vi.mock('next/headers', () => ({ headers: vi.fn() }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('next/link', async () => {
  const { createElement } = await import('react')
  // Plain anchor: DirectoryTable only passes href/className/aria-label.
  return {
    default: (props: {
      href: string
      className?: string
      'aria-label'?: string
      children?: ReactNode
    }) =>
      createElement(
        'a',
        { href: props.href, className: props.className, 'aria-label': props['aria-label'] },
        props.children,
      ),
  }
})

const { default: PeoplePage, PeopleDirectory, buildTagJoin } = await import(
  '../app/(shell)/people/page'
)

const PAGE_FILE = fileURLToPath(new URL('../app/(shell)/people/page.tsx', import.meta.url))

function view(overrides: Partial<DirectoryPageView> = {}): DirectoryPageView {
  return {
    rows: [
      {
        id: '507f1f77bcf86cd799439021',
        firstName: 'Akosua',
        lastName: 'Mensah',
        email: 'akosua@example.com',
        status: 'member',
        joinedAt: '2019-03-14T00:00:00.000Z',
        // Story 2.2: one row carries a household so the table's third
        // personSubline argument (row.householdName) is OBSERVED — dropping
        // it at the call site would ship green without this seed.
        householdName: 'Mensah Family',
        // Story 2.3: one row carries a tag id so the pill join is OBSERVED —
        // the summaries stub below resolves it (the inert id covers the
        // "unresolvable id renders no pill" half of the same pin).
        tagIds: ['507f1f77bcf86cd799439031', '507f1f77bcf86cd7994390ff'],
      },
      {
        id: '507f1f77bcf86cd799439022',
        firstName: 'Ama',
        lastName: 'Boateng',
        phone: '233240001122',
        status: 'visitor',
        joinedAt: '2026-12-01T00:00:00.000Z',
        tagIds: [],
      },
    ],
    total: 2384,
    page: 1,
    pageCount: 96,
    range: { from: 1, to: 2 },
    ...overrides,
  }
}

// The directory section is the async server component (the page is its thin
// Suspense shell) — the test awaits it like the router does, then renders the
// element it resolved. The shell's own composition is pinned from source
// below (renderToStaticMarkup cannot drive an async child inside Suspense
// outside a real RSC runtime).
async function renderDirectoryAsync(
  params: Record<string, string | string[] | undefined> = {},
): Promise<string> {
  return renderToStaticMarkup(await PeopleDirectory({ searchParams: Promise.resolve(params) }))
}

beforeEach(() => {
  vi.clearAllMocks()
  holder.resolveAssemblyContext.mockResolvedValue(CTX)
  holder.listPeoplePage.mockResolvedValue(view())
  // Story 2.3: the live-tag vocabulary the pill/chip join resolves against —
  // one resolvable id (the seeded row's first tag) and one deliberately
  // absent id (the seeded row's second tag: inert, no pill).
  holder.listTagSummaries.mockResolvedValue([
    { id: '507f1f77bcf86cd799439031', name: 'Member', color: 'indigo-700' },
  ])
})

describe('/people — the directory page (happy path)', () => {
  it('renders the header: title + the handoff count through formatCount', async () => {
    const markup = await renderDirectoryAsync()
    expect(markup).toContain('>People<')
    // 2,384 — the pure thousands separator, no locale methods.
    expect(markup).toContain('2,384')
  })

  it('mounts the gold + Add Person trigger in the header', async () => {
    const markup = await renderDirectoryAsync()
    expect(markup).toContain('+ Add Person')
    expect(markup).toContain('bg-gold')
  })

  it('renders the rows: initials, name + subline, empty tag slot, honest last-seen', async () => {
    const markup = await renderDirectoryAsync()
    expect(markup).toContain('Akosua Mensah')
    expect(markup).toContain('Member · Joined Mar 2019')
    expect(markup).toContain('Ama Boateng')
    expect(markup).toContain('New Visitor · Joined Dec 2026')
    expect(markup).toContain('>AM<')
    // The directory NEVER renders a raw contact (spec 2.1 Boundaries).
    expect(markup).not.toContain('akosua@example.com')
    expect(markup).not.toContain('233240001122')
    // Last seen: honest "—" until Epic 5's attendance data exists.
    expect(markup).toContain('—</td>')
    // The tag column renders, cells empty until Story 2.3.
    expect(markup).toContain('data-tags-slot')
  })

  it('the TAGS column goes live (Story 2.3): resolvable ids render pills, unresolvable ids render nothing', async () => {
    const markup = await renderDirectoryAsync()
    // The slot attribute SURVIVES on the pill cell (the pin above stays
    // green only while it does), and the resolvable id's pill renders with
    // the tags feature's token classes — indigo-700 fill, white ink.
    expect(markup).toContain('data-tags-slot')
    expect(markup).toContain('>Member</span>')
    expect(markup).toContain('bg-indigo-700 text-white')
    // The unresolvable id is inert: no second pill, no empty pill shell.
    const slotCells = markup.split('data-tags-slot').length - 1
    expect(slotCells).toBe(2)
    expect(markup.match(/rounded-pill/g)?.length).toBe(1)
  })

  it('row anchors carry the person id + the ENCODED directory href as ?back= (Story 2.5)', async () => {
    // The whole-row target (the PNG's row click): ONE stretched anchor per row
    // (the name cell's ::after over the relative tr) + the PNG's right-edge
    // chevron cell, aria-hidden.
    holder.listPeoplePage.mockResolvedValue(
      view({ total: 60, page: 2, pageCount: 3, range: { from: 26, to: 50 } }),
    )
    const markup = await renderDirectoryAsync({ q: 'osa', page: '2' })
    expect(markup.match(/after:absolute after:inset-0/g)?.length).toBe(2)
    // The stretched anchor's load-bearing HALF: each BODY row's <tr> carries
    // `relative` — after:absolute after:inset-0 resolves against IT. Drop
    // the token and every pin here stays green while each row's hit area
    // resolves against the wrong containing block (the wrong row's profile,
    // or a dead zone). The thead row carries no `relative` (2 body rows).
    const relativeRows = markup.match(/<tr\b[^>]*class="[^"]*\brelative\b[^"]*"/g) ?? []
    expect(relativeRows).toHaveLength(2)
    expect(markup).toContain('<span aria-hidden="true" class="text-ink-400">›</span>')
    // The back param is the directory href ENCODED verbatim (filters + page
    // intact — FR-8's restoration contract; peopleBackHref validates it).
    expect(markup).toContain(
      'href="/people/507f1f77bcf86cd799439021?back=%2Fpeople%3Fq%3Dosa%26page%3D2"',
    )
    expect(markup).toContain(
      'href="/people/507f1f77bcf86cd799439022?back=%2Fpeople%3Fq%3Dosa%26page%3D2"',
    )
  })

  it('the chips half of FR-13 is wired: one summary yields BOTH a pill entry and a chip option', () => {
    // The page's summaries→props mapping (buildTagJoin, the pure helper the
    // page renders from): deleting the tagOptions.push half would leave every
    // markup pin above green while the chips could never be toggled — so the
    // WIRING itself is pinned: one summary → the pill entry (name +
    // tagPillClassName's classes) AND the option (name +
    // tagChipSelectedClassName's classes).
    const join = buildTagJoin([
      { id: '507f1f77bcf86cd799439031', name: 'Member', color: 'indigo-700' },
    ])
    expect(join.tagPillsByTagId['507f1f77bcf86cd799439031']).toEqual({
      name: 'Member',
      className: tagPillClassName('indigo-700'),
    })
    expect(join.tagOptions).toEqual([
      {
        id: '507f1f77bcf86cd799439031',
        name: 'Member',
        selectedClassName: tagChipSelectedClassName('indigo-700'),
      },
    ])
  })

  it('the subline appends the household segment when the row carries one (Story 2.2)', async () => {
    const markup = await renderDirectoryAsync()
    // The table passes row.householdName into personSubline: the household-
    // bearing row's rendered subline ends with the appended segment (UJ-1's
    // disambiguation), and the household-less row keeps 2.1's frozen copy
    // exactly — neither shape may carry the other's suffix.
    expect(markup).toContain('>Member · Joined Mar 2019 · Mensah Family</span>')
    expect(markup).toContain('>New Visitor · Joined Dec 2026</span>')
    expect(markup).not.toContain('New Visitor · Joined Dec 2026 ·')
  })

  it('renders the en-dash range + server-side pagination links carrying the filters (2.4 flip)', async () => {
    // Story 2.4 flip: the old pins asserted bare ?page= hrefs; the hrefs now
    // carry EVERY active filter param (buildDirectoryHref) and swap only page.
    const markup = await renderDirectoryAsync({ q: 'osa' })
    expect(markup).toContain('1–2 of 2,384')
    // Page 1: prev disabled, next a real filter-carrying link. The rendered
    // HTML escapes & inside attribute values (&amp;) — the pin reads the URL
    // as the browser sees it.
    expect(markup).toContain('aria-disabled="true"')
    expect(markup).toContain('href="/people?q=osa&amp;page=2"')
    expect(markup).toContain('aria-label="Next page"')
    // The parsed filters reached the query untouched (the shared state).
    expect(holder.listPeoplePage).toHaveBeenCalledWith(CTX, { page: 1, filters: { q: 'osa' } })
  })

  it('the middle page links BOTH ways: prev walks back, next walks forward — filters ride', async () => {
    // The page≥2 branches — a prev href of page+1, or a next that never
    // disables, would ship with every gate green, so the hrefs are pinned
    // exactly (2 of 3, with rows, q riding both).
    holder.listPeoplePage.mockResolvedValue(
      view({ total: 60, page: 2, pageCount: 3, range: { from: 26, to: 50 } }),
    )
    const markup = await renderDirectoryAsync({ q: 'osa', page: '2' })
    // Page 1 is the default — prev carries the filter WITHOUT a page param.
    // Pinned as the anchor pair (the Status dropdown's "All" option shares
    // the bare href, so the aria-label is what makes the pin exact).
    expect(markup).toMatch(/href="\/people\?q=osa"[^>]*aria-label="Previous page"/)
    expect(markup).toContain('href="/people?q=osa&amp;page=3"')
    expect(markup).toContain('aria-label="Next page"')
    expect(markup).toContain('26–50 of 60')
  })

  it('the last page disables next — a span (aria-disabled), never a link past the end', async () => {
    holder.listPeoplePage.mockResolvedValue(
      view({ total: 60, page: 3, pageCount: 3, range: { from: 51, to: 60 } }),
    )
    const markup = await renderDirectoryAsync({ q: 'osa', page: '3' })
    // No next link exists: no "Next page" label, no page=4 href — the slot
    // is the disabled span instead.
    expect(markup).not.toContain('aria-label="Next page"')
    expect(markup).not.toContain('/people?q=osa&amp;page=4')
    expect(markup).toContain('aria-disabled="true"')
    // Prev still walks back (page 3 is not page 1), filters riding.
    expect(markup).toContain('href="/people?q=osa&amp;page=2"')
    expect(markup).toContain('aria-label="Previous page"')
  })

  it('an out-of-range page renders the honest empty card, not a crash', async () => {
    holder.listPeoplePage.mockResolvedValue(
      view({ rows: [], total: 50, page: 4, pageCount: 2, range: null }),
    )
    const markup = await renderDirectoryAsync({ page: '4' })
    expect(markup).toContain('No people on page 4 of 2')
    expect(markup).toContain('Page 4 of 2')
    expect(markup).not.toContain('<table')
    // The garbage-free page param reached the query untouched; with no filter
    // params the parsed filter set is the empty object (2.4).
    expect(holder.listPeoplePage).toHaveBeenCalledWith(CTX, { page: 4, filters: {} })
  })

  it('an empty directory invites the first member', async () => {
    holder.listPeoplePage.mockResolvedValue(view({ rows: [], total: 0, pageCount: 1, range: null }))
    const markup = await renderDirectoryAsync()
    expect(markup).toContain('No people yet')
    expect(markup).toContain('0 of 0')
  })

  it('a filtered set matching nobody renders the honest zero-state row + Clear (2.4)', async () => {
    holder.listPeoplePage.mockResolvedValue(view({ rows: [], total: 0, pageCount: 1, range: null }))
    const markup = await renderDirectoryAsync({ status: 'member' })
    expect(markup).toContain('No members match these filters')
    // The row's own Clear link (the toolbar's Clear shares /people, so the
    // link TEXT is the exact pin).
    expect(markup).toContain('Clear all filters')
    // The register's first-member invitation stays reserved for the truly
    // empty directory (the pin above); the filtered row replaces it here.
    expect(markup).not.toContain('No people yet')
  })
})

describe('/people — the filter toolbar + wiring (Story 2.4)', () => {
  it('the toolbar mounts between header and table with the parsed filter state', async () => {
    const markup = await renderDirectoryAsync({ q: 'osa' })
    // The search form + the five pills render server-side…
    expect(markup).toContain('Search people...')
    expect(markup).toContain('>Members</a>')
    expect(markup).toContain('>Tags ▾</summary>')
    expect(markup).toContain('>Age ▾</button>')
    expect(markup).toContain('>Joined ▾</summary>')
    expect(markup).toContain('>Status ▾</summary>')
    // …and Clear is a real link because q is active.
    expect(markup).toContain('>Clear</a>')
    // The table still renders below the toolbar.
    expect(markup).toContain('<table')
  })

  it('every filter param reaches listPeoplePage as ONE parsed filter set', async () => {
    const TAG_A = '507f1f77bcf86cd799439041'
    const TAG_B = '507f1f77bcf86cd799439042'
    await renderDirectoryAsync({
      q: 'osa',
      status: 'member',
      tag: [TAG_A, TAG_B],
      joined: '30d',
      page: '2',
    })
    expect(holder.listPeoplePage).toHaveBeenCalledWith(CTX, {
      page: 2,
      filters: { q: 'osa', status: 'member', tagIds: [TAG_A, TAG_B], joined: '30d' },
    })
  })

  it('garbage filter params default silently through the page (2.4 I/O row)', async () => {
    await renderDirectoryAsync({ status: 'zzz', joined: 'nonsense', tag: 'notanid' })
    expect(holder.listPeoplePage).toHaveBeenCalledWith(CTX, { page: 1, filters: {} })
  })
})

describe('/people — Assembly unseeded (spec 2.1 I/O matrix)', () => {
  it('the resolver\'s AssemblyError renders as an honest error card carrying the seed command', async () => {
    holder.resolveAssemblyContext.mockRejectedValueOnce(
      new AssemblyError(
        'ASSEMBLY_ID "X" does not match any assembly in the "assemblies" collection — seed one with `pnpm seed:assembly --name <name> --code <CODE>`.',
      ),
    )
    const markup = await renderDirectoryAsync()
    expect(markup).toContain('role="alert"')
    expect(markup).toContain('pnpm seed:assembly')
    expect(markup).not.toContain('<table')
    expect(holder.listPeoplePage).not.toHaveBeenCalled()
  })
})

describe('/people — structural pins (the spec Never rules + cacheComponents)', () => {
  const source = readFileSync(PAGE_FILE, 'utf8')

  it('the page is a SERVER component — server-side pagination is structural', () => {
    // No 'use client' anywhere in the page: the ?page= links are the only
    // interactive surface (no client-side pagination, spec 2.1 Never rule).
    expect(source).not.toContain("'use client'")
    expect(source).not.toContain('"use client"')
    // The route reads searchParams (Promise) inside the boundary component.
    expect(source).toContain('await searchParams')
  })

  it('the shell wires searchParams straight into the boundary child', () => {
    // Direct invocation (the shell is a sync component): the Suspense
    // boundary receives a non-empty fallback and forwards the very same
    // searchParams promise to the data section — no re-wrapping, no drop.
    const searchParams = Promise.resolve({ page: '2' })
    const shell = PeoplePage({ searchParams }) as unknown as ReactElement<{
      fallback: ReactElement
      children: ReactElement<{ searchParams: Promise<unknown> }>
    }>
    expect(shell.props.children.props.searchParams).toBe(searchParams)
    expect(shell.props.fallback, 'the fallback is non-empty markup (static-shell validation)').toBeTruthy()
  })

  it('the default export is a thin Suspense shell — the boundary is the cacheComponents contract', () => {
    // cacheComponents: runtime data outside <Suspense> blocks prerendering
    // (the dead-URI build gate). The page wraps the data section in a
    // boundary with a non-empty fallback; the default export itself touches
    // no runtime data (spec 2.1: /people never resolves a context at build).
    expect(source).toContain('<Suspense')
    expect(source).toContain('fallback={<DirectoryFallback />}')
    const defaultExport = source.slice(source.indexOf('export default function PeoplePage'))
    expect(defaultExport, 'the default export is the last declaration').not.toBe('')
    expect(defaultExport).not.toContain('resolveAssemblyContext')
    expect(defaultExport).not.toContain('listPeoplePage')
    expect(defaultExport).not.toContain('await searchParams')
  })
})
