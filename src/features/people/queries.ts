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
// Story 2.4 adds the directory's filter state (spec 2.4 Code Map): PeopleFilters
// parsed from searchParams (garbage→default, the parsePageParam precedent),
// ONE shared Mongo filter (buildPeopleFilter) feeding BOTH countDocuments and
// find so total/range/pageCount never desync from the rows, and the pure
// buildDirectoryHref every href (pagination, toolbar options, Clear) rides.
//
// Story 2.5 adds the profile's read half (spec 2.5 Code Map): getPersonProfile —
// ONE Assembly-scoped findOne (the factory's {_id, assemblyId} shape) plus the
// household join and the household-mates-excluding-self name-only chips — and
// the pure peopleBackHref open-redirect guard every "< People" href rides.
//
// Story 2.6 adds the Notebook timeline's read half (spec 2.6 Code Map):
// listNotesForPerson — ONE Assembly-scoped {assemblyId, personId} find sorted
// createdAt:-1 (malformed ids → [], never a throw) — plus the pure
// formatNoteTime UTC formatter (the formatJoinedMonYear precedent).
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
  PERSON_STATUSES,
  statusLabel,
  type HouseholdDocument,
  type NoteAuthorKind,
  type NoteDocument,
  type PersonDocument,
  type PersonStatus,
} from './schemas'
import {
  ensureHouseholdsIndexesOnce,
  ensureNotesIndexesOnce,
  ensurePeopleIndexesOnce,
  householdsCollection,
  notesCollection,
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

/**
 * One household chip (Story 2.5, Recorded Decision: chips are NAME-ONLY — the
 * handoff PNG's "(husband)" / "(son, 9)" suffixes would need relationship + age
 * data that exists nowhere). `id` keys the chip: a mate's person id, or the
 * household id on the sole-member fallback chip (householdMates below).
 */
export interface HouseholdMateView {
  id: string
  /** Display name ("First Last"), never a relationship/age suffix. */
  name: string
}

/**
 * The person-360 read (Story 2.5): the directory row shape (ids stringified,
 * AD-13) plus the household-mate chips the header card renders. Null is the
 * honest "not found" — a malformed id, a missing id or another Assembly's id
 * all resolve here, never a throw (the profile route's not-found card).
 */
export interface PersonProfileView {
  person: PersonRow
  /**
   * Household-mates EXCLUDING the Member, name-only (a real indexed read on
   * {assemblyId, householdId}, sorted firstName→lastName so the chips' order
   * is deterministic). Empty when the Member has no household; when the
   * household has no OTHER member the set falls back to a single
   * household-name chip — but the fallback RIDES the resolved household
   * name: an unresolvable household doc (an orphan householdId — unreachable
   * via v1's UI, assign validates existence and no household delete exists)
   * leaves the chips row honestly absent.
   */
  householdMates: HouseholdMateView[]
}

export interface PeopleQueryOptions {
  /** Resolve through this client instead of the process singleton — the
   * DB-free test seam; importing this module never connects either way. */
  client?: MongoClient
}

// ── Directory filters (Story 2.4) ───────────────────────────────────────────

/** The Joined dropdown's window presets — the only `joined` values accepted. */
export const JOINED_PRESETS = ['30d', '90d', 'year', 'last-year'] as const

export type JoinedPreset = (typeof JOINED_PRESETS)[number]

/**
 * The parsed URL filter state of /people (Story 2.4). One shape, two jobs:
 * parseDirectoryFilters fills it from searchParams and buildDirectoryHref
 * serialises it back into hrefs, so every href and every query reads the same
 * state. Absent keys are absence (no `q=`, no `status=` in the URL); garbage
 * never lands here — parse is the only entry and it defaults.
 */
export interface PeopleFilters {
  /** Escaped case-insensitive substring over firstName/lastName/phone plus
   * household names (the household branch resolves ids, Design Notes). */
  q?: string
  /** Status equality — the Members toggle and the Status dropdown share this
   * one param (Recorded Decision: one vocabulary, two affordances). */
  status?: PersonStatus
  /** Selected tag ids — ANY-of within the dimension (Recorded Decision). */
  tagIds?: string[]
  /** The joinedAt window preset. */
  joined?: JoinedPreset
}

/**
 * The Mongo filter shape listPeoplePage feeds to BOTH countDocuments and
 * find — the ONE shared object (spec 2.4 Always). Key order is deterministic
 * (assemblyId, $or, status, tagIds, joinedAt) so the pins read exactly.
 */
export interface PeopleFilterQuery {
  assemblyId: ObjectId
  /** The search branch: escaped case-insensitive $or over the name/phone
   * fields, plus the householdId $in branch resolved from household names. */
  $or?: Array<Record<string, unknown>>
  status?: PersonStatus
  tagIds?: { $in: ObjectId[] }
  joinedAt?: { $gte: string; $lt?: string }
}

/**
 * Escapes regex metacharacters — `q` is ALWAYS a literal substring, never a
 * pattern (the I/O matrix's metacharacter row: `.*(` and `a|b` match
 * literally — no wildcard semantics, no 500).
 */
export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** The search regex: escaped substring, case-insensitive. */
export function searchRegExp(query: string): RegExp {
  return new RegExp(escapeRegExp(query), 'i')
}

/**
 * The joined window of a preset, in UTC at request time (Design Notes):
 * 30d/90d count back from now; year opens at Jan 1 of the current year;
 * last-year is the PREVIOUS calendar year — $gte its Jan 1 AND $lt this
 * year's Jan 1, so "last year" never swallows this year's entrants. ISO
 * strings throughout: joinedAt is a UTC ISO instant (schemas.ts) and
 * string-comparable. `now` is injectable for the pure pins; default = request
 * time.
 */
export function joinedAtWindow(
  preset: JoinedPreset,
  now: Date = new Date(),
): { $gte: string; $lt?: string } {
  const dayMs = 86_400_000
  if (preset === '30d' || preset === '90d') {
    const days = preset === '30d' ? 30 : 90
    return { $gte: new Date(now.getTime() - days * dayMs).toISOString() }
  }
  const thisYearStart = Date.UTC(now.getUTCFullYear(), 0, 1)
  if (preset === 'year') return { $gte: new Date(thisYearStart).toISOString() }
  return {
    $gte: new Date(Date.UTC(now.getUTCFullYear() - 1, 0, 1)).toISOString(),
    $lt: new Date(thisYearStart).toISOString(),
  }
}

function firstParamValue(raw: string | string[] | undefined): string | undefined {
  return Array.isArray(raw) ? raw[0] : raw
}

function allParamValues(raw: string | string[] | undefined): string[] {
  if (raw === undefined) return []
  return Array.isArray(raw) ? raw : [raw]
}

/**
 * searchParams → PeopleFilters. Every param parses garbage→default (the
 * parsePageParam precedent, queries.ts): unknown status/joined values and
 * invalid tag ids are IGNORED (the I/O matrix's garbage row); repeated `tag`
 * stacks in first-seen order, deduped and canonicalized (normalizeTagIdInputs
 * precedent); `q` trims, and blank/whitespace-only is absence. Pure and
 * exported so the matrix rows pin straight through it.
 */
export function parseDirectoryFilters(
  params: Record<string, string | string[] | undefined>,
): PeopleFilters {
  const filters: PeopleFilters = {}
  const q = firstParamValue(params.q)
  if (q !== undefined && q.trim() !== '') filters.q = q.trim()
  const status = firstParamValue(params.status)
  if (status !== undefined && (PERSON_STATUSES as readonly string[]).includes(status)) {
    filters.status = status as PersonStatus
  }
  const tagIds: string[] = []
  for (const raw of allParamValues(params.tag)) {
    const objectId = objectIdFromHexString(raw)
    if (objectId === null) continue
    const canonical = objectId.toHexString()
    if (tagIds.includes(canonical)) continue
    tagIds.push(canonical)
  }
  if (tagIds.length > 0) filters.tagIds = tagIds
  const joined = firstParamValue(params.joined)
  if (joined !== undefined && (JOINED_PRESETS as readonly string[]).includes(joined)) {
    filters.joined = joined as JoinedPreset
  }
  return filters
}

/** True when at least one filter dimension is active — Clear's honesty pin
 * (the I/O matrix: with no params the Clear affordance is inactive). */
export function hasActiveDirectoryFilters(filters: PeopleFilters): boolean {
  return (
    filters.q !== undefined ||
    filters.status !== undefined ||
    (filters.tagIds?.length ?? 0) > 0 ||
    filters.joined !== undefined
  )
}

/**
 * Filters (+ a page override) → a /people href carrying EVERY active filter
 * param (spec 2.4 Always: pagination, toolbar-option and Clear hrefs all ride
 * this one pure builder). Patch semantics: a patch key overrides the base; a
 * patch value of `undefined` REMOVES that param (the toggles' clear arm);
 * `page` rides only when > 1 (page 1 is the default, parsePageParam's shape).
 * Deterministic order — q, status, tag (repeated), joined, page — so hrefs
 * pin exactly; values are URL-encoded (q with spaces or `&` stays one param).
 */
export function buildDirectoryHref(
  filters: PeopleFilters,
  patch: Partial<PeopleFilters> & { page?: number } = {},
): string {
  const next: PeopleFilters = { ...filters, ...patch }
  const params: string[] = []
  if (next.q !== undefined && next.q !== '') params.push(`q=${encodeURIComponent(next.q)}`)
  if (next.status !== undefined) params.push(`status=${next.status}`)
  for (const tagId of next.tagIds ?? []) params.push(`tag=${encodeURIComponent(tagId)}`)
  if (next.joined !== undefined) params.push(`joined=${next.joined}`)
  if (patch.page !== undefined && patch.page > 1) params.push(`page=${patch.page}`)
  return params.length === 0 ? '/people' : `/people?${params.join('&')}`
}

/**
 * The "< People" back href (Story 2.5 Always): the profile's restoration link
 * rides the encoded directory href the row link carried (`?back=`), and this
 * PURE validator is the open-redirect guard — ONLY a /people-prefixed RELATIVE
 * href survives; anything else (absolute URLs, protocol-relative "//…", other
 * paths, garbage) falls back to the plain directory. A single leading '/' is
 * same-origin by definition, so the prefix check alone cannot produce an
 * off-origin Location; arrays take the first value (the searchParams shape).
 */
export function peopleBackHref(back: string | string[] | undefined): string {
  const raw = Array.isArray(back) ? back[0] : back
  if (raw === undefined || raw === '') return '/people'
  if (!raw.startsWith('/people')) return '/people'
  return raw
}

/**
 * The ONE shared filter object (spec 2.4 Always): total, range and pageCount
 * derive from it for BOTH countDocuments and find, so they can never desync
 * from the rows. Dimensions intersect across AND stack; tagIds is ANY-of
 * within its dimension (Recorded Decision); the search branch is an escaped
 * case-insensitive $or over firstName/lastName/phone plus the householdId $in
 * branch the caller resolved from household names (the households read is
 * async and lives in listPeoplePage). Pure: tag ids convert defensively and
 * garbage drops silently (parse is the real gate; this is the last wall).
 */
export function buildPeopleFilter(
  assemblyId: ObjectId,
  filters: PeopleFilters,
  householdIds: readonly ObjectId[] = [],
): PeopleFilterQuery {
  const filter: PeopleFilterQuery = { assemblyId }
  if (filters.q !== undefined) {
    const pattern = searchRegExp(filters.q)
    const or: Array<Record<string, unknown>> = [
      { firstName: pattern },
      { lastName: pattern },
      { phone: pattern },
    ]
    if (householdIds.length > 0) or.push({ householdId: { $in: [...householdIds] } })
    filter.$or = or
  }
  if (filters.status !== undefined) filter.status = filters.status
  const tagIds = (filters.tagIds ?? [])
    .map((hex) => objectIdFromHexString(hex))
    .filter((objectId): objectId is ObjectId => objectId !== null)
  if (tagIds.length > 0) filter.tagIds = { $in: tagIds }
  if (filters.joined !== undefined) filter.joinedAt = joinedAtWindow(filters.joined)
  return filter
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
 * (newest first — the register shows fresh entrants immediately), sliced
 * server-side with a count for the "1–N of T" range. Story 2.4: the parsed
 * PeopleFilters build ONE shared filter (buildPeopleFilter) that feeds BOTH
 * the count and the find, so the header count, the range text and the
 * pagination can never desync from the rows; with no filters the shape is
 * still exactly the assembly scope 2.1 pinned. Both queries ride the
 * assemblyId-first indexes (PEOPLE_INDEXES); an out-of-range page is an empty
 * slice, never a crash (the page renders the honest empty state from it).
 */
export async function listPeoplePage(
  ctx: AssemblyContext,
  options: { page?: number; filters?: PeopleFilters } & PeopleQueryOptions = {},
): Promise<DirectoryPageView> {
  const assemblyId = requireScopedAssemblyId(ctx)
  await ensurePeopleIndexesOnce(options.client)
  const collection = peopleCollection(options.client)
  const filters = options.filters ?? {}
  // The household-name branch (Story 2.4): when `q` is active, resolve the
  // Assembly's households whose display name carries the escaped
  // case-insensitive substring, so the branch rides the shared filter as
  // householdId $in (the {assemblyId, householdId} index backs it — no new
  // index; the regex scan at 5k is documented in Design Notes). No q → no
  // households read; the branch simply never exists.
  let householdIds: ObjectId[] = []
  if (filters.q !== undefined) {
    await ensureHouseholdsIndexesOnce(options.client)
    householdIds = (
      await householdsCollection(options.client)
        .find({ assemblyId, name: searchRegExp(filters.q) })
        .toArray()
    ).map((doc) => doc._id)
  }
  // ONE shared filter object feeds BOTH count and find (spec 2.4 Always).
  const filter = buildPeopleFilter(assemblyId, filters, householdIds)
  const total = await collection.countDocuments(filter)
  const page = Math.max(1, Math.floor(options.page ?? 1))
  const pageCount = total === 0 ? 1 : Math.ceil(total / PEOPLE_PAGE_SIZE)
  const skip = (page - 1) * PEOPLE_PAGE_SIZE
  const docs = await collection
    .find(filter, { sort: { joinedAt: -1 }, skip, limit: PEOPLE_PAGE_SIZE })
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

// ── The person-360 read (Story 2.5) ─────────────────────────────────────────

/**
 * The profile's single scoped read: the factory's findById shape —
 * `{_id, assemblyId}` — so a wrong-Assembly id is a plain not-found (the scope
 * is in the query itself, never a post-filter), and a malformed id never
 * reaches the driver at all. Null for malformed/missing/foreign ids: the route
 * renders its honest role="alert" not-found card from that, never a 500 and
 * never notFound(). A hit joins the household name (the page's indexed
 * householdId→name join, fed a ONE-document array) and reads the
 * household-mates-excluding-self chips (Recorded Decision: name-only, the
 * {assemblyId, householdId} index backs the read; a sole member's empty set
 * falls back to a single household-name chip).
 */
export async function getPersonProfile(
  ctx: AssemblyContext,
  personId: string,
  options: PeopleQueryOptions = {},
): Promise<PersonProfileView | null> {
  const assemblyId = requireScopedAssemblyId(ctx)
  // Malformed ids are not-found HERE, not a RepositoryError: the profile's
  // honest card owns every not-found shape (the route never throws on them).
  const objectId = objectIdFromHexString(personId)
  if (objectId === null) return null
  await ensurePeopleIndexesOnce(options.client)
  const doc = await peopleCollection(options.client).findOne({ _id: objectId, assemblyId })
  if (doc === null) return null
  const householdNames = await householdNamesById(assemblyId, [doc], options)
  const householdName =
    doc.householdId === undefined
      ? undefined
      : householdNames.get(doc.householdId.toHexString())
  let householdMates: HouseholdMateView[] = []
  if (doc.householdId !== undefined) {
    // Deterministic chip order: Mongo's natural order is not a contract, so
    // the read sorts explicitly (firstName → lastName) — the fake's cursor
    // honors .sort() the same way (queries.test.ts's chained-cursor seam).
    const members = await peopleCollection(options.client)
      .find({ assemblyId, householdId: doc.householdId })
      .sort({ firstName: 1, lastName: 1 })
      .toArray()
    householdMates = members
      .filter((member) => !member._id.equals(doc._id))
      .map((member) => ({
        id: member._id.toHexString(),
        name: `${member.firstName} ${member.lastName}`,
      }))
    if (householdMates.length === 0 && householdName !== undefined && householdName !== '') {
      // Recorded Decision fallback: the Member is the household's only member,
      // so the chips row carries the household itself instead of nothing.
      householdMates = [{ id: doc.householdId.toHexString(), name: householdName }]
    }
  }
  return { person: toRow(doc, householdName), householdMates }
}

// ── The Notebook timeline read (Story 2.6) ───────────────────────────────────

/**
 * One timeline entry (Story 2.6): the note doc with ids stringified (AD-13).
 * The author is denormalized on the doc (authorKind/authorName), so the row
 * carries it for free — no users read surface exists (Recorded Decision).
 */
export interface NoteView {
  id: string
  personId: string
  body: string
  authorKind: NoteAuthorKind
  authorName: string
  /** UTC ISO (utcIso) — the formatter's source; newest-first sort key. */
  createdAt: string
}

/**
 * The ONE Assembly-scoped timeline read (spec 2.6 Always): {assemblyId,
 * personId} sorted createdAt:-1 (newest first — the joinedAt doctrine: UTC iso
 * strings sort as strings), riding the assemblyId-first NOTES_INDEXES. A
 * malformed personId yields an EMPTY timeline, never a throw (the profile's
 * honest not-found card owns person-level failure — the I/O matrix's
 * "malformed personId → empty timeline, no 500" row). The notes indexes are
 * ensured first (DDL never sits inside a transaction); no pagination in v1 —
 * a person's notes are few and ALL render, newest-first (Recorded Decision).
 */
export async function listNotesForPerson(
  ctx: AssemblyContext,
  personId: string,
  options: PeopleQueryOptions = {},
): Promise<NoteView[]> {
  const assemblyId = requireScopedAssemblyId(ctx)
  // Malformed ids are empty HERE, not a RepositoryError: the timeline's
  // honesty is an empty list, and the profile route's card owns the person.
  const objectId = objectIdFromHexString(personId)
  if (objectId === null) return []
  await ensureNotesIndexesOnce(options.client)
  const docs = await notesCollection(options.client)
    .find({ assemblyId, personId: objectId })
    .sort({ createdAt: -1 })
    .toArray()
  // ids stringified at the boundary (AD-13).
  return docs.map((doc: NoteDocument) => ({
    id: doc._id.toHexString(),
    personId: doc.personId.toHexString(),
    body: doc.body,
    authorKind: doc.authorKind,
    authorName: doc.authorName,
    createdAt: doc.createdAt,
  }))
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

const MINUTE_MS = 60_000
const HOUR_MS = 3_600_000
const DAY_MS = 86_400_000

/**
 * The timeline's time line (Story 2.6 Recorded Decision): a feature-local
 * hand-rolled UTC formatter following formatJoinedMonYear's precedent (core
 * owns no display formatter — 1.7; epic-2-context:39 bars new core
 * primitives; Intl/toLocaleString stay banned): under 24h old → "Xm/Xh ago",
 * at/over 24h → "Mon D" (no year — the PNG shows none), UTC accessors only.
 * An unparseable instant renders "—" (the formatJoinedMonYear precedent); a
 * FUTURE instant (clock skew) clamps to "0m ago" rather than a negative age.
 * `now` is injectable for the pure boundary pins; default = render time.
 */
export function formatNoteTime(createdAt: string, now: Date = new Date()): string {
  const date = new Date(createdAt)
  if (Number.isNaN(date.getTime())) return '—'
  const elapsed = Math.max(0, now.getTime() - date.getTime())
  if (elapsed >= DAY_MS) {
    return `${MONTH_NAMES[date.getUTCMonth()]} ${date.getUTCDate()}`
  }
  const hours = Math.floor(elapsed / HOUR_MS)
  if (hours >= 1) return `${hours}h ago`
  return `${Math.floor(elapsed / MINUTE_MS)}m ago`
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
