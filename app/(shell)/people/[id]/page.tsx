// Story 2.5 — the /people/:id route: the person-360 profile (screen-person-
// profile.png). A SERVER component inside (shell): guarded by the frozen proxy
// (AD-10's crawl derives the dynamic route from app/ and auto-covers it), light
// theme and TopNav come from the layout.
//
// cacheComponents (Next 16): the route prerenders a static shell while the
// profile streams in — every runtime access (the id, the back param, the
// Assembly context, the scoped read) lives inside PeopleProfile, behind the
// page's <Suspense> boundary, exactly the /people pattern. `await params` /
// `await searchParams` are the dynamic boundary the dead-URI build accepts
// (the spec Code Map: the [id] page's `await params` is the same shape as
// /people's `await searchParams`).
//
// The build's trip and its two sanctioned responses: the FIRST build failed
// CLIENT_HOOK_DYNAMIC — not on a Mongo read, but because this is the app's
// FIRST dynamic segment: the (shell) layout's Suspense fallback renders
// TopNav, whose usePathname() is runtime-only URL data (a static route
// resolves it at build time; /people/[id] cannot). Hence:
//   - `export const instant = false` (the framework's [block] fix, the
//     migration guide's incremental-adoption path): this segment may block.
//     Set on the PAGE, not the layout — a layout-level false would opt the
//     WHOLE app out of static-shell validation. The route still prerenders
//     and streams (the build table shows ◐, /people's posture).
//   - connection() inside the boundary: the spec's recorded dead-URI
//     fallback — the explicit request-time marker keeping the Mongo reads
//     out of the build prerender (the /tags page's pattern).
//
// The read (spec 2.5 Always, extended by 2.6): ONE Assembly-scoped person
// document (getPersonProfile) + the live tag vocabulary + the Notebook
// timeline (listNotesForPerson — empty, never a throw, on a malformed id), in
// parallel. A malformed, missing or foreign-Assembly id renders the honest
// role="alert" not-found card (the AssemblyError-card doctrine) — never a 500,
// never notFound() (no precedent in the repo).
//
// Recorded Decisions (spec 2.5 Design Notes) — the surfaces OMITTED below:
//   - the tab strip (Overview/Attendance/Giving/Notebook/Files): ZERO
//     interactions in prototype_graph.json and the AC stacks the sections as
//     page content;
//   - Edit / Text▾: no story owns them anywhere in the 59-story map (the
//     dead-button ban) — omitted at their site in profile-header.tsx;
//   - the Address row + right-column annotations: no field/semantics in the
//     model — omitted at their site in profile-header.tsx;
//   - Groups/Contributions/Attendance data models: Epics 3/5/6 own that
//     exactness — those sections render honest-empty. The Notebook joined
//     them with Story 2.6: the timeline read rides the same Promise.all and
//     the section renders the notes timeline + its live + New note trigger.
import { Suspense } from 'react'
import { connection } from 'next/server'
import { formatCount } from '@/components/ui/format-count'
import { AssemblyError, resolveAssemblyContext } from '@/core/assembly'
import { AddNoteTrigger } from '@/features/people/components/add-note-modal'
import { NotesTimeline } from '@/features/people/components/notes-timeline'
import { AddTagTrigger, ADD_TAG_TITLE_ID } from '@/features/people/components/add-tag-overlay'
import { PeopleBackLink, ProfileHeader } from '@/features/people/components/profile-header'
import { getPersonProfile, listNotesForPerson, peopleBackHref } from '@/features/people/queries'
import { listTagSummaries } from '@/features/tags/queries'
// The chips/pills join is extracted PURE and exported from /people's page so
// the wiring itself stays pinned in ONE place (people-page.test.ts); the app
// layer owns the mapping — the features never import each other.
import { buildTagJoin } from '../page'

