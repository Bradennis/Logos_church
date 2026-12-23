// Story 2.1 — the directory's read surface (spec 2.1 Code Map): the paginated
// directory query, the duplicate lookup, and the pure range/pagination math
// as testable helpers. DB-free testable: every function takes the
// `client` seam (the repositories.test.ts fakeWorld pattern) and importing
// this module never connects.
//
// Story 2.2 adds the household read half (spec 2.2 Code Map): the page's
// single indexed householdId→name join (PersonRow.householdName), the
// household segment of the subline formula, and resolution by canonical name
// key (findHouseholdByNameKey) — the save path's resolve-or-create read half.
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
import type { MongoClient, ObjectId } from 'mongodb'
import { formatCount } from '@/components/ui/format-count'
import { sessionInitials } from '@/components/ui/initials'
import { objectIdFromHexString } from '@/core/db'
import type { AssemblyContext } from '@/core/assembly'
import { RepositoryError } from '@/core/repositories'
import {
  canonicalEmail,
  canonicalPhone,
  statusLabel,
  type HouseholdDocument,
  type PersonDocument,
  type PersonStatus,
} from './schemas'
import {
  ensureHouseholdsIndexesOnce,
  ensurePeopleIndexesOnce,
  householdsCollection,
  peopleCollection,
} from './repository'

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
  /**
   * The household's display name, resolved by the page's single indexed
   * householdId→name join (spec 2.2); absent when the Member has no
   * household — the subline then keeps 2.1's formula untouched.
   */
  householdName?: string
  /**
   * The Member's tag ids, stringified (AD-13) — the directory's pill column
   * and the chips' echo resolve them against the app layer's tag-summary join
   * (spec 2.3). Garbage never reaches a row (the action's normalization), and
   * unresolvable ids render no pill (inert): the join source lists LIVE tags
   * only, so deleted tags' pills vanish at render.
   */
  tagIds: string[]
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

function toRow(doc: PersonDocument, householdName?: string): PersonRow {
  return {
    id: doc._id.toHexString(),
    firstName: doc.firstName,
    lastName: doc.lastName,
    email: doc.email,
    phone: doc.phone,
    status: doc.status,
    joinedAt: doc.joinedAt,
    householdName,
    // ids stringified at the boundary (AD-13) — the pills/chips resolve hex,
    // never ObjectId.
    tagIds: (doc.tagIds ?? []).map((tagId) => tagId.toHexString()),
  }
}

/**
 * The page's household join (spec 2.2 I/O matrix "Directory join"): ONE
 * indexed lookup maps the page's DISTINCT householdIds to their display
 * names, so a page full of one family costs a single households read. The
 * households indexes are ensured first (DDL never sits inside a transaction);
 * the lookup is Assembly-scoped in the query itself, like every read here. A
 * page with no households reads nothing — no DDL, no find.
 */
