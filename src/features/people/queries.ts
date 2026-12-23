// Story 2.1 — the directory's read surface (spec 2.1 Code Map): the paginated
// directory query, the duplicate lookup, and the pure range/pagination math
// as testable helpers. DB-free testable: every function takes the
// `client` seam (the repositories.test.ts fakeWorld pattern) and importing
// this module never connects.
//
// Scoping doctrine: every read here is Assembly-scoped IN THE QUERY ITSELF —
// the filter's first field is always the context's assemblyId, exactly the
// factory's structural scope (a wrong-Assembly record is simply not found,
// never post-filtered). The scoped repository stays the write surface; these
// reads apply the identical scope, and the duplicate match is against any
// existing person record IN THE CURRENT ASSEMBLY only (spec 2.1 Boundaries).
//
// ids are stringified at every boundary (AD-13): rows leave this module as
// PersonRow with a hex `id`, never an ObjectId.
//
// No runtime driver import (Story 1.6's ban): the single `mongodb` import is
// type-only (erased, allowed anywhere) — the runtime ObjectId surface comes
// from core/db.
import type { MongoClient } from 'mongodb'
import { sessionInitials } from '@/components/ui/initials'
import { objectIdFromHexString } from '@/core/db'
import type { AssemblyContext } from '@/core/assembly'
import { RepositoryError } from '@/core/repositories'
import {
  canonicalEmail,
  canonicalPhone,
  statusLabel,
  type PersonDocument,
  type PersonStatus,
} from './schemas'
import { ensurePeopleIndexesOnce, peopleCollection } from './repository'

// ── Page size ───────────────────────────────────────────────────────────────
// The PRD delegates the size ("real page size is an architecture choice");
// the spec pins 25. The handoff's 7-row mock is not binding.
export const PEOPLE_PAGE_SIZE = 25

// ── Boundary shapes ─────────────────────────────────────────────────────────

/** A directory row: the person record with ids stringified (AD-13). */
export interface PersonRow {
  id: string
  firstName: string
  lastName: string
  email?: string
  phone?: string
  status: PersonStatus
  joinedAt: string
}

/** The 1-based inclusive positions of the rows a page shows. */
export interface DirectoryRange {
  from: number
  to: number
}

export interface DirectoryPageView {
  rows: PersonRow[]
  /** Every person in the Assembly, regardless of page. */
  total: number
  /** The page actually served (normalized to >= 1). */
  page: number
  /** Ceil(total / PAGE_SIZE), at least 1 — an empty directory is one page. */
  pageCount: number
  /** The shown slice's positions; null when the slice is empty. */
  range: DirectoryRange | null
}

/** A duplicate: the matched record + which contact field matched. */
export interface DuplicateMatch {
  person: PersonRow
  matchedOn: 'email' | 'phone'
}

export interface PeopleQueryOptions {
  /** Resolve through this client instead of the process singleton — the
   * DB-free test seam; importing this module never connects either way. */
  client?: MongoClient
}

function requireScopedAssemblyId(ctx: AssemblyContext) {
  const assemblyId = objectIdFromHexString(ctx.assemblyId)
  if (assemblyId === null) {
    throw new RepositoryError(
      `assembly context assemblyId "${ctx.assemblyId}" is not a 24-hex ObjectId string — refusing to run a directory query.`,
    )
  }
  return assemblyId
}

function toRow(doc: PersonDocument): PersonRow {
  return {
    id: doc._id.toHexString(),
    firstName: doc.firstName,
    lastName: doc.lastName,
    email: doc.email,
    phone: doc.phone,
    status: doc.status,
    joinedAt: doc.joinedAt,
  }
}

// ── The paginated directory query ───────────────────────────────────────────

/**
 * One page of the directory: the Assembly's people, joinedAt-descending
 * (newest first — the register shows fresh entrants immediately; 2.4 owns
 * sort/filter expansion), sliced server-side with a count for the "1–N of T"
 * range. Both queries ride the assemblyId-first indexes (PEOPLE_INDEXES); an
 * out-of-range page is an empty slice, never a crash (the page renders the
 * honest empty state from it).
 */
export async function listPeoplePage(
  ctx: AssemblyContext,
  options: { page?: number } & PeopleQueryOptions = {},
): Promise<DirectoryPageView> {
  const assemblyId = requireScopedAssemblyId(ctx)
  await ensurePeopleIndexesOnce(options.client)
  const collection = peopleCollection(options.client)
  const total = await collection.countDocuments({ assemblyId })
  const page = Math.max(1, Math.floor(options.page ?? 1))
  const pageCount = total === 0 ? 1 : Math.ceil(total / PEOPLE_PAGE_SIZE)
  const skip = (page - 1) * PEOPLE_PAGE_SIZE
  const docs = await collection
    .find({ assemblyId }, { sort: { joinedAt: -1 }, skip, limit: PEOPLE_PAGE_SIZE })
    .toArray()
  const rows = docs.map(toRow)
  return {
    rows,
    total,
    page,
    pageCount,
    range:
      rows.length === 0
        ? null
        : { from: skip + 1, to: skip + rows.length },
  }
}

// ── The duplicate lookup (warn-not-block's read half) ───────────────────────

/**
 * Exact-equality duplicate match against existing person records in the
 * current Assembly: email case-insensitive, phone normalized to digits —
 * both via the canonical stored forms (schemas.ts), so the match is a plain
 * index-backed equality. Empty/absent contacts match nothing. A record
 * matching on both fields is reported once (the email match wins).
 */
