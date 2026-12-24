'use server'

// Story 2.1 — Add Person's Server Action (AD-3/AD-14): a thin action over the
// testable helpers (queries/schemas/repository), mirroring features/auth's
// split — the client never touches the repository or the duplicate logic
// itself. Order of gates (spec 2.1 I/O matrix):
//   1. session fail-closed — no valid session, named refusal, no write;
//   2. Zod parse — per-field FieldErrors, nothing persists, no transaction;
//   3. Assembly context — resolveAssemblyContext()'s AssemblyError becomes a
//      named refusal carrying its seed-command message (the message already
//      names the seed hint);
//   4. duplicate warn-not-block — exact match against the Assembly's records;
//      the CONFLICT_DUPLICATE step names them and NEVER blocks: the
//      acknowledge flag (a hidden form field) persists the person anyway;
//   5. household resolve-or-create (Story 2.2) — the typed name canonicalizes
//      to the {assemblyId, nameKey} key and resolves the Assembly's existing
//      household, or creates one through the households repository (audited
//      `household.create`); a blank field is absence and writes nothing. It
//      sits AFTER the duplicate refusal so a warned save never mints an
//      orphan household, and BEFORE the persist so the person carries the
//      resolved householdId from birth;
//   6. persist through the repository — the factory's mutate(): the domain
//      insert and its `person.create` audit row commit in ONE transaction,
//      actor = the Staff User id; then revalidatePath('/people').
//
// Steps 4–6's directory-DB awaits are GUARDED: a MongoDB failure returns a
// NAMED NON-FIELD refusal — the action NEVER rejects on the directory DB, so
// useActionState always receives an update and the form is never lost to the
// root error boundary (the frozen "server actions return ActionResult"
// contract). revalidatePath('/people') sits OUTSIDE the guard: its failure is
// Next cache internals, not the directory DB.
//
// Story 2.2 adds the household pair to this action (spec 2.2): step 5's
// resolve-or-create (typed name → canonical {assemblyId, nameKey} → existing
// household or an audited `household.create`), and — as a sibling action —
// `assignHouseholdAction`, the audited move surface (`person.household.assign`
// via the factory's updateById) that ships DB-free here and awaits Story 2.5's
// profile mount (2.2 invents no move UI: the frozen handoff has none).
//
// Story 2.5 mounts the profile and adds `assignPersonTagsAction` (spec 2.5):
// the Add-tag overlay's single audited write — tagIds REPLACED through the
// factory's updateById stamped `person.tag.assign`, the named
// PERSON_NOT_FOUND_REFUSAL for a malformed/missing/foreign id, and BOTH
// revalidations (/people AND /people/<id>) outside the DB guard.
//
// Story 2.6 mounts the Notebook and adds `addNoteAction` (spec 2.6): the
// composer's ONE audited append — the note doc through the factory's
// append-only overload stamped `note.create` (before null, after carrying the
// denormalized author + body + createdAt), the author denormalized from the
// session (name → email → 'Staff user'), and revalidatePath('/people/<id>') —
// the profile-only path — outside the DB guard.
//
// A 'use server' file may export ONLY async functions (plus types): the copy
// constants live in schemas.ts and the duplicate copy in queries.ts, so the
// exported surface stays legal.
import type { ObjectId } from 'mongodb'
import { headers } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { auth } from '@/core/auth'
import {
  AssemblyError,
  resolveAssemblyContext,
  type AssemblyContext,
} from '@/core/assembly'
import { objectIdFromHexString } from '@/core/db'
import { err, ok, type ActionResult } from '@/core/domain'
import { RepositoryError } from '@/core/repositories'
import { utcIso } from '@/core/time'
import {
  ensureHouseholdsIndexesOnce,
  ensureNotesIndexesOnce,
  ensurePeopleIndexesOnce,
  householdsRepository,
  notesRepository,
  peopleRepository,
} from './repository'
import {
  findDuplicates,
  duplicateMatchMessage,
  findHouseholdByNameKey,
} from './queries'
import {
  ADD_NOTE_SESSION_REFUSAL,
  ADD_PERSON_SESSION_REFUSAL,
  ASSIGN_HOUSEHOLD_SESSION_REFUSAL,
  ASSIGN_PERSON_TAGS_SESSION_REFUSAL,
  NOTE_FALLBACK_AUTHOR_NAME,
  PERSON_NOT_FOUND_REFUSAL,
  canonicalEmail,
  canonicalHouseholdName,
  canonicalPhone,
  householdNameSchema,
  normalizeTagIdInputs,
  noteSchema,
  personSchema,
  type PersonFieldErrors,
} from './schemas'

