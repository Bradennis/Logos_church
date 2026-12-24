// Story 2.1 — the person validation contract (AD-14): one Zod schema + one
// document model + the status vocabulary, imported by the Server Action, the
// queries and the components — they cannot disagree (auth's schemas.ts is the
// naming template). The `people` collection is the first domain schema on
// Story 1.6's mutate()/repository factory: `PersonDocument` clears the
// DomainDocument floor (assemblyId + _id are the factory's, AD-4).
//
// Story 2.2 extends the contract with the household pair: `HouseholdDocument`
// (name + the canonical lowercase nameKey the unique index enforces) and the
// person's optional `householdId` — membership lives on the person, so ≤1
// household per Member is structural, and the Add Person slot's typed name
// resolves-or-creates at save time (actions.ts).
//
// Canonical contact storage (spec 2.1 Boundaries): duplicate matching is
// EXACT equality — email case-insensitive, phone normalized to digits — so
// both fields persist in canonical form (email lowercased, phone digits-only).
// Exact equality on the stored canonical form is the only shape a plain
// compound index can serve; the directory never renders a raw contact, and the
// duplicate interstitial names the matched contact in that same canonical
// form (honest, and identical for every spelling of the same contact).
import type { ObjectId } from 'mongodb'
import { z } from 'zod'
import { OBJECT_ID_PATTERN, objectIdFromHexString } from '@/core/db'
import type { DomainDocument } from '@/core/repositories'

// ── Status vocabulary (Recorded Decisions OQ-3) ─────────────────────────────
// `visitor` (default) / `member` / `inactive` — `inactive` matches the
// handoff's visible copy; the PRD treats departed and lapsed as one state.
// The labels are the handoff's visible subline copy ("New Visitor · …",
// "Member · Joined …", "Inactive · …").
export const PERSON_STATUSES = ['visitor', 'member', 'inactive'] as const

export type PersonStatus = (typeof PERSON_STATUSES)[number]

export const PERSON_STATUS_LABELS: Record<PersonStatus, string> = {
  visitor: 'New Visitor',
  member: 'Member',
  inactive: 'Inactive',
}

/** The display label of a status — the subline formula's first half. */
export function statusLabel(status: PersonStatus): string {
  return PERSON_STATUS_LABELS[status]
}

// ── Phone shape ─────────────────────────────────────────────────────────────
// Optional + format-validated WHEN PRESENT (the spec's I/O matrix): an
// optional leading '+', an optional '(' (the "(030) …" format), then digits
// with spaces/hyphens/parens/dots — Ghana formats ("+233 24 000 1122",
// "030 123 4567") included. Six characters minimum past the first digit: a
// stray fragment is refused, never guessed at.
export const PHONE_PATTERN = /^\+?\(?[0-9][0-9\s().-]{5,19}$/

/** '' / whitespace-only form values are absence, not a malformed value. */
function absentWhenBlank(value: unknown): unknown {
  if (typeof value !== 'string') return value
  const trimmed = value.trim()
  return trimmed === '' ? undefined : trimmed
}

export const personSchema = z.object({
  firstName: z
    .string({ error: 'First name is required.' })
    .trim()
    .min(1, 'First name is required.'),
  lastName: z
    .string({ error: 'Last name is required.' })
    .trim()
    .min(1, 'Last name is required.'),
  email: z.preprocess(
    absentWhenBlank,
    z
      .string()
      .trim()
      .pipe(z.email('Enter a valid email address.'))
      .optional(),
  ),
  phone: z.preprocess(
    absentWhenBlank,
    z
      .string()
      .trim()
      .regex(PHONE_PATTERN, 'Enter a valid phone number.')
      .optional(),
  ),
  // The HOUSEHOLD slot (overlay-add-person.png) goes live with Story 2.2: a
  // typed name, blank/whitespace = absence (absentWhenBlank, the one blank
  // policy), trimmed here and canonicalized at save time
  // (canonicalHouseholdName). The person never stores the NAME — only the
  // resolved householdId (PersonDocument); the name reaches the directory by
  // the page's household join (queries.ts).
  household: z.preprocess(
    absentWhenBlank,
    z.string().trim().min(1, 'Household name is required.').optional(),
  ),
  // The Add Person form never submits a status: intake defaults to Visitor
  // (spec Always). The enum rides the schema so later stories (2.7's status
  // changes) validate through the same contract.
  status: z.enum(PERSON_STATUSES).default('visitor'),
  // The TAGS chips (Story 2.3): repeated `tagIds` form fields from the
  // checkbox-styled chips. Garbage ids are INERT, never a refusal (the I/O
  // matrix): normalizeTagIdInputs shape-filters them at save time, so this
  // field only carries the raw strings — no issue this field can raise.
  tagIds: z.array(z.string()).default([]),
})

// ── Tag id normalization (Story 2.3's crafted-POST bound) ───────────────────
// Add Person stores shape-validated tagIds WITHOUT existence validation (the
// ports epic owns existence; core/README defers it): unresolvable ids stay
// inert — no pill, no count. So the save path filters to 24-hex (AD-13's
// boundary shape), dedupes first-wins, and caps at TAG_ID_CAP: a crafted POST
// cannot inflate a person's tag list past the chip vocabulary's bound.
export const TAG_ID_CAP = 50

/**
 * The stored tagIds' source of truth: keep 24-hex entries in submission
 * order, deduped, capped — garbage (non-hex, empty) dropped silently. Every
 * accepted entry is CANONICALIZED (objectIdFromHexString → toHexString,
 * lowercase) BEFORE the seen/cap checks: OBJECT_ID_PATTERN accepts A-F, so an
 * upper+lowercase pair of the SAME ObjectId would otherwise both survive and
 * the tag would store twice — tagMemberCounts would double-count the person.
 * Pure and exported so the action and its pins share one implementation.
 */
export function normalizeTagIdInputs(raw: readonly string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const value of raw) {
    if (typeof value !== 'string') continue
    if (!OBJECT_ID_PATTERN.test(value)) continue
    const objectId = objectIdFromHexString(value)
    if (objectId === null) continue
    const canonical = objectId.toHexString()
    if (seen.has(canonical)) continue
    seen.add(canonical)
    out.push(canonical)
    if (out.length >= TAG_ID_CAP) break
  }
  return out
}

