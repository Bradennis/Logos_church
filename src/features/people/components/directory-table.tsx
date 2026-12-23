// Story 2.1 — the member directory table + pagination (FR-5 + NFR-P1), a
// SERVER component: the pagination is server-side (URL ?page= links — no
// client-side pagination, spec 2.1 Never rule) and the only interactive
// pieces are links. Row pattern per
// design-handoff/screens/screen-people.png: initials avatar, name + subline,
// tag-pill column, last-seen; header row on frost-200; alternating page/card
// rows (handoff AGENTS.md "Tables"). The slot doctrine (Recorded Decisions
// OQ-2) omits what later stories own:
//   - checkbox column + bulk bar      → Story 2.8 (omitted);
//   - tag pills in the TAGS column    → Story 2.3 (column renders, cells empty
//     — "pills: the slot renders empty until 2.3 (no fictional chips)");
//   - row chevron + row click → profile → Story 2.5 (omitted — a row here is
//     plain data, never a dead link);
//   - filter toolbar / search field   → Story 2.4 (omitted);
//   - numbered page pills             → 2.4's result-counts expansion (the
//     spec pins the en-dash range + prev/next for 2.1).
// Last seen renders "—" until Epic 5's attendance data exists (spec 2.1 AC:
// honest, never faked). Story 2.2: the name subline appends the Member's
// household (row.householdName, the page's indexed join) when one exists —
// UJ-1's same-surname disambiguator; household-less rows keep 2.1's copy.
import Link from 'next/link'
import { personInitials, personSubline, type PersonRow } from '../queries'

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

export interface DirectoryTableProps {
  rows: PersonRow[]
  total: number
  page: number
  pageCount: number
  /** The footer's range slot ("1–25 of 2,384", "0 of 0", "Page 4 of 2"). */
  rangeText: string
}

export function DirectoryTable({ rows, total, page, pageCount, rangeText }: DirectoryTableProps) {
  return (
    <section className="mt-6">
      {rows.length === 0 ? (
        // Undesigned in the handoff (spec 2.1 Design Notes): a token-consistent
        // muted card. An empty directory invites the first member; an
        // out-of-range page says honestly where the reader is.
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
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => {
                const initials = personInitials(row.firstName, row.lastName)
                return (
                  <tr
                    key={row.id}
                    className={index % 2 === 0 ? ROW_CARD_CLASS : ROW_PAGE_CLASS}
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
                          <span className={NAME_CLASS}>
                            {row.firstName} {row.lastName}
                          </span>
                          <span className={SUBLIME_CLASS}>
                            {personSubline(row.status, row.joinedAt, row.householdName)}
                          </span>
                        </span>
                      </div>
                    </td>
                    {/* Slot: tag pills arrive with Story 2.3 — empty, not fake. */}
                    <td className={BODY_CELL_CLASS} data-tags-slot="" />
                    {/* Honest until Epic 5's attendance data exists. */}
                    <td className={`${BODY_CELL_CLASS} ${MUTED_CLASS}`}>—</td>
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
              href={`/people?page=${page - 1}`}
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
              href={`/people?page=${page + 1}`}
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
