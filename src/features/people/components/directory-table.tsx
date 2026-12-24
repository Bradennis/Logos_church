// Story 2.1 — the member directory table + pagination (FR-5 + NFR-P1), a
// SERVER component: the pagination is server-side (URL ?page= links — no
// client-side pagination, spec 2.1 Never rule) and the only interactive
// pieces are links. Row pattern per
// design-handoff/screens/screen-people.png: initials avatar, name + subline,
// tag-pill column, last-seen; header row on frost-200; alternating page/card
// rows (handoff AGENTS.md "Tables"). The slot doctrine (Recorded Decisions
// OQ-2) omits what later stories own:
//   - checkbox column + bulk bar      → Story 2.8 (omitted);
//   - tag pills in the TAGS column    → LIVE with Story 2.3: the person's
//     tagIds resolve against the app layer's tag-summary join (pills render
//     from row.tagIds + tagPillsByTagId; unresolvable ids render nothing);
//   - row chevron + row click → profile → LIVE with Story 2.5: one anchor per
//     row (the name cell) whose ::after stretches over the whole row gives
//     whole-row click in zero JS (the PNG's right-edge "›" cell renders
//     aria-hidden); the href carries the person id plus the ENCODED directory
//     href as ?back= (peopleBackHref validates it on the profile).
//   - filter toolbar / search field   → LIVE with Story 2.4: the page mounts
//     directory-toolbar above this table; the pagination hrefs below carry
//     the filter set as a prop and swap only `page` (buildDirectoryHref).
//   - numbered page pills             → still omitted (2.4 pins the en-dash
//     range + prev/next carrying filters; the numbered pills stay undesigned).
// Last seen renders "—" until Epic 5's attendance data exists (spec 2.1 AC:
// honest, never faked). Story 2.2: the name subline appends the Member's
// household (row.householdName, the page's indexed join) when one exists —
// UJ-1's same-surname disambiguator; household-less rows keep 2.1's copy.
import Link from 'next/link'
import {
  buildDirectoryHref,
  hasActiveDirectoryFilters,
  personInitials,
  personSubline,
  type PeopleFilters,
  type PersonRow,
} from '../queries'

const TABLE_WRAP_CLASS = 'overflow-hidden rounded-card border border-line'
const TABLE_CLASS = 'w-full border-collapse text-left'
const HEAD_ROW_CLASS = 'bg-frost-200 text-xs font-semibold uppercase tracking-wide text-ink-600'
const CELL_CLASS = 'px-6 py-3'
const ROW_CARD_CLASS = 'bg-card'
const ROW_PAGE_CLASS = 'bg-page'
const BODY_CELL_CLASS = 'px-6 py-4 align-middle'
const AVATAR_CLASS =
  'flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-500 text-sm font-semibold text-white'
const AVATAR_NEUTRAL_CLASS = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ink-400 text-sm font-semibold text-white'
const NAME_CLASS = 'block text-base font-semibold text-ink-900'
const SUBLIME_CLASS = 'block text-sm text-ink-600'
const MUTED_CLASS = 'text-sm text-ink-600'
const EMPTY_CARD_CLASS = 'rounded-card border border-line bg-card p-8 text-center'
const EMPTY_TITLE_CLASS = 'text-base font-semibold text-ink-600'
const EMPTY_BODY_CLASS = 'mt-1 text-sm text-ink-600'
const FOOTER_CLASS = 'mt-4 flex items-center justify-between gap-4'
const PAGE_BUTTON_CLASS =
  'flex h-9 w-9 items-center justify-center rounded-full border border-line bg-card text-sm text-ink-900 hover:bg-frost-100'
const PAGE_BUTTON_DISABLED_CLASS = 'flex h-9 w-9 items-center justify-center rounded-full border border-line bg-card text-sm text-ink-400 opacity-40'

/**
 * One resolved pill (Story 2.3): the app layer's tags join mapped a tag id to
 * its display name + the tags feature's token→class string. This component
 * renders chrome only — it never imports the tags feature (the zone wall), so
 * the class string travels as a prop like every other cross-surface piece.
 */
export interface TagPillView {
  name: string
  className: string
}

export interface DirectoryTableProps {
  rows: PersonRow[]
  total: number
  page: number
  pageCount: number
  /** The footer's range slot ("1–25 of 2,384", "0 of 0", "Page 4 of 2"). */
  rangeText: string
  /**
   * The parsed URL filter set (Story 2.4): the pagination hrefs carry every
   * active param and swap only `page` (buildDirectoryHref), and a filtered
   * empty result renders the honest "no match" row + Clear link instead of
   * the register's first-member invitation.
   */
  filters: PeopleFilters
  /**
   * The tag id → pill resolution for the whole page (Story 2.3): LIVE tags
   * only, so a deleted tag's pills vanish at render and an unresolvable id
   * renders nothing (inert — the I/O matrix's "Garbage/unresolvable ids" row).
   */
  tagPillsByTagId: Record<string, TagPillView>
  /**
   * The directory href the rows' profile links carry as their encoded ?back=
   * (Story 2.5): buildDirectoryHref(filters, {page}) — the very href the
   * pagination rides — so "< People" restores the reader's filters and page.
   */
  directoryHref: string
}