/** The action's result shape (AD-14 ActionResult): success carries the new id. */
export type AddPersonResult = ActionResult<{ id: string }>

// The fields the ACTION parses — the whitelist the issue→FieldErrors mapping
// walks (auth's first-message-wins pattern, per field). Status is deliberately
// ABSENT: intake NEVER parses a submitted status (the schema's visitor default
// is the only intake — a crafted POST cannot mint member/inactive; Story 2.7
// owns status changes). 'household' joins with Story 2.2: the live text slot's
// per-input error channel (the modal's FieldError render).
// 'tagIds' joins with Story 2.3: the chips group owns a FieldError channel
// like every input (the schema cannot raise one today — garbage is inert —
// but the routing whitelist stays complete so a future refusal never
// masquerades as a form-level alert).
const ISSUE_FIELDS: readonly string[] = [
  'firstName',
  'lastName',
  'email',
  'phone',
  'household',
  'tagIds',
]

// The directory DB's named refusal (steps 4–6's guard): honest, retry-shaped.
// A non-input field key, so the overlay renders it as its form-level alert.
// Not exported — a 'use server' file exports only async functions (plus
// types), and the modal never needs the constant itself.
const ADD_PERSON_DB_REFUSAL =
  'The directory database could not complete the save — please try again.'

// The assign/move action's twin refusal (spec 2.2): same guard contract — a
// MongoDB failure at resolve/create/update RESOLVES with this named non-field
// refusal; the action never rejects on the directory DB.
const ASSIGN_HOUSEHOLD_DB_REFUSAL =
  'The directory database could not complete the household assignment — please try again.'

/**
 * The unique-index refusal's shape check (E11000, duplicate key): the driver's
 * MongoServerError carries the numeric code on the error; the feature layer may
 * not import the driver at runtime (Story 1.6's ban), so the check reads the
 * code field itself — nothing else rides it, and a non-11000 throw is
 * re-thrown untouched (the guard turns it into the named refusal).
 */
function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 11000
  )
}

/**
 * Household resolve-or-create (spec 2.2 Always + I/O matrix "Happy assign" /
 * "Assign existing" / "Concurrent create"): the typed name canonicalizes to
 * the {assemblyId, nameKey} key and resolves the Assembly's EXISTING household
 * — no second row on a canonical match, case-insensitive — or, when none
 * exists, creates one through the households repository's mutate() path,
 * audited `household.create` (actor = the Staff User id, same Assembly scope
 * as the person write). Returns the household's ObjectId for the person write.
 *
 * The race backstop: two saves typing the same NEW name can both miss the
 * lookup; the loser's insert hits the unique {assemblyId, nameKey} index and
 * is refused (E11000). That refusal is not final — the loser re-resolves and
 * lands on the winner's row (the matrix's "re-resolve lands on the same
 * household"). Only a re-resolve that STILL finds nothing re-throws, into the
 * guard's named non-field refusal.
 */
async function resolveOrCreateHouseholdId(
  context: AssemblyContext,
  actor: string,
  typedName: string,
): Promise<ObjectId> {
  const nameKey = canonicalHouseholdName(typedName)
  // DDL never sits inside a transaction — the ensure runs OUTSIDE mutate(),
  // before it (the people-index precedent).
  await ensureHouseholdsIndexesOnce()
  const households = householdsRepository()
  const existing = await findHouseholdByNameKey(context, nameKey)
  if (existing !== null) return existing._id
  try {
    const id = await households.insert(context, actor, 'household.create', {
      name: typedName.trim(),
      nameKey,
    })
    const objectId = objectIdFromHexString(id)
    if (objectId === null) {
      throw new RepositoryError(
        `household.create resolved with the unusable id "${id}" — refusing to carry it onto a person.`,
      )
    }
    return objectId
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error
    const raced = await findHouseholdByNameKey(context, nameKey)
    if (raced === null) throw error
    return raced._id
  }
}

/** Raw string extraction — the schema's preprocess (absentWhenBlank,
 * schemas.ts) owns trim/blank→absent, so this stays a typeof check: one
 * blank policy, no second implementation to drift. */
function formValue(formData: FormData, key: string): string | undefined {
  const value = formData.get(key)
  return typeof value === 'string' ? value : undefined
}

