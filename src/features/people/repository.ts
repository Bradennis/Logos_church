// Story 2.1 — the `people` repository + its index ensure (the first domain
// repository on Story 1.6's factory). `people` is NOT in PROTECTED_COLLECTIONS
// (spec 2.1 Never rule — correctable: status changes arrive with Story 2.7),
// so the factory hands back the standard CorrectableRepository surface
// (findById / insert / updateById), every write routed through mutate().
//
// The factory ensures NOTHING (spec 2.1 Code Map): the story owns its ensure.
// PEOPLE_INDEXES puts assemblyId first in every compound index (the spec's
// Always rule) so both read shapes are index-backed from day one:
//   - the directory page query: {assemblyId} + sort {joinedAt: -1};
//   - the duplicate lookup: {assemblyId, email} / {assemblyId, phone} exact
//     equality on the canonical stored forms (schemas.ts).
// None are unique: duplicates warn and never block (the warn-not-block step
// is the spec's contract), so a unique index here would be a second, wrong
// refusal path on top of it.
//
// Story 2.2 extends the story: the `households` trio (collection + the
// ensure-once WeakMap + repository) clones the people shape verbatim, and
// HOUSEHOLDS_INDEXES carries the feature layer's ONE unique index — the
// {assemblyId, nameKey} backstop for one household per Assembly per name.
// PEOPLE_INDEXES also gains {assemblyId, householdId}: the roll-ready
// grouping Story 5.2's tick contract consumes.
//
// The once-wrapper mirrors core/audit's ensureAuditIndexesOnce exactly: one
// createIndexes per client (M0 ops budget), keyed by client so each injected
// fake pays it once, failures dropped so the next call retries. DDL never sits
// inside a transaction — the ensure runs OUTSIDE mutate(), before it.
//
// No runtime driver import (Story 1.6's ban): mongodb types are type-only;
// the process-singleton client comes through core/db's sanctioned surface.
// Explicit-alias imports match the feature layer's convention (auth precedent).
import type { Collection, IndexDescription, MongoClient } from 'mongodb'
import { getDb, getMongoClient } from '@/core/db'
import {
  createRepository,
  type CorrectableRepository,
  type RepositoryOptions,
  type ScopedRepository,
} from '@/core/repositories'
import type { HouseholdDocument, NoteDocument, PersonDocument } from './schemas'

export const PEOPLE_COLLECTION = 'people'

/** assemblyId first in every compound index (spec 2.1 Always). */
export const PEOPLE_INDEXES: IndexDescription[] = [
  // The directory page query: the Assembly's people, newest joined first.
  { key: { assemblyId: 1, joinedAt: -1 }, name: 'assembly_joinedAt_desc' },
  // The duplicate lookup: exact equality on the canonical email / phone.
  { key: { assemblyId: 1, email: 1 }, name: 'assembly_email' },
  { key: { assemblyId: 1, phone: 1 }, name: 'assembly_phone' },
  // The roll-ready grouping (spec 2.2): people grouped by Assembly +
  // household are Story 5.2's tick-unit contract; assemblyId first throughout.
  { key: { assemblyId: 1, householdId: 1 }, name: 'assembly_householdId' },
  // The tags roll/counts-ready grouping (spec 2.3): the {assemblyId, tagIds}
  // multikey index backs tagMemberCounts' one $unwind+$group aggregation (the
  // board's live counts) — assemblyId first throughout.
  { key: { assemblyId: 1, tagIds: 1 }, name: 'assembly_tagIds' },
]

export const HOUSEHOLDS_COLLECTION = 'households'

/**
 * The households indexes (spec 2.2): assemblyId first (the Always rule), and
 * the feature layer's ONE unique index — `{assemblyId, nameKey}` unique is
 * the backstop for "one household per Assembly per name": resolution rides
 * the canonical lowercase key (case-insensitive), and the unique index is
 * what refuses a concurrent double-create (the loser re-resolves onto the
 * winner's row — the I/O matrix's race row).
 */
