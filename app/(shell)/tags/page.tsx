// Story 2.3 — the /tags route: the tag board (screen-tags.png). A SERVER
// component inside (shell): guarded by the frozen proxy (the matcher is
// untouched — AD-10's crawl auto-derives the route from app/ and covers it),
// light theme and TopNav come from the layout.
//
// cacheComponents (Next 16): the route prerenders a static shell while the
// board streams in — every runtime access (the Assembly context, the folder/
// tag listing, the member-count aggregation, the register size) lives inside
// TagsBoardSection, behind the page's <Suspense> boundary, exactly the
// (shell)/people page pattern. That boundary is what keeps the dead-URI build
// gate green: the build never resolves a context.
//
// Cross-surface reads compose HERE (the spec's Always rule): folder/tag
// listing from features/tags/queries, member counts + register size from
// features/people/queries — the app layer may import any feature's queries;
// the features never import each other.
//
// Assembly-unseeded (I/O matrix): resolveAssemblyContext() throws a named
// AssemblyError whose message already carries the seed command —
// TagsBoardSection renders it in an honest error card (no crash, no fake
// data). Any other throw propagates.
import { Suspense } from 'react'
import { connection } from 'next/server'
import { AssemblyError, resolveAssemblyContext } from '@/core/assembly'
import { countPeople, tagMemberCounts } from '@/features/people/queries'
import { TagsBoard } from '@/features/tags/components/tags-board'
import { listTagFolders, listTags } from '@/features/tags/queries'

const ERROR_CARD_CLASS = 'rounded-card border border-line bg-card p-6'
const ERROR_TITLE_CLASS = 'text-2xl font-bold text-ink-900'
const ERROR_BODY_CLASS = 'mt-2 text-sm text-ink-600'
const FALLBACK_CARD_CLASS = 'rounded-card border border-line bg-card p-8 text-center'
const FALLBACK_TEXT_CLASS = 'text-base font-semibold text-ink-600'
const HEADER_CLASS = 'flex flex-wrap items-center justify-between gap-4'
const HEADER_TITLE_CLASS = 'text-3xl font-bold text-ink-900'

/**
 * The board's data section — the route's WHOLE runtime surface (Assembly
 * context, listing, counts), inside the page's Suspense boundary. The member
 * counts merge into the tag rows here: one indexed aggregation maps
 * tagId→count for the whole grid (people/queries.tagMemberCounts); tags the
 * aggregation has never seen count 0 (a fresh tag — the I/O matrix's
 * "card appears with count 0").
 */
export async function TagsBoardSection() {
  // connection() marks this boundary dynamic (request-time), exactly like
  // /people's `await searchParams` does for it: WITHOUT a recognized dynamic
  // access, Next would try to prerender the Mongo reads at build time — and
  // the driver's internal clock trips the cacheComponents unstable-value
  // gate (blocking-prerender-current-time). The dead-URI posture demands it:
  // the build never resolves a context.
  await connection()
  let context
  try {
    context = await resolveAssemblyContext()
  } catch (error) {
    if (error instanceof AssemblyError) {
      // Honest error card: the resolver's message names the seed command.
      return (
        <section className={ERROR_CARD_CLASS} role="alert">
          <h1 className={ERROR_TITLE_CLASS}>Tags</h1>
          <p className={ERROR_BODY_CLASS}>{error.message}</p>
        </section>
      )
    }
    throw error
  }

  const [folders, tags, memberCounts, totalPeople] = await Promise.all([
    listTagFolders(context),
    listTags(context),
    tagMemberCounts(context),
    countPeople(context),
  ])
  const cards = tags.map((tag) => ({
    ...tag,
    memberCount: memberCounts.get(tag.id) ?? 0,
  }))

  return (
    <TagsBoard
      folders={folders}
      tags={cards}
      totalTags={tags.length}
      totalPeople={totalPeople}
    />
  )
}

/**
 * The static shell's fallback — a token-consistent skeleton the boundary
 * streams into (cacheComponents validates a non-empty static shell; this is
 * it). Replaced wholesale when the board arrives.
 */
function TagsFallback() {
  return (
    <>
      <header className={HEADER_CLASS}>
        <h1 className={HEADER_TITLE_CLASS}>Tags</h1>
      </header>
      <div className={FALLBACK_CARD_CLASS}>
        <p className={FALLBACK_TEXT_CLASS}>Loading the tag board…</p>
      </div>
    </>
  )
}

export default function TagsPage() {
  return (
    <Suspense fallback={<TagsFallback />}>
      <TagsBoardSection />
    </Suspense>
  )
}