async function householdNamesById(
  assemblyId: ObjectId,
  docs: readonly PersonDocument[],
  options: PeopleQueryOptions,
): Promise<Map<string, string>> {
  const ids: ObjectId[] = []
  const seen = new Set<string>()
  for (const doc of docs) {
    if (doc.householdId === undefined) continue
    const hex = doc.householdId.toHexString()
    if (seen.has(hex)) continue
    seen.add(hex)
    ids.push(doc.householdId)
  }
  const names = new Map<string, string>()
  if (ids.length === 0) return names
  await ensureHouseholdsIndexesOnce(options.client)
  const households = householdsCollection(options.client)
  for (const doc of await households.find({ assemblyId, _id: { $in: ids } }).toArray()) {
    names.set(doc._id.toHexString(), doc.name)
  }
  return names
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
  // The household join: one indexed households read for the page's distinct
  // ids (spec 2.2); household-less rows keep 2.1's subline untouched.
  const householdNames = await householdNamesById(assemblyId, docs, options)
  const rows = docs.map((doc) =>
    toRow(
      doc,
      doc.householdId === undefined ? undefined : householdNames.get(doc.householdId.toHexString()),
    ),
  )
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

// ── The tag counts + the register size (Story 2.3) ──────────────────────────

/**
 * The board's live counts (spec 2.3 Design Notes): ONE indexed
 * $unwind+$group aggregation over people maps tagId→member count for the
 * whole grid — derived, never denormalized (no stored counters). The
 * {assemblyId, tagIds} multikey index (PEOPLE_INDEXES) backs the $match and
 * the $group; soft-deleted tags' orphan ids ride the map harmlessly (their
 * cards are gone — the board lists live tags only). The people indexes are
 * ensured first (DDL never sits inside a transaction); the client seam keeps
 * this DB-free testable.
 */
export async function tagMemberCounts(
  ctx: AssemblyContext,
  options: PeopleQueryOptions = {},
): Promise<Map<string, number>> {
  const assemblyId = requireScopedAssemblyId(ctx)
  await ensurePeopleIndexesOnce(options.client)
  const rows = await peopleCollection(options.client)
    .aggregate([
      { $match: { assemblyId } },
      { $unwind: '$tagIds' },
      { $group: { _id: '$tagIds', count: { $sum: 1 } } },
    ])
    .toArray()
  const counts = new Map<string, number>()
  for (const row of rows as unknown as Array<{ _id: ObjectId; count: number }>) {
    counts.set(row._id.toHexString(), row.count)
  }
  return counts
}

/**
 * The register's size — the /tags header subtitle's "M people" (the handoff's
 * "214 tags · 2,384 people" pairs the tag vocabulary with the register). One
 * countDocuments on the assemblyId-first index; Assembly-scoped in the query
 * itself, like every read here.
 */
export async function countPeople(
  ctx: AssemblyContext,
  options: PeopleQueryOptions = {},
): Promise<number> {
  const assemblyId = requireScopedAssemblyId(ctx)
  await ensurePeopleIndexesOnce(options.client)
  return peopleCollection(options.client).countDocuments({ assemblyId })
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

// ── Household resolution (Story 2.2) ────────────────────────────────────────

/**
 * Household resolution by canonical name key: exact equality on the
 * trimmed+lowercased key ({assemblyId, nameKey} — the unique index's shape)
 * within the current Assembly, so case-insensitive spellings resolve to ONE
 * household and nothing fuzzy is ever matched (2.1's duplicate doctrine).
 * Null when the Assembly has no such household — the caller decides
 * create-vs-reuse. The households indexes are ensured first (DDL outside any
 * transaction); the client seam keeps this DB-free testable.
 */
export async function findHouseholdByNameKey(
  ctx: AssemblyContext,
  nameKey: string,
  options: PeopleQueryOptions = {},
): Promise<HouseholdDocument | null> {
  const assemblyId = requireScopedAssemblyId(ctx)
  await ensureHouseholdsIndexesOnce(options.client)
  return householdsCollection(options.client).findOne({ assemblyId, nameKey })
}

// ── Pure range / pagination math (testable helpers) ─────────────────────────

// The thousands separator lives in components/ui/format-count (Story 2.3's
// move: the tags board renders the same honest count without importing this
// feature — the zone wall). Re-exported so every existing importer (the page,
// the pins) keeps working through this module untouched; the import rides the
// top import block.
export { formatCount }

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
 * The row subline formula (spec 2.1 Design Notes, extended by Story 2.2):
 * `<Status label> · Joined <Mon YYYY>` + ` · <Household>` when the Member
 * carries one. Appending — never prepending — preserves the handoff's frozen
 * status-first visible copy ("Member · Joined …"); UJ-1's disambiguation
 * reads "Member · Joined Mar 2019 · Mensah Family". A household-less Member
 * keeps 2.1's formula untouched.
 */
export function personSubline(status: PersonStatus, joinedAt: string, householdName?: string): string {
  const base = `${statusLabel(status)} · Joined ${formatJoinedMonYear(joinedAt)}`
  if (householdName === undefined || householdName === '') return base
  return `${base} · ${householdName}`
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
