// Story 2.1 — the /people route: the member directory (FR-5). A SERVER
// component inside (shell): guarded by the frozen proxy (the matcher is
// untouched — AD-10's crawl auto-covers the new route), light theme and TopNav
// come from the layout. Server-side pagination via ?page= (spec 2.1 Never
// rule: no client-side pagination).
//
// cacheComponents (Next 16): the route prerenders a static shell while the
// directory streams in — every runtime access of the route (searchParams, the
// Assembly context, the directory query) lives inside PeopleDirectory, behind
// the page's <Suspense> boundary, exactly the (shell) layout's ShellNav
// pattern. That boundary is what keeps the dead-URI build gate green: the
// build never resolves a context (spec 2.1 Verification), and a streamed
// boundary is also what makes ?page= navigation non-blocking.
//
// Assembly-unseeded (spec 2.1 I/O matrix): resolveAssemblyContext() throws a
// named AssemblyError whose message already carries the seed command —
// PeopleDirectory renders it in an honest error card (no crash, no fake
// data). Any other throw propagates (a named refusal is for the named
// failure only).
import { Suspense } from 'react'
import { AssemblyError, resolveAssemblyContext } from '@/core/assembly'
import type { AddPersonTagOption } from '@/features/people/components/add-person-modal'
import { AddPersonModal } from '@/features/people/components/add-person-modal'
import type { TagPillView } from '@/features/people/components/directory-table'
import { DirectoryTable } from '@/features/people/components/directory-table'
import { DirectoryToolbar } from '@/features/people/components/directory-toolbar'
import {
  buildDirectoryHref,
  directoryRangeText,
  formatCount,
  listPeoplePage,
  parseDirectoryFilters,
  parsePageParam,
} from '@/features/people/queries'
// Story 2.3 — cross-surface reads compose HERE, at the app layer (the spec's
// Always rule: "app may import any feature's queries"). The tags feature owns
// the tag vocabulary and its token→class map; the people feature owns tagIds
// and the pill/chip chrome. Neither imports the other.
import { tagChipSelectedClassName, tagPillClassName } from '@/features/tags/components/tag-styles'
import { listTagSummaries, type TagSummary } from '@/features/tags/queries'

const HEADER_TITLE_CLASS = 'text-3xl font-bold text-ink-900'
const HEADER_COUNT_CLASS = 'text-sm text-ink-600 tabular-nums'
const HEADER_CLASS = 'flex flex-wrap items-center justify-between gap-4'
const HEADER_LEFT_CLASS = 'flex items-baseline gap-4'
const ERROR_CARD_CLASS = 'rounded-card border border-line bg-card p-6'
const ERROR_TITLE_CLASS = 'text-2xl font-bold text-ink-900'
const ERROR_BODY_CLASS = 'mt-2 text-sm text-ink-600'
const FALLBACK_CARD_CLASS = 'rounded-card border border-line bg-card p-8 text-center'
const FALLBACK_TEXT_CLASS = 'text-base font-semibold text-ink-600'

type PeoplePageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

/** The chips/pills join's two prop surfaces, resolved in ONE pass. */
export interface PeopleTagJoin {
  /** The directory's pill column: tag id → name + the tags feature's pill classes. */
  tagPillsByTagId: Record<string, TagPillView>
  /** The Add Person chips: the selected fill rides each option. */
  tagOptions: AddPersonTagOption[]
}

/**
 * The chips/pills join (Story 2.3), extracted PURE and exported so the wiring
 * itself is pinned (people-page.test.ts — the FR-13 chips half): ONE live-tag
 * summary maps to BOTH surfaces — the directory's pill entry (name +
 * tagPillClassName's classes) and the Add Person chip option (name +
 * tagChipSelectedClassName's classes). The app layer owns this mapping: the
 * zone wall forbids either feature from importing the other, and the features
 * never import this module — the resolved class strings travel as props.
 */
export function buildTagJoin(summaries: readonly TagSummary[]): PeopleTagJoin {
  const tagPillsByTagId: Record<string, TagPillView> = {}
  const tagOptions: AddPersonTagOption[] = []
  for (const summary of summaries) {
    tagPillsByTagId[summary.id] = {
      name: summary.name,
      className: tagPillClassName(summary.color),
    }
    tagOptions.push({
      id: summary.id,
      name: summary.name,
      selectedClassName: tagChipSelectedClassName(summary.color),
    })
  }
  return { tagPillsByTagId, tagOptions }
}