// The framework's [block] fix for the CLIENT_HOOK_DYNAMIC build trip (the
// (shell) layout's fallback TopNav + usePathname on the app's first dynamic
// segment — see the header). Page-level, NOT layout-level: a layout false
// would opt the whole app out of static-shell validation.
export const instant = false

const ERROR_CARD_CLASS = 'rounded-card border border-line bg-card p-6'
const ERROR_TITLE_CLASS = 'text-2xl font-bold text-ink-900'
const ERROR_BODY_CLASS = 'mt-2 text-sm text-ink-600'
const STACK_CLASS = 'mt-6 flex flex-col gap-6'
const SECTION_CARD_CLASS = 'rounded-card border border-line bg-card p-6'
const SECTION_LABEL_CLASS = 'text-xs font-semibold uppercase tracking-wide text-ink-600'
const SECTION_BODY_CLASS = 'mt-2 text-sm text-ink-600'
const SECTION_GRID_CLASS = 'grid grid-cols-1 gap-4 lg:grid-cols-3'
const FALLBACK_CARD_CLASS = 'rounded-card border border-line bg-card p-8 text-center'
const FALLBACK_TEXT_CLASS = 'text-base font-semibold text-ink-600'

// The AC's honest-empty copy (epics.md Story 2.5): the sections say
// "nothing recorded yet" until their epics' data exists — 5.5 asserts the
// contributions exactness, 6.5 the attendance one; Groups waits on E3. The
// Notebook section left this family with Story 2.6: its timeline renders the
// same copy as the zero-notes state (the frozen string, kept verbatim).
const HONEST_EMPTY_COPY = 'Nothing recorded yet'
const HONEST_EMPTY_SECTIONS: readonly string[] = ['Groups', 'Contributions', 'Attendance']