export async function addPersonAction(
  _prevState: AddPersonResult | null,
  formData: FormData,
): Promise<AddPersonResult> {
  // 1. Session fail-closed: the guard in proxy.ts gates the ROUTE, but a
  //    Server Action is reachable with a stale/revoked cookie — the actor is
  //    re-proven here, and no session means no write, named refusal.
  const requestHeaders = await headers().catch(() => undefined)
  if (requestHeaders === undefined) {
    return err({ session: ADD_PERSON_SESSION_REFUSAL })
  }
  const session = await auth.api.getSession({ headers: requestHeaders }).catch(() => null)
  const actor = session?.user?.id
  if (typeof actor !== 'string' || actor.length === 0) {
    return err({ session: ADD_PERSON_SESSION_REFUSAL })
  }

  // 2. Validate — the shared schema is the contract; nothing persists and no
  //    transaction opens on a refusal. The submitted status is NEVER parsed:
  //    intake is the schema's visitor default (Story 2.7 owns status changes).
  const parsed = personSchema.safeParse({
    firstName: formValue(formData, 'firstName'),
    lastName: formValue(formData, 'lastName'),
    email: formValue(formData, 'email'),
    phone: formValue(formData, 'phone'),
    household: formValue(formData, 'household'),
    // The TAGS chips submit repeated `tagIds` fields (Design Notes); garbage
    // entries are inert, so the raw strings ride the schema untouched and
    // normalizeTagIdInputs shape-filters them below.
    tagIds: formData.getAll('tagIds').filter((value): value is string => typeof value === 'string'),
  })
  if (!parsed.success) {
    const fieldErrors: PersonFieldErrors = {}
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0] ?? '')
      if (
        ISSUE_FIELDS.includes(field) &&
        fieldErrors[field as keyof PersonFieldErrors] === undefined
      ) {
        fieldErrors[field as keyof PersonFieldErrors] = issue.message
      }
    }
    return err(fieldErrors)
  }
  const input = parsed.data

  // 3. Assembly scope — the context's string is the repository's mandatory
  //    first arg; an unseeded Assembly is a named refusal, never a write.
  let context
  try {
    context = await resolveAssemblyContext()
  } catch (error) {
    if (error instanceof AssemblyError) {
      // The message already carries the seed command — honest and actionable.
      return err({ assembly: error.message })
    }
    throw error
  }

  // 4. Duplicate warn-not-block: re-checked ONLY when the acknowledge flag is
  //    absent (the hidden form field travels '1' from the interstitial's
  //    "Save anyway"); the match is exact equality on canonical contacts
  //    against the current Assembly's records — a warn, never a block.
  // 5. Household resolve-or-create (Story 2.2): AFTER the duplicate refusal so
  //    a warned save never mints an orphan household; a blank field is absence
  //    (the schema's blank policy) and writes nothing; a typed name resolves
  //    the Assembly's existing household or creates one, audited
  //    `household.create` — two sequential mutate() calls is the spec's shape
  //    (mutate audits one entity per call; a failure between them leaves an
  //    empty household, harmless — v1 has no deletes).
  // 6. Persist through the factory's mutate(): domain insert + `person.create`
  //    audit row (actor = the Staff User id) in ONE transaction; canonical
  //    contacts stored; the person carries the resolved householdId from
  //    birth; joinedAt = utcIso() (status defaults to visitor via the schema).
  //    The people indexes are ensured once per client before the write — DDL
  //    never sits inside a transaction.
  //    ALL steps' directory-DB awaits are guarded below: a MongoDB failure is
  //    a named non-field refusal, never a rejected action.
  const acknowledged = formData.get('acknowledge') === '1'
  let id: string
  try {
    if (!acknowledged) {
      const matches = await findDuplicates(context, { email: input.email, phone: input.phone })
      if (matches.length > 0) {
        return err({ code: 'CONFLICT_DUPLICATE', message: duplicateMatchMessage(matches) })
      }
    }
    const householdId =
      input.household === undefined
        ? undefined
        : await resolveOrCreateHouseholdId(context, actor, input.household)
    // Story 2.3: the chips' tagIds — shape-validated (24-hex, deduped, capped
    // at TAG_ID_CAP; the crafted-POST bound), NO existence validation (the
    // ports epic owns it): unresolvable ids stay inert on render. Absent
    // chips write no field at all.
    const tagIds: ObjectId[] = []
    for (const hex of normalizeTagIdInputs(input.tagIds)) {
      const objectId = objectIdFromHexString(hex)
      if (objectId !== null) tagIds.push(objectId)
    }
    await ensurePeopleIndexesOnce()
    const repository = peopleRepository()
    id = await repository.insert(context, actor, 'person.create', {
      firstName: input.firstName,
      lastName: input.lastName,
      email: input.email === undefined ? undefined : canonicalEmail(input.email),
      phone: input.phone === undefined ? undefined : canonicalPhone(input.phone),
      status: input.status,
      joinedAt: utcIso(),
      ...(householdId === undefined ? {} : { householdId }),
      ...(tagIds.length === 0 ? {} : { tagIds }),
    })
  } catch {
    return err({ server: ADD_PERSON_DB_REFUSAL })
  }
  // Outside the guard: a revalidation failure is Next cache internals, not the
  // directory DB — it must not masquerade as a save refusal.
  revalidatePath('/people')
  return ok({ id })
}

