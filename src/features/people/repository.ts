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
} from '@/core/repositories'
import type { PersonDocument } from './schemas'

export const PEOPLE_COLLECTION = 'people'

/** assemblyId first in every compound index (spec 2.1 Always). */
export const PEOPLE_INDEXES: IndexDescription[] = [
  // The directory page query: the Assembly's people, newest joined first.
  { key: { assemblyId: 1, joinedAt: -1 }, name: 'assembly_joinedAt_desc' },
  // The duplicate lookup: exact equality on the canonical email / phone.
  { key: { assemblyId: 1, email: 1 }, name: 'assembly_email' },
  { key: { assemblyId: 1, phone: 1 }, name: 'assembly_phone' },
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
 * The Assembly-scoped `people` repository — the story's ONLY write surface
 * (spec 2.1 Always: every person write goes through mutate() via
 * createRepository('people')). `options.client` is the DB-free test seam.
 */
export function peopleRepository(options: RepositoryOptions = {}): CorrectableRepository<PersonDocument> {
  return createRepository<PersonDocument>(PEOPLE_COLLECTION, options)
}