type PeopleProfilePageProps = {
  params: Promise<{ id: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

/**
 * The profile's data section — the route's WHOLE runtime surface, inside the
 * page's Suspense boundary: the static shell prerenders at build, this streams
 * at request time.
 */
export async function PeopleProfile({ params, searchParams }: PeopleProfilePageProps) {
  // The dead-URI guard — the spec Code Map's recorded fallback (the build did
  // trip, though not on a read): the explicit request-time marker keeps EVERY
  // access below out of the build prerender, the /tags page's pattern. (The
  // CLIENT_HOOK_DYNAMIC trip itself was the layout's TopNav/usePathname on the
  // app's first dynamic segment — fixed by `instant = false` above.)
  await connection()
  const { id } = await params
  const query = await searchParams
  // The open-redirect guard (spec 2.5 Always): the "< People" href is the
  // row-carried directory href ONLY when it is a /people-prefixed relative
  // href; anything crafted falls back to the plain directory.
  const back = peopleBackHref(query.back)

  let context
  try {
    context = await resolveAssemblyContext()
  } catch (error) {
    if (error instanceof AssemblyError) {
      // Honest error card: the resolver's message names the seed command.
      return (
        <section className={ERROR_CARD_CLASS} role="alert">
          <h1 className={ERROR_TITLE_CLASS}>Member</h1>
          <p className={ERROR_BODY_CLASS}>{error.message}</p>
        </section>
      )
    }
    throw error
  }

  // The scoped person read, the LIVE tag summaries and the Notebook timeline
  // in PARALLEL (all three depend only on the context — the /people page
  // parallelizes its two reads the same way). The notes read is empty-and-
  // never-throwing on a malformed id, so the not-found card below still owns
  // person-level failure.
  const [profile, summaries, notes] = await Promise.all([
    getPersonProfile(context, id),
    listTagSummaries(context),
    listNotesForPerson(context, id),
  ])

  if (profile === null) {
    // The honest not-found card (the I/O matrix's "Not found" row): malformed,
    // missing or another Assembly's id all land here — no 500, no notFound().
    return (
      <section className={ERROR_CARD_CLASS} role="alert">
        <h1 className={ERROR_TITLE_CLASS}>No member matches this link</h1>
        <p className={ERROR_BODY_CLASS}>
          This link does not point at a member in this assembly&apos;s register — the record may
          have been removed, or it belongs to another assembly.
        </p>
        <div className="mt-4">
          <PeopleBackLink href={back} />
        </div>
      </section>
    )
  }

  // The pill/chip join (the /people page's pure helper): the summaries become
  // both surfaces' props. Deleted tags are absent from the vocabulary, so
  // their pills vanish at render; an unresolvable id renders nothing (inert).
  const { tagPillsByTagId, tagOptions } = buildTagJoin(summaries)
  const livePills = profile.person.tagIds.flatMap((tagId) => {
    const pill = tagPillsByTagId[tagId]
    return pill === undefined ? [] : [pill]
  })

  return (
    <>
      <ProfileHeader
        person={profile.person}
        householdMates={profile.householdMates}
        backHref={back}
        tagPillsByTagId={tagPillsByTagId}
        tagOptions={tagOptions}
      />
      {/* Stacked as page content (the AC's sections — NO tab strip: Recorded
          Decision). Tags live with their count and the PNG's secondary
          "+ Add tag" trigger (omitted with an empty vocabulary); the rest are
          honest-empty until their epics' data exists. */}
      <div className={STACK_CLASS}>
        <section className={SECTION_CARD_CLASS}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className={SECTION_LABEL_CLASS}>Tags ({formatCount(livePills.length)})</p>
            <AddTagTrigger
              personId={profile.person.id}
              currentTagIds={profile.person.tagIds}
              tagOptions={tagOptions}
              label="+ Add tag"
              variant="secondary"
              titleId={ADD_TAG_TITLE_ID}
            />
          </div>
          {livePills.length > 0 ? (
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {profile.person.tagIds.map((tagId) => {
                const pill = tagPillsByTagId[tagId]
                if (pill === undefined) return null
                return (
                  <span key={tagId} className={pill.className}>
                    {pill.name}
                  </span>
                )
              })}
            </div>
          ) : (
            <p className={SECTION_BODY_CLASS}>No tags yet</p>
          )}
        </section>

        <div className={SECTION_GRID_CLASS}>
          {HONEST_EMPTY_SECTIONS.map((label) => (
            <section key={label} className={SECTION_CARD_CLASS}>
              <p className={SECTION_LABEL_CLASS}>{label}</p>
              <p className={SECTION_BODY_CLASS}>{HONEST_EMPTY_COPY}</p>
            </section>
          ))}
        </div>

        {/* The Notebook (Story 2.6): the notes timeline (server component,
            props-driven — newest-first, gold accent on the newest entry, the
            frozen honest copy as its zero-notes state) + the live "+ New
            note" trigger (the PNG's full-width primary) mounting the composer
            on the shared primitive. The disabled slot 2.5 carried is gone. */}
        <section className={SECTION_CARD_CLASS}>
          <p className={SECTION_LABEL_CLASS}>Notebook</p>
          <NotesTimeline notes={notes} />
          <div className="mt-4">
            <AddNoteTrigger personId={profile.person.id} />
          </div>
        </section>
      </div>
    </>
  )
}

/**
 * The static shell's fallback — a token-consistent skeleton the boundary
 * streams into (cacheComponents validates a non-empty static shell; this is
 * it). Replaced wholesale when the profile arrives.
 */
function ProfileFallback() {
  return (
    <>
      <div className="mb-4">
        <p className="text-sm font-semibold text-indigo-700">‹ People</p>
      </div>
      <div className={FALLBACK_CARD_CLASS}>
        <p className={FALLBACK_TEXT_CLASS}>Loading member profile…</p>
      </div>
    </>
  )
}

export default function PeopleProfilePage({ params, searchParams }: PeopleProfilePageProps) {
  return (
    <Suspense fallback={<ProfileFallback />}>
      <PeopleProfile params={params} searchParams={searchParams} />
    </Suspense>
  )
}