/** The move surface's result shape: success carries the moved person's id. */
export type AssignHouseholdResult = ActionResult<{ id: string }>

/**
 * The audited household MOVE surface (spec 2.2 Recorded Decisions): the
 * assign action ships DB-free here and awaits Story 2.5's profile mount — 2.2
 * invents no move UI, because the frozen handoff has none and the slot doctrine
 * forbids fictional controls. Same gate spine as Add Person:
 *   1. session fail-closed — named refusal, no write;
 *   2. the typed name through householdNameSchema — required/trimmed/non-empty:
 *      blank on an EXPLICIT assign is a refusal, never a silent no-op
 *      (clear/unassign is not 2.2's surface — not in the AC; 2.5 may own it);
 *   3. Assembly context — AssemblyError becomes its named refusal;
 *   4–5. resolve-or-create (the same helper Add Person rides), then the move
 *      itself: the people repository's updateById — the factory's audited
 *      correct-only update — commits `person.household.assign` with before/
 *      after snapshots (householdId before → after) in ONE transaction, actor
 *      = the Staff User id. A person id that is not found (or not an id at
 *      all) throws inside mutate() and aborts: no commit, no audit row, and
 *      the guard resolves it as a named non-field refusal.
 * Then revalidatePath('/people') so the directory reflects the move.
 */
export async function assignHouseholdAction(
  personId: string,
  household: string,
): Promise<AssignHouseholdResult> {
  const requestHeaders = await headers().catch(() => undefined)
  if (requestHeaders === undefined) {
    return err({ session: ASSIGN_HOUSEHOLD_SESSION_REFUSAL })
  }
  const session = await auth.api.getSession({ headers: requestHeaders }).catch(() => null)
  const actor = session?.user?.id
  if (typeof actor !== 'string' || actor.length === 0) {
    return err({ session: ASSIGN_HOUSEHOLD_SESSION_REFUSAL })
  }

  const parsed = householdNameSchema.safeParse(household)
  if (!parsed.success) {
    return err({
      household: parsed.error.issues[0]?.message ?? 'Household name is required.',
    })
  }

  let context
  try {
    context = await resolveAssemblyContext()
  } catch (error) {
    if (error instanceof AssemblyError) {
      // The message already carries the seed command — honest and actionable.
      return err({ assembly: error.message })
    }
    throw error
  }

  try {
    const householdId = await resolveOrCreateHouseholdId(context, actor, parsed.data)
    await peopleRepository().updateById(context, actor, 'person.household.assign', personId, {
      householdId,
    })
  } catch {
    return err({ server: ASSIGN_HOUSEHOLD_DB_REFUSAL })
  }
  revalidatePath('/people')
  return ok({ id: personId })
}

/** The tag-assign surface's result shape: success carries the person's id. */
export type AssignPersonTagsResult = ActionResult<{ id: string }>

// The profile tag-assign's twin refusal (spec 2.5): same guard contract — a
// MongoDB failure at the pre-read/update RESOLVES with this named non-field
// refusal; the action never rejects on the directory DB.
const ASSIGN_PERSON_TAGS_DB_REFUSAL =
  'The directory database could not complete the tag assignment — please try again.'