export async function findDuplicates(
  ctx: AssemblyContext,
  input: { email?: string; phone?: string },
  options: PeopleQueryOptions = {},
): Promise<DuplicateMatch[]> {
  const assemblyId = requireScopedAssemblyId(ctx)
  await ensurePeopleIndexesOnce(options.client)
  const collection = peopleCollection(options.client)
  const matches: DuplicateMatch[] = []
  const seen = new Set<string>()
  const email = input.email === undefined ? undefined : canonicalEmail(input.email)
  const phone = input.phone === undefined ? undefined : canonicalPhone(input.phone)
  if (email !== undefined && email !== '') {
    for (const doc of await collection.find({ assemblyId, email }).toArray()) {
      const id = doc._id.toHexString()
      if (seen.has(id)) continue
      seen.add(id)
      matches.push({ person: toRow(doc), matchedOn: 'email' })
    }
  }
  if (phone !== undefined && phone !== '') {
    for (const doc of await collection.find({ assemblyId, phone }).toArray()) {
      const id = doc._id.toHexString()
      if (seen.has(id)) continue
      seen.add(id)
      matches.push({ person: toRow(doc), matchedOn: 'phone' })
    }
  }
  return matches
}

/**
 * The warn-not-block step's copy: names the matched record(s) — name, status
 * and the matched contact (the canonical stored form, identical for every
 * spelling of the same contact). The interstitial renders this message
 * verbatim: the frozen ActionResult coded-error arm carries code+message
 * only, and the message is the honest channel for what matched.
 */
export function duplicateMatchMessage(matches: readonly DuplicateMatch[]): string {
  const named = matches.map((match) => {
    const contact = match.matchedOn === 'email' ? match.person.email : match.person.phone
    return `${match.person.firstName} ${match.person.lastName} (${statusLabel(match.person.status)} · ${contact})`
  })
  return `Possible duplicate — an existing member already carries this contact: ${named.join('; ')}. Saving anyway keeps both records.`
}

// ── Pure range / pagination math (testable helpers) ─────────────────────────

/**
 * The thousands separator, hand-rolled: `.toLocaleString()` and
 * `Intl.NumberFormat` are lint-banned repo-wide outside tests (Story 1.7's
 * locale ban), and the header count ("2,384") must not drift into a
 * locale-dependent renderer. Groups of three from the right, comma-joined.
 */
export function formatCount(value: number): string {
  const sign = value < 0 ? '-' : ''
  const digits = Math.trunc(Math.abs(value)).toString()
  const groups: string[] = []
  for (let end = digits.length; end > 0; end -= 3) {
    groups.unshift(digits.slice(Math.max(0, end - 3), end))
  }
  return sign + groups.join(',')
}

/** U+2013 EN DASH — the range pattern's separator ("1–7 of 2,384"). */
export const RANGE_EN_DASH = '–'

/** The handoff's range pattern: "1–25 of 2,384". */
export function formatDirectoryRange(range: DirectoryRange, total: number): string {
  return `${formatCount(range.from)}${RANGE_EN_DASH}${formatCount(range.to)} of ${formatCount(total)}`
}

/**
 * The footer's range slot, honest in all three shapes: a shown slice gets the
 * "1–N of T" pattern; an empty directory reads "0 of 0"; an out-of-range page
 * names where the reader actually is ("Page 4 of 2") instead of faking a
 * slice — the table area carries the page-honest empty card.
 */
export function directoryRangeText(
  view: Pick<DirectoryPageView, 'total' | 'page' | 'pageCount' | 'range'>,
): string {
  if (view.range !== null) return formatDirectoryRange(view.range, view.total)
  if (view.total === 0) return '0 of 0'
  return `Page ${formatCount(view.page)} of ${formatCount(view.pageCount)}`
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const

/**
 * The subline's month: "Mar 2019" from a UTC ISO instant, hand-rolled (no
 * locale method — the month name is fixed English copy, and UTC accessors
 * only per core/time's doctrine). An unparseable instant renders "—" rather
 * than a wrong month.
 */
export function formatJoinedMonYear(joinedAt: string): string {
  const date = new Date(joinedAt)
  if (Number.isNaN(date.getTime())) return '—'
  return `${MONTH_NAMES[date.getUTCMonth()]} ${date.getUTCFullYear()}`
}

/**
 * The row subline formula (spec 2.1 Design Notes): `<Status label> · Joined
 * <Mon YYYY>`. "First seen"/"last seen" data arrives with Epic 5 — until then
 * the last-seen column renders "—" honestly (the directory table owns that
 * cell; this is the name column's half).
 */
export function personSubline(status: PersonStatus, joinedAt: string): string {
  return `${statusLabel(status)} · Joined ${formatJoinedMonYear(joinedAt)}`
}

/**
 * The avatar's initials from a person's name (spec 2.1 Design Notes: a pure
 * helper mirroring initials.ts) — reuses the shell avatar's pure helper
 * instead of forking its first/last-token rule: "Akosua Mensah" → "AM".
 */
export function personInitials(firstName: string, lastName: string): string | null {
  return sessionInitials({ name: `${firstName} ${lastName}` })
}

/**
 * The URL page param → a usable page number. Garbage (absent, empty,
 * non-integer, below 1) normalizes to 1 — an honest first page, never a
 * crash; an out-of-RANGE page stays out of range (the empty state's job).
 */
export function parsePageParam(raw: string | string[] | undefined): number {
  const value = Array.isArray(raw) ? raw[0] : raw
  if (value === undefined) return 1
  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed < 1) return 1
  return parsed
}