export type PersonInput = z.infer<typeof personSchema>

/** Per-field messages (AD-14 FieldErrors shape). */
export type PersonFieldErrors = Partial<Record<keyof PersonInput, string>>

/**
 * The household NAME input contract — Add Person's live slot and the assign/
 * move surface (2.5's profile mount) share it: required, trimmed, non-empty.
 * Blank is absence only on the person's optional household field; an explicit
 * assign with nothing to type is a refusal, never a silent no-op.
 */
export const householdNameSchema = z
  .string({ error: 'Household name is required.' })
  .trim()
  .min(1, 'Household name is required.')

// ── Document model ──────────────────────────────────────────────────────────

/**
 * A stored `people` document. `_id`/`assemblyId` come from the factory
 * (force-injected, AD-4/AD-13); `email`/`phone` persist canonical (see the
 * header); `joinedAt` is a UTC ISO instant (core/time's utcIso) — the
 * directory's sort key (joinedAt-descending) and its subline's source.
 */
export interface PersonDocument extends DomainDocument {
  firstName: string
  lastName: string
  /** Canonical (lowercased, trimmed) — the duplicate-match key. */
  email?: string
  /** Canonical (digits only) — the duplicate-match key. */
  phone?: string
  status: PersonStatus
  /** UTC ISO (utcIso) — string-sortable, newest-first directory sort. */
  joinedAt: string
  /**
   * The household this Member belongs to (FR-10: ≤1 per Member — one
   * optional field IS the enforcement; membership never rides as an array on
   * the household). The NAME is never stored here: the directory resolves it
   * by the page's householdId→name join (queries.ts).
   */
  householdId?: ObjectId
  /**
   * The tags this Member carries (Story 2.3, FR-13 partial): assignment lives
   * on the person (the households doctrine — never an array on the tag).
   * Shape-validated at save (normalizeTagIdInputs: 24-hex, deduped, capped);
   * NO existence validation yet (the ports epic owns it — core/README), so
   * ids pointing at deleted/missing tags stay inert: the render joins filter
   * them out (queries.ts + the app-layer tag-summary join).
   */
  tagIds?: ObjectId[]
}

/**
 * A stored `households` document (Story 2.2): one row per Assembly per
 * household name. `name` is the display form as typed (trimmed); `nameKey`
 * is the canonical lowercase key (canonicalHouseholdName) the unique
 * `{assemblyId, nameKey}` index enforces — case-insensitive resolution by
 * exact canonical equality, never fuzzy matching (2.1's duplicate doctrine).
 */
export interface HouseholdDocument extends DomainDocument {
  name: string
  nameKey: string
}

// ── Canonicalization (the duplicate-matching contract) ──────────────────────

/** The stored/matched form of an email: trimmed + lowercased. */
export function canonicalEmail(value: string): string {
  return value.trim().toLowerCase()
}

/** The stored/matched form of a phone: digits only. */
export function canonicalPhone(value: string): string {
  return value.replace(/\D+/g, '')
}

/**
 * The stored/matched form of a household name: trimmed + NFC-normalized +
 * lowercased — the canonical key (nameKey) the unique `{assemblyId, nameKey}`
 * index enforces, so "Mensah Family" and "mensah family" resolve to ONE
 * household per Assembly (case-insensitive, exact canonical equality — no
 * fuzzy matching). NFC is part of the canonical form: a precomposed "á"
 * (U+00C1) and "a" + COMBINING ACUTE ACCENT (U+0301) — the decomposed shape
 * an iOS paste or some keyboards produce — must mint ONE nameKey, or the
 * case-insensitive uniqueness intent defeats itself on pasted names.
 */
