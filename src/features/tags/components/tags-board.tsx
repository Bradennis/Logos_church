'use client'

// Story 2.3 — the /tags board (screen-tags.png): the folder sidebar + the tag
// card grid + the static TAG ACTIONS card, composed by app/(shell)/tags/page.tsx
// (the app layer owns the cross-surface reads: folder/tag listing from
// features/tags/queries, member counts from features/people/queries — this
// component receives serializable props only).
//
// Layout verbatim from the PNG: header "Tags" + the "N tags · M people"
// subtitle + the gold "+ New Tag" CTA; a folders card (FOLDERS label, the
// virtual "All tags" aggregate first, folder rows with derived counts, the
// "+ New folder" secondary at the foot) beside a 4-up card grid; each card
// carries its colored pill, the designed pencil (the ONLY per-card affordance
// — it opens the edit overlay, which hosts delete), and the live member count.
// The handoff's "Edited 3d ago" line has no honest source (TagDocument carries
// no updatedAt — the spec's schema is name/nameKey/color/folderId/deletedAt),
// so it is omitted rather than faked (the slot doctrine).
//
// TAG ACTIONS renders as static copy (Recorded Decisions: selection behavior
// belongs to 2.8/Epic 7 — no fictional controls).
import { formatCount } from '@/components/ui/format-count'
import { tagPillClassName } from './tag-styles'
import { FolderEditTrigger, NewFolderTrigger, NewTagTrigger, TagEditTrigger } from './tag-overlays'
import type { TagFolderRow, TagRow } from '../queries'

export interface TagsBoardProps {
  /** Live folders with derived live-tag counts, nameKey-ascending. */
  folders: TagFolderRow[]
  /** Live tags with their merged member counts, nameKey-ascending. */
  tags: TagRow[]
  /** Live tag count — the "All tags" aggregate + the subtitle's N. */
  totalTags: number
  /** The Assembly's register size — the subtitle's M. */
  totalPeople: number
}

const HEADER_CLASS = 'flex flex-wrap items-center justify-between gap-4'
const HEADER_LEFT_CLASS = 'flex items-baseline gap-4'
const HEADER_TITLE_CLASS = 'text-3xl font-bold text-ink-900'
const HEADER_COUNT_CLASS = 'text-sm text-ink-600 tabular-nums'
const BODY_CLASS = 'mt-6 flex flex-col gap-6 lg:flex-row'
const SIDEBAR_CLASS = 'rounded-card border border-line bg-card p-4'
const SIDEBAR_LABEL_CLASS = 'text-xs font-semibold uppercase tracking-wide text-ink-600'
const SIDEBAR_ROWS_CLASS = 'mt-3 flex flex-col gap-1'
const FOLDER_ROW_CLASS =
  'flex items-center gap-2 rounded-control px-3 py-2 text-sm font-semibold text-ink-900'
const FOLDER_ROW_ACTIVE_CLASS = 'bg-frost-100'
const FOLDER_COUNT_CLASS = 'ml-auto text-sm font-normal text-ink-600 tabular-nums'
const GRID_CLASS = 'grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4'
const CARD_CLASS = 'rounded-card border border-line bg-card p-5'
const CARD_COUNT_CLASS = 'mt-6 text-xl font-bold text-ink-900 tabular-nums'
const EMPTY_CARD_CLASS = 'rounded-card border border-line bg-card p-8 text-center'
const EMPTY_TITLE_CLASS = 'text-base font-semibold text-ink-600'
const EMPTY_BODY_CLASS = 'mt-1 text-sm text-ink-600'
const ACTIONS_CARD_CLASS = 'mt-6 rounded-card border border-line bg-card p-6'
const ACTIONS_LABEL_CLASS = 'text-xs font-semibold uppercase tracking-wide text-ink-600'
const ACTIONS_BODY_CLASS = 'mt-2 text-sm text-ink-600'

/** The board: sidebar + card grid + static TAG ACTIONS card. */
export function TagsBoard({ folders, tags, totalTags, totalPeople }: TagsBoardProps) {
  return (
    <>
      <header className={HEADER_CLASS}>
        <div className={HEADER_LEFT_CLASS}>
          <h1 className={HEADER_TITLE_CLASS}>Tags</h1>
          {/* The handoff's subtitle ("214 tags · 2,384 people"): live tags ·
              register size, through the pure thousands separator — and
              conditionally pluralized (the tagFolderReferencedRefusal
              precedent): "1 tag · 1 person", never "1 tags" / "1 people". */}
          <span className={HEADER_COUNT_CLASS}>
            {formatCount(totalTags)} {totalTags === 1 ? 'tag' : 'tags'} ·{' '}
            {formatCount(totalPeople)} {totalPeople === 1 ? 'person' : 'people'}
          </span>
        </div>
        <NewTagTrigger />
      </header>

      <div className={BODY_CLASS}>
        <aside className="w-full shrink-0 lg:w-56">
          <div className={SIDEBAR_CLASS}>
            <p className={SIDEBAR_LABEL_CLASS}>Folders</p>
            <div className={SIDEBAR_ROWS_CLASS}>
              {/* "All tags" is the virtual aggregate (Design Notes): the whole
                  live-tag count, never a stored row. */}
              <span className={`${FOLDER_ROW_CLASS} ${FOLDER_ROW_ACTIVE_CLASS}`}>
                All tags
                <span className={FOLDER_COUNT_CLASS}>{formatCount(totalTags)}</span>
              </span>
              {folders.map((folder) => (
                <span key={folder.id} className={FOLDER_ROW_CLASS}>
                  <span className="truncate">{folder.name}</span>
                  <span className={FOLDER_COUNT_CLASS}>{formatCount(folder.tagCount)}</span>
                  <FolderEditTrigger folder={folder} />
                </span>
              ))}
            </div>
            <div className="mt-4">
              <NewFolderTrigger />
            </div>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          {tags.length === 0 ? (
            // Undesigned in the handoff (the slot doctrine): a token-consistent
            // muted card inviting the first tag — honest, never faked.
            <div className={EMPTY_CARD_CLASS}>
              <p className={EMPTY_TITLE_CLASS}>No tags yet</p>
              <p className={EMPTY_BODY_CLASS}>
                Create your first tag with the + New Tag button.
              </p>
            </div>
          ) : (
            <div className={GRID_CLASS}>
              {tags.map((tag) => (
                <article key={tag.id} className={CARD_CLASS}>
                  <div className="flex items-start justify-between gap-2">
                    <span className={tagPillClassName(tag.color)}>{tag.name}</span>
                    <TagEditTrigger tag={tag} folders={folders} />
                  </div>
                  {/* The live count: one indexed aggregation maps tagId→count
                      (people/queries.tagMemberCounts) — derived, never stored;
                      conditionally pluralized ("1 person" / "N people"). */}
                  <p className={CARD_COUNT_CLASS}>
                    {formatCount(tag.memberCount ?? 0)}{' '}
                    {(tag.memberCount ?? 0) === 1 ? 'person' : 'people'}
                  </p>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Static copy (Recorded Decisions): selection behavior is 2.8/Epic 7's. */}
      <section className={ACTIONS_CARD_CLASS}>
        <p className={ACTIONS_LABEL_CLASS}>Tag actions</p>
        <p className={ACTIONS_BODY_CLASS}>
          Select any tags to email, text, export, or add people in bulk — the fastest way to move
          your whole church.
        </p>
      </section>
    </>
  )
}
