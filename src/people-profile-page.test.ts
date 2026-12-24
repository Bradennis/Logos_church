// Story 2.5 — the /people/[id] page's pins. The page lives outside src/
// (vitest's include is src/**/*.test.{ts,tsx}), so — like people-page.test.ts —
// the pin file lives at the src/ root and reaches across. FUNCTIONAL: the
// Assembly resolver, the scoped person read and the tag vocabulary are
// stub-injected (vi.mock, resolved-module-id based — the page's
// '@/features/people/queries' and the table's '../queries' are the same
// module), everything else renders for real. The live-browser check remains the
// other half (the AD-10 crawl auto-covers /people/sample → 3xx).
//
// Mocked: the Assembly resolver (context + its AssemblyError), getPersonProfile
// (one world), listTagSummaries (the vocabulary), next/link (plain anchor —
// top-nav.test.tsx precedent), and the Next-runtime seams the action module
// imports (headers/cache/auth) so the header's triggers render without a Next
// server. peopleBackHref stays REAL: the guard is the point of the back pin.
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createElement } from 'react'
import type { ReactElement, ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AssemblyContext } from '@/core/assembly'
import { AssemblyError } from '@/core/assembly'
import type { NoteView, PersonProfileView } from '@/features/people/queries'

// The one Next-runtime hook the overlay's CTA reads (useFormStatus) — the
// add-person-modal.test.tsx stub, so the directly-rendered overlay below has a
// pending state without a Next server.
vi.mock('react-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-dom')>()
  return {
    ...actual,
    useFormStatus: () => ({ pending: false, data: null, method: null, action: null }),
  }
})

const CTX: AssemblyContext = {
  assemblyId: '507f1f77bcf86cd799439011',
  code: 'PROFILE-A',
  name: 'Assembly A',
  level: 'assembly',
}

const PERSON_ID = '507f1f77bcf86cd799439021'
const TAG_LIVE = '507f1f77bcf86cd799439031'
// A tag id the vocabulary never resolves: the profile's pills must stay inert
// for it (the directory's inert-id doctrine, profile side).
const TAG_DEAD = '507f1f77bcf86cd7994390ff'

const holder = vi.hoisted(() => ({
  resolveAssemblyContext: vi.fn(),
  getPersonProfile: vi.fn(),
  listTagSummaries: vi.fn(),
  // Story 2.6: the Notebook timeline read (the page's Promise.all third leg).
  listNotesForPerson: vi.fn(),
}))

vi.mock('@/core/assembly', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/core/assembly')>()
  return { ...actual, resolveAssemblyContext: holder.resolveAssemblyContext }
})