export function canonicalHouseholdName(value: string): string {
  return value.trim().normalize('NFC').toLowerCase()
}

// ── Copy constants ──────────────────────────────────────────────────────────
// Message constants live beside the schema they accompany (auth's
// schemas.ts precedent) so the action and the modal cannot disagree. The
// session refusal is NAMED (spec I/O matrix "No session": fail-closed, no
// write) — a field-keyed refusal inside the frozen ActionResult shape, since
// the ErrorCode enum is a totality-pinned list this story must not touch.
export const ADD_PERSON_SESSION_REFUSAL = 'Sign in as a staff user to add a member.'
export const ASSIGN_HOUSEHOLD_SESSION_REFUSAL = 'Sign in as a staff user to assign a household.'
// Story 2.5 — the profile's tag-assign surface (join the TAG_NOT_FOUND_REFUSAL
// 2.3 pattern: named non-field refusals in the copy-constants home, so the
// action and its pins cannot disagree).
export const ASSIGN_PERSON_TAGS_SESSION_REFUSAL = 'Sign in as a staff user to assign tags.'

/**
 * The profile write's not-found refusal: the id is malformed, missing or
 * another Assembly's (the factory's {_id, assemblyId} scope makes the last two
 * indistinguishable) — the same honest shape the profile route's not-found
 * card renders, named here for the action's frozen ActionResult arm.
 */
export const PERSON_NOT_FOUND_REFUSAL =
  'That member no longer exists in this Assembly — the record may have been removed.'

// ── Notes contract (Story 2.6) ───────────────────────────────────────────────
// FR-9's append-only Notes: free text + author + time, nothing else (the PRD
// glossary defines a Note as free text — no subject/title field; the PNG's
// bold line carries the AUTHOR). The notes collection rides the factory's
// PROTECTED_COLLECTIONS overload (insert/findById only), so the document
// model below is the WHOLE vocabulary: no edit/delete field exists to model.
//
// The author is DENORMALIZED AT WRITE (no users read surface exists — the
// session carries name + email today): authorKind/authorName/authorId ride the
// note doc, and the audit after-snapshot carries it for free. The system arm
// exists in storage TODAY (epic-2-context:29,56): authorKind 'system' renders
// the fixed System label; its write path arrives via logCall (7.8) / walk-ins
// (E5), while the audit actor stays the triggering staff id.
export const NOTE_AUTHOR_KINDS = ['staff', 'system'] as const

export type NoteAuthorKind = (typeof NOTE_AUTHOR_KINDS)[number]

/** The fixed label a system-actor note's author line renders (Story 2.6 I/O matrix). */
export const SYSTEM_NOTE_LABEL = 'System'

/** The fallback author name when the session carries neither name nor email. */
export const NOTE_FALLBACK_AUTHOR_NAME = 'Staff user'

/**
 * The body cap (Recorded Decision): unbounded free text is an abuse vector —
 * the cap mirrors tagIds' 50 precedent and rides the body field-error channel.
 */
export const NOTE_BODY_CAP = 2000

/**
 * The composer's ONE input contract: required, trimmed, non-empty, capped —
 * blank is a refusal, never a silent no-op (an append-only timeline cannot
 * un-write an empty entry). The householdNameSchema precedent: required +
 * trimmed + min(1), with the cap as the second refusal.
 */
export const noteSchema = z.object({
  body: z
    .string({ error: 'Note is required.' })
    .trim()
    .min(1, 'Note is required.')
    .max(NOTE_BODY_CAP, `A note is at most ${NOTE_BODY_CAP} characters.`),
})

export type NoteInput = z.infer<typeof noteSchema>

/** Per-field messages (AD-14 FieldErrors shape) — 'body' is the only input. */
export type NoteFieldErrors = Partial<Record<keyof NoteInput, string>>

/**
 * The author denormalized onto the note at write time: the kind union, the
 * display name as typed (trimmed — the session's name, then email, then the
 * fallback), and the Staff User id when a human wrote it (the system arm's
 * future writers leave it absent: their actor is the triggering staff id on
 * the AUDIT row, never on the doc).
 */
export interface NoteAuthor {
  authorKind: NoteAuthorKind
  authorName: string
  authorId?: string
}

/**
 * A stored `notes` document (Story 2.6): `_id`/`assemblyId` come from the
 * factory (force-injected, AD-4/AD-13); `personId` is the Member the note
 * belongs to; `createdAt` is a UTC ISO instant (core/time's utcIso) — the
 * timeline's newest-first sort key (UTC iso strings sort as strings, the
 * joinedAt doctrine).
 */
export interface NoteDocument extends DomainDocument, NoteAuthor {
  personId: ObjectId
  body: string
  /** UTC ISO (utcIso) — string-sortable, newest-first timeline sort. */
  createdAt: string
}

// Story 2.6 — the note save's named session refusal (joins the copy-constants
// pattern: named non-field refusals live beside the schema so the action and
// its pins cannot disagree).
export const ADD_NOTE_SESSION_REFUSAL = 'Sign in as a staff user to add a note.'