export const HOUSEHOLDS_INDEXES: IndexDescription[] = [
  { key: { assemblyId: 1, nameKey: 1 }, name: 'assembly_nameKey_unique', unique: true },
]

/**
 * The `people` collection. With no `client`, the process singleton from
 * core/db (constructed on THIS first call — importing never connects); the
 * `client` parameter is the DB-free test seam, mirroring core/audit's
 * auditCollection and core/assembly's assemblyCollection.
 */
export function peopleCollection(client?: MongoClient): Collection<PersonDocument> {
  const db = client ? client.db() : getDb()
  return db.collection<PersonDocument>(PEOPLE_COLLECTION)
}

/** Creates the people indexes. Idempotent — safe on every call. */
export async function ensurePeopleIndexes(collection: Collection<PersonDocument>): Promise<void> {
  await collection.createIndexes(PEOPLE_INDEXES)
}

// One ensure per client, memoized — the audit.ts pattern, verbatim in intent:
// createIndexes is a DDL round-trip that must never repeat per read/write nor
// sit inside a transaction. A failed ensure is dropped so the next call
// retries; the awaiting caller still receives the rejection.
const ensuredClients = new WeakMap<MongoClient, Promise<void>>()

/**
 * ensurePeopleIndexes, once per client. With no `client`, keyed by the
 * process singleton from core/db (stable per process, so the DDL runs once
 * per server instance).
 */
export async function ensurePeopleIndexesOnce(client?: MongoClient): Promise<void> {
  const key = client ?? getMongoClient()
  let pending = ensuredClients.get(key)
  if (pending === undefined) {
    pending = ensurePeopleIndexes(peopleCollection(key))
    ensuredClients.set(key, pending)
    pending.catch(() => {
      ensuredClients.delete(key)
    })
  }
  await pending
}

/**
 * The `households` collection. With no `client`, the process singleton from
 * core/db (constructed on THIS first call — importing never connects); the
 * `client` parameter is the DB-free test seam, mirroring peopleCollection.
 */
export function householdsCollection(client?: MongoClient): Collection<HouseholdDocument> {
  const db = client ? client.db() : getDb()
  return db.collection<HouseholdDocument>(HOUSEHOLDS_COLLECTION)
}

/** Creates the households indexes. Idempotent — safe on every call. */
export async function ensureHouseholdsIndexes(collection: Collection<HouseholdDocument>): Promise<void> {
  await collection.createIndexes(HOUSEHOLDS_INDEXES)
}

// One ensure per client, memoized — the people.ts pattern, verbatim in intent:
// createIndexes is a DDL round-trip that must never repeat per read/write nor
// sit inside a transaction. A failed ensure is dropped so the next call
// retries; the awaiting caller still receives the rejection.
const ensuredHouseholdClients = new WeakMap<MongoClient, Promise<void>>()

/**
 * ensureHouseholdsIndexes, once per client. With no `client`, keyed by the
 * process singleton from core/db (stable per process, so the DDL runs once
 * per server instance).
 */
export async function ensureHouseholdsIndexesOnce(client?: MongoClient): Promise<void> {
  const key = client ?? getMongoClient()
  let pending = ensuredHouseholdClients.get(key)
  if (pending === undefined) {
    pending = ensureHouseholdsIndexes(householdsCollection(key))
    ensuredHouseholdClients.set(key, pending)
    pending.catch(() => {
      ensuredHouseholdClients.delete(key)
    })
  }
  await pending
}

/**
 * The Assembly-scoped `people` repository — the story's ONLY write surface
 * (spec 2.1 Always: every person write goes through mutate() via
 * createRepository('people')). `options.client` is the DB-free test seam.
 */
export function peopleRepository(options: RepositoryOptions = {}): CorrectableRepository<PersonDocument> {
  return createRepository<PersonDocument>(PEOPLE_COLLECTION, options)
}