vi.mock('@/features/people/queries', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/people/queries')>()
  return {
    ...actual,
    getPersonProfile: holder.getPersonProfile,
    listNotesForPerson: holder.listNotesForPerson,
  }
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
// connection() is the page boundary's request-time marker (the dead-URI
// guard) — a Next-runtime seam like headers/cache: outside a request it
// throws, so the test seat stubs it to a no-op.
vi.mock('next/server', () => ({ connection: vi.fn() }))
vi.mock('next/link', async () => {
  const { createElement } = await import('react')
  // Plain anchor: the back link only passes href/className/children.
  return {
    default: (props: { href: string; className?: string; children?: ReactNode }) =>
      createElement('a', { href: props.href, className: props.className }, props.children),
  }
})

const { default: PeopleProfilePage, PeopleProfile } = await import(
  '../app/(shell)/people/[id]/page'
)
const { AddTagOverlay, TAG_PERSON_TITLE_ID } = await import(
  '@/features/people/components/add-tag-overlay'
)
const { tagChipSelectedClassName } = await import('@/features/tags/components/tag-styles')

const PAGE_FILE = fileURLToPath(new URL('../app/(shell)/people/[id]/page.tsx', import.meta.url))
// The header's SECOND trigger site (the gold "Tag Person" CTA) — the
// structural pins below read both sources.
const HEADER_FILE = fileURLToPath(
  new URL('../src/features/people/components/profile-header.tsx', import.meta.url),
)

// Story 2.6: the timeline's seed rows. createdAt values sit well past 24h
// from the run clock, so formatNoteTime's "Mon D" arm is deterministic.
const NOTE_NEW = '2026-11-12T09:00:00.000Z'
const NOTE_OLD = '2026-11-03T09:00:00.000Z'

function note(overrides: Partial<NoteView> = {}): NoteView {
  return {
    id: '507f1f77bcf86cd799439041',
    personId: PERSON_ID,
    body: 'Met re: baptism interest. Loves scripture.',
    authorKind: 'staff',
    authorName: 'Pastor Awuah',
    createdAt: NOTE_NEW,
    ...overrides,
  }
}

function profile(overrides: Partial<PersonProfileView> = {}): PersonProfileView {
  return {
    person: {
      id: PERSON_ID,
      firstName: 'Grace',
      lastName: 'Osei-Mensah',
      email: 'grace.osei@mail.com',
      phone: '233245550142',
      status: 'member',
      joinedAt: '2019-03-14T00:00:00.000Z',
      householdName: 'Osei-Mensah Family',
      tagIds: [TAG_LIVE, TAG_DEAD],
    },
    // Name-only chips (the Recorded Decision): a mate, never a relationship
    // suffix; the seed also pins that the page renders what the query sent.
    householdMates: [{ id: '507f1f77bcf86cd799439022', name: 'Samuel Osei-Mensah' }],
    ...overrides,
  }
}

// The profile section is the async server component (the page is its thin
// Suspense shell) — the test awaits it like the router does, then renders the
// element it resolved (people-page.test.ts's renderDirectoryAsync shape).
async function renderProfileAsync(
  id: string,
  searchParams: Record<string, string | string[] | undefined> = {},
): Promise<string> {
  return renderToStaticMarkup(
    await PeopleProfile({
      params: Promise.resolve({ id }),
      searchParams: Promise.resolve(searchParams),
    }),
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  holder.resolveAssemblyContext.mockResolvedValue(CTX)
  holder.getPersonProfile.mockResolvedValue(profile())
  // The live vocabulary: one resolvable id (the seeded row's first tag) and
  // the dead id deliberately absent (inert, no pill).
  holder.listTagSummaries.mockResolvedValue([
    { id: TAG_LIVE, name: 'Member', color: 'indigo-700' },
  ])
  // Story 2.6: the zero-notes default — the honest-empty state (the frozen
  // copy's zero-notes home); the timeline describe seeds rows per pin.
  holder.listNotesForPerson.mockResolvedValue([])
})

describe('/people/[id] — the header card (screen-person-profile.png)', () => {
  it('renders the avatar, the status-since subline and the contact rows when present', async () => {
    const markup = await renderProfileAsync(PERSON_ID)
    expect(markup).toContain('Grace Osei-Mensah')
    // The profile's subline formula: "<Status label> since <Mon YYYY>".
    expect(markup).toContain('Member since Mar 2019')
    expect(markup).toContain('>GO<')
    expect(markup).toContain('grace.osei@mail.com')
    expect(markup).toContain('233245550142')
  })

  it('omits the Email / Mobile / Household rows ENTIRELY when the row lacks them', async () => {
    // The "when present" contract's ABSENT side: the default seed carries
    // every field, so inverted guards (=== undefined flipped, or the rows
    // rendered unconditionally) would ship empty labeled rows with the
    // present-side pin green. The helper takes Partial<PersonProfileView>:
    // one override seed without email/phone/householdMates.
    holder.getPersonProfile.mockResolvedValue(
      profile({
        person: { ...profile().person, email: undefined, phone: undefined },
        householdMates: [],
      }),
    )
    const markup = await renderProfileAsync(PERSON_ID)
    // No labeled rows, no values, no chips row — absence, not emptiness.
    expect(markup).not.toContain('>Email<')
    expect(markup).not.toContain('grace.osei@mail.com')
    expect(markup).not.toContain('>Mobile<')
    expect(markup).not.toContain('233245550142')
    expect(markup).not.toContain('Household:')
    expect(markup).not.toContain('Samuel Osei-Mensah')
    // The rest of the card is untouched (the subline keeps its household
    // name — that rides person.householdName, not the chips row).
    expect(markup).toContain('Grace Osei-Mensah')
    expect(markup).toContain('Member since Mar 2019')
  })

  it('renders the live tag pills (inert ids render nothing) and the name-only household chips', async () => {
    const markup = await renderProfileAsync(PERSON_ID)
    expect(markup).toContain('>Member</span>')
    expect(markup).toContain('bg-indigo-700 text-white')
    // The dead id is inert: exactly one pill chrome on the whole card + the
    // section's repeat of it (header card + Tags section = 2).
    expect(markup.match(/rounded-pill/g)?.length).toBe(3)
    // Household chips: the mate's NAME, never a relationship/age suffix.
    expect(markup).toContain('Samuel Osei-Mensah')
    expect(markup).not.toContain('(husband)')
    expect(markup).not.toContain('(son')
  })

  it('renders the membership placeholder 0% and the gold Tag Person CTA', async () => {
    const markup = await renderProfileAsync(PERSON_ID)
    expect(markup).toContain('>Membership<')
    expect(markup).toContain('>0%<')
    expect(markup).toContain('>Tag Person<')
    expect(markup).toContain('bg-gold')
    // The Tags section's count + the PNG's secondary trigger.
    expect(markup).toContain('Tags (1)')
    expect(markup).toContain('+ Add tag')
  })

  it('the "< People" link rides the validated back href verbatim (filters + page intact)', async () => {
    const markup = await renderProfileAsync(PERSON_ID, { back: '/people?q=osa&page=2' })
    // The rendered HTML escapes & inside attribute values (&amp;) — the pin
    // reads the URL as the browser sees it.
    expect(markup).toContain('href="/people?q=osa&amp;page=2"')
    expect(markup).toContain('‹ People')
  })

  it('a crafted back falls back to /people (the open-redirect guard, FR-8)', async () => {
    const markup = await renderProfileAsync(PERSON_ID, { back: 'https://evil.example' })
    expect(markup).toContain('href="/people"')
    expect(markup).not.toContain('evil.example')
    const crafted = await renderProfileAsync(PERSON_ID, { back: '//evil.example' })
    expect(crafted).toContain('href="/people"')
  })

  it('the overlay the page mounts opens pre-selected on the person\'s current tags', async () => {
    // The OVERLAY's half of the pre-selection contract: seeded with
    // currentTagIds, the chips open pre-selected. NOTE — this renders
    // AddTagOverlay DIRECTLY with hand-built props: it pins the overlay's
    // seeding ONLY. A prop dropped at EITHER trigger site (profile-header's
    // "Tag Person", the page's "+ Add tag") would still pass here — the
    // page-site half is the structural pin below (source contains).
    // (createElement, not JSX: the spec pins this pin file as .ts, outside
    // vitest's JSX transform.)
    const markup = renderToStaticMarkup(
      createElement(AddTagOverlay, {
        personId: PERSON_ID,
        currentTagIds: profile().person.tagIds,
        tagOptions: [
          {
            id: TAG_LIVE,
            name: 'Member',
            selectedClassName: tagChipSelectedClassName('indigo-700'),
          },
        ],
        onClose: () => undefined,
        titleId: TAG_PERSON_TITLE_ID,
      }),
    )
    const input = markup.match(/<input[^>]*value="507f1f77bcf86cd799439031"[^>]*>/)?.[0] ?? ''
    expect(input, 'the live tag\'s checkbox exists').not.toBe('')
    expect(input).toContain('checked=""')
  })
})

describe('/people/[id] — the stacked sections (honest-empty until their epics)', () => {
  it('renders Groups/Contributions/Attendance/Notebook honest-empty with the AC copy', async () => {
    const markup = await renderProfileAsync(PERSON_ID)
    for (const label of ['Groups', 'Contributions', 'Attendance', 'Notebook']) {
      expect(markup).toContain(label)
    }
    // The AC's exact copy, four times (one per honest-empty section).
    expect(markup.match(/Nothing recorded yet/g)?.length).toBe(4)
    // NO tab strip: the Recorded Decision stacks the sections as page content
    // (the PNG's Overview/Attendance/Giving/Notebook/Files tabs have ZERO
    // interactions in prototype_graph.json).
    expect(markup).not.toContain('Overview')
  })

  it('renders + New note LIVE (Story 2.6 wires it; the disabled slot is gone)', async () => {
    const markup = await renderProfileAsync(PERSON_ID)
    // Element-span match: the label text sits AFTER the opening tag's '>', so
    // a single-tag regex can never reach it (the [^>]* trap).
    const buttons = markup.match(/<button\b[^>]*>[\s\S]*?<\/button>/g) ?? []
    const button = buttons.find((candidate) => candidate.includes('+ New note')) ?? ''
    expect(button, 'the + New note trigger exists').not.toBe('')
    // The flip of the 2.5 disabled-with-tooltip pin: no disabled ATTRIBUTE
    // (the base class's `disabled:` prefix is chrome, not the attribute), no
    // tooltip, no reason copy — the PNG's full-width primary, live.
    expect(button).not.toContain('disabled=""')
    expect(button).not.toContain('title=')
    expect(button).not.toContain('Notes are not available yet')
    expect(button).toContain('w-full')
    expect(button).toContain('bg-indigo-700')
  })

  it('an empty vocabulary omits BOTH Add-tag triggers (no dead affordance)', async () => {
    holder.listTagSummaries.mockResolvedValue([])
    const markup = await renderProfileAsync(PERSON_ID)
    expect(markup).not.toContain('Tag Person')
    expect(markup).not.toContain('+ Add tag')
    // The Tags section stays honest: count 0 + the empty copy.
    expect(markup).toContain('Tags (0)')
    expect(markup).toContain('No tags yet')
  })
})

describe('/people/[id] — the Notebook timeline (Story 2.6)', () => {
  it('renders entries newest-first with the bold author line + right-aligned time + body', async () => {
    holder.listNotesForPerson.mockResolvedValue([
      note(),
      note({
        id: '507f1f77bcf86cd799439042',
        authorName: 'Deacon Yeboah',
        body: 'Check-in call after surgery.',
        createdAt: NOTE_OLD,
      }),
    ])
    const markup = await renderProfileAsync(PERSON_ID)
    // The page renders what the read sent (the query owns the sort — pinned
    // in queries.test.ts): the first list entry is the newer note.
    const entries = markup.match(/<li\b[^>]*>[\s\S]*?<\/li>/g) ?? []
    expect(entries).toHaveLength(2)
    expect(entries[0]).toContain('Pastor Awuah')
    expect(entries[0]).toContain('Nov 12')
    expect(entries[0]).toContain('Met re: baptism interest. Loves scripture.')
    expect(entries[1]).toContain('Deacon Yeboah')
    expect(entries[1]).toContain('Nov 3')
    expect(entries[1]).toContain('Check-in call after surgery.')
    // Order: the newer body appears BEFORE the older one in the markup.
    expect(markup.indexOf('Met re: baptism interest')).toBeLessThan(
      markup.indexOf('Check-in call after surgery'),
    )
    // The author line is BOLD (the PNG's structure); the time sits right.
    expect(entries[0]).toContain('font-bold')
    // The notes read rode the context + the raw id.
    expect(holder.listNotesForPerson).toHaveBeenCalledWith(CTX, PERSON_ID)
  })

  it('multi-line bodies survive the render — the whitespace-pre-wrap body keeps stored line breaks', async () => {
    holder.listNotesForPerson.mockResolvedValue([
      note({ body: 'Met re: baptism interest.\nScheduled prep for the Jan cohort.' }),
    ])
    const markup = await renderProfileAsync(PERSON_ID)
    const entries = markup.match(/<li\b[^>]*>[\s\S]*?<\/li>/g) ?? []
    expect(entries).toHaveLength(1)
    // The renderer preserves whitespace: the class rides the body, and the
    // stored line break survives into the markup verbatim — a collapsing <p>
    // would join the two lines into one run (the composer's rows=5 textarea
    // invites exactly this input).
    expect(entries[0]).toContain('whitespace-pre-wrap')
    expect(entries[0]).toContain('Met re: baptism interest.\nScheduled prep for the Jan cohort.')
  })

  it('the newest entry carries the gold accent; older entries the line accent', async () => {
    holder.listNotesForPerson.mockResolvedValue([
      note(),
      note({ id: '507f1f77bcf86cd799439042', createdAt: NOTE_OLD }),
    ])
    const markup = await renderProfileAsync(PERSON_ID)
    const entries = markup.match(/<li\b[^>]*>[\s\S]*?<\/li>/g) ?? []
    expect(entries).toHaveLength(2)
    expect(entries[0]).toContain('border-gold')
    expect(entries[0]).toContain('data-newest')
    expect(entries[1]).toContain('border-line')
    expect(entries[1]).not.toContain('data-newest')
  })

  it('a system-actor note renders the fixed System label, visibly distinct from the staff bold line', async () => {
    holder.listNotesForPerson.mockResolvedValue([
      note({
        authorKind: 'system',
        authorName: 'Should Never Render',
        body: 'Walk-in recorded by the lobby kiosk.',
      }),
    ])
    const markup = await renderProfileAsync(PERSON_ID)
    expect(markup).toContain('>System<')
    expect(markup).toContain('data-note-author="system"')
    // The denormalized name of a system row never renders as an author.
    expect(markup).not.toContain('Should Never Render')
    // The time + body render as a staff note's would.
    expect(markup).toContain('Nov 12')
    expect(markup).toContain('Walk-in recorded by the lobby kiosk.')
  })

  it('zero notes renders the frozen honest copy (the ×4 count keeps holding)', async () => {
    holder.listNotesForPerson.mockResolvedValue([])
    const markup = await renderProfileAsync(PERSON_ID)
    expect(markup).toContain('Nothing recorded yet')
    // Groups/Contributions/Attendance + the Notebook zero-notes state: four.
    expect(markup.match(/Nothing recorded yet/g)?.length).toBe(4)
    // With notes present the Notebook's copy yields to the entries: three.
    holder.listNotesForPerson.mockResolvedValue([note()])
    const withNotes = await renderProfileAsync(PERSON_ID)
    expect(withNotes.match(/Nothing recorded yet/g)?.length).toBe(3)
    expect(withNotes).toContain('Pastor Awuah')
  })
})

describe('/people/[id] — not-found + Assembly unseeded (the honest cards)', () => {
  it('a missing / foreign / malformed id renders the role="alert" not-found card, no 500', async () => {
    holder.getPersonProfile.mockResolvedValue(null)
    const markup = await renderProfileAsync('notanid')
    expect(markup).toContain('role="alert"')
    expect(markup).toContain('No member matches this link')
    // The card still restores the directory.
    expect(markup).toContain('‹ People')
    // No profile chrome leaks behind the card.
    expect(markup).not.toContain('Tag Person')
    expect(markup).not.toContain('Nothing recorded yet')
    // The raw id rode the scoped read untouched (the query owns its honesty).
    expect(holder.getPersonProfile).toHaveBeenCalledWith(CTX, 'notanid')
  })

  it('the resolver\'s AssemblyError renders as an honest error card carrying the seed command', async () => {
    holder.resolveAssemblyContext.mockRejectedValueOnce(
      new AssemblyError(
        'ASSEMBLY_ID "X" does not match any assembly in the "assemblies" collection — seed one with `pnpm seed:assembly --name <name> --code <CODE>`.',
      ),
    )
    const markup = await renderProfileAsync(PERSON_ID)
    expect(markup).toContain('role="alert"')
    expect(markup).toContain('pnpm seed:assembly')
    expect(holder.getPersonProfile).not.toHaveBeenCalled()
  })
})

describe('/people/[id] — structural pins (the spec Never rules + cacheComponents)', () => {
  const source = readFileSync(PAGE_FILE, 'utf8')

  it('the page is a SERVER component — zero JS, links and props only', () => {
    expect(source).not.toContain("'use client'")
    expect(source).not.toContain('"use client"')
    // The boundary reads BOTH dynamic params (the dead-URI build's seam).
    expect(source).toContain('await params')
    expect(source).toContain('await searchParams')
  })

  it('the default export is a thin Suspense shell — the boundary is the cacheComponents contract', () => {
    expect(source).toContain('<Suspense')
    expect(source).toContain('fallback={<ProfileFallback />}')
    const defaultExport = source.slice(source.indexOf('export default function PeopleProfilePage'))
    expect(defaultExport, 'the default export is the last declaration').not.toBe('')
    expect(defaultExport).not.toContain('resolveAssemblyContext')
    expect(defaultExport).not.toContain('getPersonProfile')
    expect(defaultExport).not.toContain('await params')
    expect(defaultExport).not.toContain('await searchParams')
  })

  it('the shell wires params + searchParams straight into the boundary child', () => {
    const params = Promise.resolve({ id: PERSON_ID })
    const searchParams = Promise.resolve({ back: '/people' })
    const shell = PeopleProfilePage({ params, searchParams }) as unknown as ReactElement<{
      fallback: ReactElement
      children: ReactElement<{ params: Promise<unknown>; searchParams: Promise<unknown> }>
    }>
    expect(shell.props.children.props.params).toBe(params)
    expect(shell.props.children.props.searchParams).toBe(searchParams)
    expect(shell.props.fallback, 'the fallback is non-empty markup (static-shell validation)').toBeTruthy()
  })

  it('BOTH Add-tag trigger sites feed the overlay from the row — a dropped prop would ship a tag-WIPING overlay', () => {
    // The pre-selection pin in the header describe renders AddTagOverlay
    // DIRECTLY with hand-built props: it pins the overlay's seeding, NOT
    // either page's wiring. Save REPLACES tagIds (the action's semantics), so
    // a trigger dropping currentTagIds (or personId) ships an overlay whose
    // first Save WIPES the person's tags — with that direct-render pin green.
    // These source pins close the gap at BOTH trigger sites: the page's
    // Tags-section "+ Add tag" and the header's gold "Tag Person" CTA.
    expect(source).toContain('personId={profile.person.id}')
    expect(source).toContain('currentTagIds={profile.person.tagIds}')
    const headerSource = readFileSync(HEADER_FILE, 'utf8')
    expect(headerSource).toContain('personId={person.id}')
    expect(headerSource).toContain('currentTagIds={person.tagIds}')
  })
})