export function DirectoryTable({
  rows,
  total,
  page,
  pageCount,
  rangeText,
  filters,
  tagPillsByTagId,
  directoryHref,
}: DirectoryTableProps) {
  const filteredEmpty = hasActiveDirectoryFilters(filters) && total === 0
  // Story 2.5: the row's profile href — the id plus the ENCODED directory href
  // (?back=), validated by peopleBackHref on the profile route.
  const profileHref = (personId: string) =>
    `/people/${personId}?back=${encodeURIComponent(directoryHref)}`
  return (
    <section className="mt-6">
      {rows.length === 0 ? (
        // Undesigned in the handoff (spec 2.1 Design Notes): a token-consistent
        // muted card. Story 2.4: a filtered set matching nobody gets the honest
        // "no match" row + Clear link (the I/O matrix's zero-results row); an
        // empty directory invites the first member; an out-of-range page says
        // honestly where the reader is.
        filteredEmpty ? (
          <div className={EMPTY_CARD_CLASS}>
            <p className={EMPTY_TITLE_CLASS}>No members match these filters</p>
            <p className={EMPTY_BODY_CLASS}>
              <Link href="/people" className="font-semibold text-indigo-700 hover:underline">
                Clear all filters
              </Link>{' '}
              to see the full register.
            </p>
          </div>
        ) : (
          <div className={EMPTY_CARD_CLASS}>
            <p className={EMPTY_TITLE_CLASS}>
              {total === 0 ? 'No people yet' : `No people on page ${page} of ${pageCount}`}
            </p>
            <p className={EMPTY_BODY_CLASS}>
              {total === 0
                ? 'Add your first member with the + Add Person button.'
                : 'Walk back with the previous-page arrow.'}
            </p>
          </div>
        )
      ) : (
        <div className={TABLE_WRAP_CLASS}>
          <table className={TABLE_CLASS}>
            <thead>
              <tr className={HEAD_ROW_CLASS}>
                <th className={CELL_CLASS} scope="col">
                  Name
                </th>
                <th className={CELL_CLASS} scope="col">
                  Tags
                </th>
                <th className={CELL_CLASS} scope="col">
                  Last seen
                </th>
                {/* Story 2.5: the PNG's right-edge chevron column — no visible
                    header in the handoff, so the header carries an sr-only name
                    (every cell gets a th) while the chevron cell itself is
                    aria-hidden decoration (the row anchor names the link). */}
                <th className={CELL_CLASS} scope="col">
                  <span className="sr-only">Open profile</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => {
                const initials = personInitials(row.firstName, row.lastName)
                return (
                  <tr
                    key={row.id}
                    className={`${index % 2 === 0 ? ROW_CARD_CLASS : ROW_PAGE_CLASS} relative`}
                  >
                    <td className={BODY_CELL_CLASS}>
                      <div className="flex items-center gap-3">
                        <span
                          aria-hidden="true"
                          className={initials === null ? AVATAR_NEUTRAL_CLASS : AVATAR_CLASS}
                        >
                          {initials ?? ''}
                        </span>
                        <span>
                          {/* Story 2.5: ONE anchor per row (the name cell); its
                              ::after stretches over the whole row (the tr is
                              the positioned ancestor) so the ENTIRE row is the
                              target in zero JS — the PNG's row click. */}
                          <Link
                            href={profileHref(row.id)}
                            className={`${NAME_CLASS} after:absolute after:inset-0`}
                          >
                            {row.firstName} {row.lastName}
                          </Link>
                          <span className={SUBLIME_CLASS}>
                            {personSubline(row.status, row.joinedAt, row.householdName)}
                          </span>
                        </span>
                      </div>
                    </td>
                    {/* The TAGS column goes live with Story 2.3: the person's
                        tagIds resolve against the app layer's pill join; an
                        unresolvable id renders no pill (inert). The slot
                        attribute survives (people-page.test.ts pins it). */}
                    <td className={BODY_CELL_CLASS} data-tags-slot="">
                      <span className="flex flex-wrap items-center gap-1.5">
                        {row.tagIds.map((tagId) => {
                          const pill = tagPillsByTagId[tagId]
                          if (pill === undefined) return null
                          return (
                            <span key={tagId} className={pill.className}>
                              {pill.name}
                            </span>
                          )
                        })}
                      </span>
                    </td>
                    {/* Honest until Epic 5's attendance data exists. */}
                    <td className={`${BODY_CELL_CLASS} ${MUTED_CLASS}`}>—</td>
                    {/* Story 2.5: the PNG's right-edge chevron — pure
                        decoration (the row anchor is the only link), so the
                        glyph is aria-hidden. */}
                    <td className={`${BODY_CELL_CLASS} text-right`}>
                      <span aria-hidden="true" className="text-ink-400">
                        ›
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      <footer className={FOOTER_CLASS}>
        <p className={MUTED_CLASS}>{rangeText}</p>
        <div className="flex items-center gap-2">
          {page > 1 ? (
            <Link
              href={buildDirectoryHref(filters, { page: page - 1 })}
              className={PAGE_BUTTON_CLASS}
              aria-label="Previous page"
            >
              ‹
            </Link>
          ) : (
            <span aria-disabled="true" className={PAGE_BUTTON_DISABLED_CLASS}>
              ‹
            </span>
          )}
          {page < pageCount ? (
            <Link
              href={buildDirectoryHref(filters, { page: page + 1 })}
              className={PAGE_BUTTON_CLASS}
              aria-label="Next page"
            >
              ›
            </Link>
          ) : (
            <span aria-disabled="true" className={PAGE_BUTTON_DISABLED_CLASS}>
              ›
            </span>
          )}
        </div>
      </footer>
    </section>
  )
}