/**
 * The Assembly-scoped `households` repository (spec 2.2). `households` is
 * NOT in PROTECTED_COLLECTIONS (core/repositories.ts) → correctable by
 * default; 2.2 only inserts through it (creates are audited household.create),
 * but the standard surface is what the factory hands a non-protected name.
 * `options.client` is the DB-free test seam.
 */
export function householdsRepository(options: RepositoryOptions = {}): CorrectableRepository<HouseholdDocument> {
  return createRepository<HouseholdDocument>(HOUSEHOLDS_COLLECTION, options)
}

// ── Notes (Story 2.6) ────────────────────────────────────────────────────────
// FR-9's append-only Notes: `notes` IS in PROTECTED_COLLECTIONS (core/
// repositories.ts — C-10's enumeration gap fill, pinned by its core test), so
// the factory hands back the FROZEN append-only ScopedRepository (findById +
// insert only, no update/delete key at the type or at runtime). Append-only is
// STRUCTURAL here: no edit/delete affordance exists in the UI or schema because
// the repository surface itself cannot express one. ZERO factory change.
//
// NOTES_INDEXES serves the ONE timeline read shape — {assemblyId, personId}
// sorted createdAt:-1 — assemblyId first throughout (the spec's Always rule),
// the newest-first sort riding the index's descending tail.

export const NOTES_COLLECTION = 'notes'

/** assemblyId first in every compound index (spec 2.1 Always, inherited). */
export const NOTES_INDEXES: IndexDescription[] = [
  // The profile's Notebook timeline: one Member's notes, newest first.
  { key: { assemblyId: 1, personId: 1, createdAt: -1 }, name: 'assembly_personId_createdAt_desc' },
]

/**
 * The `notes` collection. With no `client`, the process singleton from
 * core/db (constructed on THIS first call — importing never connects); the
 * `client` parameter is the DB-free test seam, mirroring peopleCollection.
 */
export function notesCollection(client?: MongoClient): Collection<NoteDocument> {
  const db = client ? client.db() : getDb()
  return db.collection<NoteDocument>(NOTES_COLLECTION)
}

/** Creates the notes indexes. Idempotent — safe on every call. */
export async function ensureNotesIndexes(collection: Collection<NoteDocument>): Promise<void> {
  await collection.createIndexes(NOTES_INDEXES)
}

// One ensure per client, memoized — the people/households pattern, verbatim in
// intent: createIndexes is a DDL round-trip that must never repeat per read/
// write nor sit inside a transaction. A failed ensure is dropped so the next
// call retries; the awaiting caller still receives the rejection.
const ensuredNoteClients = new WeakMap<MongoClient, Promise<void>>()

/**
 * ensureNotesIndexes, once per client. With no `client`, keyed by the process
 * singleton from core/db (stable per process, so the DDL runs once per server
 * instance). NEVER inside mutate() (DDL-illegal-in-transaction, audit.ts).
 */
export async function ensureNotesIndexesOnce(client?: MongoClient): Promise<void> {
  const key = client ?? getMongoClient()
  let pending = ensuredNoteClients.get(key)
  if (pending === undefined) {
    pending = ensureNotesIndexes(notesCollection(key))
    ensuredNoteClients.set(key, pending)
    pending.catch(() => {
      ensuredNoteClients.delete(key)
    })
  }
  await pending
}

/**
 * The Assembly-scoped `notes` repository (Story 2.6): the factory's append-only
 * overload — `notes` is in PROTECTED_COLLECTIONS, so this is the frozen
 * ScopedRepository (findById + insert only). The story's ONLY note write
 * surface is insert, stamped `note.create` through mutate(). `options.client`
 * is the DB-free test seam.
 */
export function notesRepository(options: RepositoryOptions = {}): ScopedRepository<NoteDocument> {
  return createRepository<NoteDocument>(NOTES_COLLECTION, options)
}