/**
 * The directory data section — the route's WHOLE runtime surface (searchParams
 * → page, Assembly context, the paginated query), inside the page's Suspense
 * boundary: the static shell prerenders at build, this streams at request
 * time. The header (title + count + gold CTA) and the table travel together
 * so the count and the rows never disagree.
 */
export async function PeopleDirectory({ searchParams }: PeoplePageProps) {
  const params = await searchParams
  const page = parsePageParam(params.page)
  // Story 2.4: the URL filter state, parsed once (garbage→default) and shared
  // by the query, the toolbar and the pagination hrefs — one state, no drift.
  const filters = parseDirectoryFilters(params)

  let context
  try {
    context = await resolveAssemblyContext()
  } catch (error) {
    if (error instanceof AssemblyError) {
      // Honest error card: the resolver's message names the seed command.
      return (
        <section className={ERROR_CARD_CLASS} role="alert">
          <h1 className={ERROR_TITLE_CLASS}>People</h1>
          <p className={ERROR_BODY_CLASS}>{error.message}</p>
        </section>
      )
    }
    throw error
  }

  // The directory page and the LIVE tag summaries read in PARALLEL (both
  // depend only on the context — the /tags page parallelizes its four reads
  // the same way; two sequential round-trips would be one too many).
  const [view, summaries] = await Promise.all([
    listPeoplePage(context, { page, filters }),
    listTagSummaries(context),
  ])
  // The pill/chip join (Story 2.3): the PURE mapping above turns the summaries
  // into both surfaces' props. Deleted tags are absent from the vocabulary, so
  // their pills vanish at render; a row's unresolvable id renders nothing
  // (inert). Empty vocabulary → no pills and the chips group omitted.
  const { tagPillsByTagId, tagOptions } = buildTagJoin(summaries)

  return (
    <>
      <header className={HEADER_CLASS}>
        <div className={HEADER_LEFT_CLASS}>
          <h1 className={HEADER_TITLE_CLASS}>People</h1>
          {/* The handoff's count ("2,384") through the pure thousands-separator
              helper — locale formatting is lint-banned repo-wide. */}
          <span className={HEADER_COUNT_CLASS}>{formatCount(view.total)}</span>
        </div>
        {/* The gold "+ Add Person" CTA mounts the shared UX-DR6 modal. */}
        <AddPersonModal tagOptions={tagOptions} />
      </header>
      {/* Story 2.4: the toolbar composes the tags vocabulary at the app layer
          ({id, name} rows — the zone wall: the toolbar never imports tags) and
          the parsed filter state; the header count above is view.total, the
          FILTERED total, so count and rows never disagree. */}
      <DirectoryToolbar
        filters={filters}
        tags={summaries.map(({ id, name }) => ({ id, name }))}
      />
      <DirectoryTable
        rows={view.rows}
        total={view.total}
        page={view.page}
        pageCount={view.pageCount}
        rangeText={directoryRangeText(view)}
        filters={filters}
        tagPillsByTagId={tagPillsByTagId}
        // Story 2.5: the href the rows' ?back= carries — the SAME builder the
        // pagination rides, so "< People" restores filters + page verbatim.
        directoryHref={buildDirectoryHref(filters, { page: view.page })}
      />
    </>
  )
}

/**
 * The static shell's fallback — a token-consistent skeleton the boundary
 * streams into (cacheComponents validates a non-empty static shell; this is
 * it). Replaced wholesale when the directory arrives.
 */
function DirectoryFallback() {
  return (
    <>
      <header className={HEADER_CLASS}>
        <h1 className={HEADER_TITLE_CLASS}>People</h1>
      </header>
      <div className={FALLBACK_CARD_CLASS}>
        <p className={FALLBACK_TEXT_CLASS}>Loading the member directory…</p>
      </div>
    </>
  )
}

export default function PeoplePage({ searchParams }: PeoplePageProps) {
  return (
    <Suspense fallback={<DirectoryFallback />}>
      <PeopleDirectory searchParams={searchParams} />
    </Suspense>
  )
}