/**
 * The profile's tag-assign write (Story 2.5 I/O matrix "Add tag save"): the
 * overlay's chip selection REPLACES the person's tagIds through the factory's
 * updateById, audited `person.tag.assign` with before/after snapshots in ONE
 * transaction, actor = the Staff User id. Same gate spine as the household
 * move:
 *   1. session fail-closed — named refusal, no write;
 *   2. the id shape gate — a malformed personId is the honest not-found
 *      (PERSON_NOT_FOUND_REFUSAL), never a driver error; the tagIds ride
 *      normalizeTagIdInputs (24-hex, deduped, capped — the chips' bound, the
 *      2.3 save path's contract), garbage inert;
 *   3. Assembly context — AssemblyError becomes its named refusal;
 *   4. the guarded write: a scoped pre-read (the factory's findById shape)
 *      turns missing/foreign ids into the named not-found refusal BEFORE the
 *      update, and updateById's own not-found abort backs it inside the
 *      transaction; any DB failure resolves the named refusal — the promise
 *      never rejects (the frozen ActionResult contract).
 * Then BOTH revalidations sit OUTSIDE the guard: the directory's pills and tag
 * counts AND the profile's own pills (/people + /people/<id>).
 */
export async function assignPersonTagsAction(
  personId: string,
  tagIds: readonly string[],
): Promise<AssignPersonTagsResult> {
  const requestHeaders = await headers().catch(() => undefined)
  if (requestHeaders === undefined) {
    return err({ session: ASSIGN_PERSON_TAGS_SESSION_REFUSAL })
  }
  const session = await auth.api.getSession({ headers: requestHeaders }).catch(() => null)
  const actor = session?.user?.id
  if (typeof actor !== 'string' || actor.length === 0) {
    return err({ session: ASSIGN_PERSON_TAGS_SESSION_REFUSAL })
  }

  // 2. The id shape gate + the chips' normalization (the 2.3 save path's
  //    bound: 24-hex canonical, deduped, capped; garbage inert, never a
  //    refusal — existence validation stays the ports epic's).
  const objectId = objectIdFromHexString(personId)
  if (objectId === null) return err({ server: PERSON_NOT_FOUND_REFUSAL })
  const ids: ObjectId[] = []
  for (const hex of normalizeTagIdInputs(tagIds)) {
    const tagObjectId = objectIdFromHexString(hex)
    if (tagObjectId !== null) ids.push(tagObjectId)
  }

  let context
  try {
    context = await resolveAssemblyContext()
  } catch (error) {
    if (error instanceof AssemblyError) {
      // The message already carries the seed command — honest and actionable.
      return err({ assembly: error.message })
    }
    throw error
  }

  try {
    // DDL never sits inside a transaction — the ensure runs OUTSIDE mutate().
    await ensurePeopleIndexesOnce()
    const repository = peopleRepository()
    // The named not-found: missing OR another Assembly's id (the factory's
    // {_id, assemblyId} scope makes them indistinguishable by design).
    const existing = await repository.findById(context, personId)
    if (existing === null) return err({ server: PERSON_NOT_FOUND_REFUSAL })
    await repository.updateById(context, actor, 'person.tag.assign', personId, { tagIds: ids })
  } catch {
    return err({ server: ASSIGN_PERSON_TAGS_DB_REFUSAL })
  }
  // Outside the guard: a revalidation failure is Next cache internals, not the
  // directory DB — it must not masquerade as an assign refusal. BOTH surfaces
  // revalidate: the directory's pills/tag counts and the profile's own pills.
  revalidatePath('/people')
  revalidatePath(`/people/${objectId.toHexString()}`)
  return ok({ id: objectId.toHexString() })
}

/** The note save's result shape: success carries the new note's id. */
export type AddNoteResult = ActionResult<{ id: string }>

// The note save's twin refusal (spec 2.6): same guard contract — a MongoDB
// failure at the pre-read/insert RESOLVES with this named non-field refusal;
// the action never rejects on the directory DB.
const ADD_NOTE_DB_REFUSAL =
  'The directory database could not save the note — please try again.'

/**
 * The first non-blank candidate, trimmed — the denormalized author name (the
 * spec's `name ?? email ?? 'Staff user'` chain, with blank-as-absent semantics:
 * a whitespace-only name is absence, never a blank bold line).
 */
function denormalizedAuthorName(
  name: string | null | undefined,
  email: string | null | undefined,
): string {
  for (const candidate of [name, email]) {
    if (typeof candidate === 'string' && candidate.trim() !== '') return candidate.trim()
  }
  return NOTE_FALLBACK_AUTHOR_NAME
}

