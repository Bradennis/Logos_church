// Story 2.6 — the Notebook timeline (screen-person-profile.png's NOTEBOOK
// card): the person's notes, newest-first, each entry a bold author line +
// right-aligned time + body below, with a left accent — gold on the newest
// entry, the line accent on older ones. A SERVER component: zero JS beyond
// what the page already ships (the composer is the client seam), every piece
// props-driven so the page owns the read.
//
// Recorded Decisions (spec 2.6 Design Notes):
//   - the bold line carries the AUTHOR, never a subject/title (the PRD
//     glossary defines a Note as free text; the PNG's subject prefix is a
//     recorded omission);
//   - the system-actor arm renders a FIXED System label with distinct token
//     treatment — the storage shape + render branch pinned now, its write
//     path arrives via logCall (7.8) / walk-ins (E5);
//   - the zero-notes state keeps the AC's honest copy ('Nothing recorded
//     yet' — the frozen zero-notes state, the page's other sections share it).
import { formatNoteTime, type NoteView } from '../queries'
import { SYSTEM_NOTE_LABEL } from '../schemas'

// The frozen zero-notes copy (epics.md Story 2.5/2.6): kept verbatim as the
// timeline's honest-empty state — the page's other sections render the same.
const EMPTY_NOTES_COPY = 'Nothing recorded yet'
const EMPTY_CLASS = 'mt-2 text-sm text-ink-600'
const LIST_CLASS = 'mt-3 space-y-5'
// The PNG's left accent: the newest entry's gold bar, older entries the line
// bar (tokens only — border-gold / border-line).
const ENTRY_NEWEST_CLASS = 'border-l-2 border-gold pl-4'
const ENTRY_OLDER_CLASS = 'border-l-2 border-line pl-4'
const AUTHOR_CLASS = 'text-sm font-bold text-ink-900'
// The system arm's visibly distinct treatment: a frost chip label instead of
// the staff bold line (the storage shape supports the actor today).
const SYSTEM_AUTHOR_CLASS =
  'inline-block rounded-pill bg-frost-200 px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide text-ink-600'
const TIME_CLASS = 'shrink-0 text-xs text-ink-600'
// whitespace-pre-wrap: the composer's rows=5 textarea invites multi-line
// input, and the render must not discard stored line breaks (a collapsing <p>
// would join every paragraph into one run).
const BODY_CLASS = 'mt-1 text-sm text-ink-600 whitespace-pre-wrap'

export interface NotesTimelineProps {
  /** The person's notes, newest-first (listNotesForPerson's order). */
  notes: readonly NoteView[]
}

/** The Notebook timeline: entries newest-first, or the honest empty copy. */
export function NotesTimeline({ notes }: NotesTimelineProps) {
  if (notes.length === 0) {
    return <p className={EMPTY_CLASS}>{EMPTY_NOTES_COPY}</p>
  }
  return (
    <ul className={LIST_CLASS}>
      {notes.map((note, index) => {
        const newest = index === 0
        return (
          <li
            key={note.id}
            className={newest ? ENTRY_NEWEST_CLASS : ENTRY_OLDER_CLASS}
            data-note-entry=""
            data-newest={newest ? '' : undefined}
          >
            <div className="flex items-baseline justify-between gap-3">
              {note.authorKind === 'system' ? (
                <p className={SYSTEM_AUTHOR_CLASS} data-note-author="system">
                  {SYSTEM_NOTE_LABEL}
                </p>
              ) : (
                <p className={AUTHOR_CLASS} data-note-author="staff">
                  {note.authorName}
                </p>
              )}
              <p className={TIME_CLASS}>{formatNoteTime(note.createdAt)}</p>
            </div>
            <p className={BODY_CLASS}>{note.body}</p>
          </li>
        )
      })}
    </ul>
  )
}