/**
 * The profile's Notebook save (Story 2.6 I/O matrix "Compose save"): the
 * composer's ONE audited write — the note doc appended through the factory's
 * append-only overload (insert/findById only), stamped `note.create` with
 * before null and the after-snapshot carrying the denormalized author + body +
 * createdAt. Same gate spine as the tag assign (2.5):
 *   1. session fail-closed — named refusal, no write; the author denormalizes
 *      from the session HERE (name → email → 'Staff user'; no users read
 *      surface exists — the session carries both today);
 *   2. the body shape gate — required/trimmed/non-empty/capped, the field
 *      error rides the `body` key (the composer's only input);
 *   3. the id shape gate — a malformed personId is the honest not-found
 *      (PERSON_NOT_FOUND_REFUSAL), never a driver error;
 *   4. Assembly context — AssemblyError becomes its named refusal;
 *   5. the guarded write: a scoped pre-read (the factory's findById shape)
 *      turns missing/foreign ids into the named not-found refusal BEFORE the
 *      insert; the notes indexes ensure BEFORE mutate() (DDL never sits inside
 *      a transaction); any DB failure resolves the named refusal — the promise
 *      never rejects (the frozen ActionResult contract).
 * Then revalidatePath('/people/<id>') OUTSIDE the guard — and ONLY that path:
 * notes are a profile-only surface, the directory never shows them (Recorded
 * Decision; the I/O matrix's "Directory untouched" row).
 */
export async function addNoteAction(
  personId: string,
  body: string,
): Promise<AddNoteResult> {
  // 1. Session fail-closed: the guard in proxy.ts gates the ROUTE, but a
  //    Server Action is reachable with a stale/revoked cookie — the actor is
  //    re-proven here, and no session means no write, named refusal.
  const requestHeaders = await headers().catch(() => undefined)
  if (requestHeaders === undefined) {
    return err({ session: ADD_NOTE_SESSION_REFUSAL })
  }
  const session = await auth.api.getSession({ headers: requestHeaders }).catch(() => null)
  const actor = session?.user?.id
  if (typeof actor !== 'string' || actor.length === 0) {
    return err({ session: ADD_NOTE_SESSION_REFUSAL })
  }

  // 2. The body gate: the composer's ONE input — required, trimmed, capped.
  //    Blank is a refusal, never a silent no-op (an append-only timeline
  //    cannot un-write an empty entry).
  const parsed = noteSchema.safeParse({ body })
  if (!parsed.success) {
    return err({ body: parsed.error.issues[0]?.message ?? 'Note is required.' })
  }

  // 3. The id shape gate — malformed ids are the honest not-found here, never
  //    a driver error (the 2.5 tag-assign precedent).
  const objectId = objectIdFromHexString(personId)
  if (objectId === null) return err({ server: PERSON_NOT_FOUND_REFUSAL })

  // 4. Assembly scope — the context's string is the repository's mandatory
  //    first arg; an unseeded Assembly is a named refusal, never a write.
  let context
  try {
    context = await resolveAssemblyContext()
  } catch (error) {
    if (error instanceof AssemblyError) {
      // The message already carries the seed command — honest and actionable.
      return err({ assembly: error.message })
    }
    throw error
  }

  // 5. The guarded write: the scoped pre-read (the factory's findById shape)
  //    turns missing/foreign person ids into the named not-found refusal
  //    BEFORE the insert; the author denormalizes from the session; createdAt
  //    = utcIso(); the notes indexes ensure OUTSIDE mutate() (DDL-illegal-in-
  //    transaction). The factory's append-only overload stamps the single
  //    `note.create` audit row (before null, after the stored snapshot).
  let id: string
  try {
    await ensurePeopleIndexesOnce()
    const repository = peopleRepository()
    // The named not-found: missing OR another Assembly's id (the factory's
    // {_id, assemblyId} scope makes them indistinguishable by design).
    const existing = await repository.findById(context, personId)
    if (existing === null) return err({ server: PERSON_NOT_FOUND_REFUSAL })
    await ensureNotesIndexesOnce()
    id = await notesRepository().insert(context, actor, 'note.create', {
      personId: objectId,
      body: parsed.data.body,
      authorKind: 'staff',
      authorName: denormalizedAuthorName(session?.user?.name, session?.user?.email),
      authorId: actor,
      createdAt: utcIso(),
    })
  } catch {
    return err({ server: ADD_NOTE_DB_REFUSAL })
  }
  // Outside the guard: a revalidation failure is Next cache internals, not the
  // directory DB — it must not masquerade as a save refusal. ONLY the profile
  // revalidates: notes never surface in the directory (the I/O matrix's
  // "Directory untouched" row).
  revalidatePath(`/people/${objectId.toHexString()}`)
  return ok({ id })
}
