// Story 2.3 — the `tags` + `tagFolders` repositories, cloning
// features/people/repository.ts wholesale (the collection trio + the
// ensure-once WeakMap + the factory repository per collection). Neither
// `tags` nor `tagFolders` is in PROTECTED_COLLECTIONS (core/repositories.ts)
// → CorrectableRepository, every write routed through mutate() and audited
// (the spec's Always rule). NO delete method exists in the factory — v1
// carries no hard deletes — so deletes are soft: updateById stamps deletedAt.
//
// TAGS_INDEXES: assemblyId first (the Always rule) throughout —
//   - the unique PARTIAL {assemblyId, nameKey} backstop: one LIVE tag per
//     Assembly per canonical name (the partial filter — absent deletedAt — is
//     what frees a soft-deleted name for reuse);
//   - {assemblyId, folderId}: the folder grouping the sidebar counts derive
//     from, and the folder-delete's referenced check.
// TAG_FOLDERS_INDEXES: the same partial unique {assemblyId, nameKey} — folder
// names are unique per Assembly among live folders (folder deletes are soft
// too; v1's no-hard-deletes floor covers every collection).
//
// The once-wrapper mirrors core/audit's ensureAuditIndexesOnce exactly: one
// createIndexes per client (M0 ops budget), keyed by client so each injected
// fake pays it once, failures dropped so the next call retries. DDL never sits
// inside a transaction — the ensure runs OUTSIDE mutate(), before it.
//
// No runtime driver import (Story 1.6's ban): mongodb types are type-only;
// the process-singleton client comes through core/db's sanctioned surface.
// Explicit-alias imports match the feature layer's convention.
import type { Collection, IndexDescription, MongoClient } from 'mongodb'
import { getDb, getMongoClient } from '@/core/db'
import {
  createRepository,
  type CorrectableRepository,
  type RepositoryOptions,
} from '@/core/repositories'
import type { TagDocument, TagFolderDocument } from './schemas'

export const TAGS_COLLECTION = 'tags'

/**
 * The tags indexes: assemblyId first everywhere, the ONE unique index partial
 * on absent deletedAt (a soft-deleted tag's name frees for reuse), and the
 * folder grouping the sidebar counts + the folder-delete check read.
 */
export const TAGS_INDEXES: IndexDescription[] = [
  {
    key: { assemblyId: 1, nameKey: 1 },
    name: 'assembly_nameKey_unique',
    unique: true,
    partialFilterExpression: { deletedAt: { $exists: false } },
  },
  { key: { assemblyId: 1, folderId: 1 }, name: 'assembly_folderId' },
]

export const TAG_FOLDERS_COLLECTION = 'tagFolders'

/**
 * The tagFolders indexes: the same partial unique {assemblyId, nameKey} —
 * folder names unique per Assembly among live folders.
 */
export const TAG_FOLDERS_INDEXES: IndexDescription[] = [
  {
    key: { assemblyId: 1, nameKey: 1 },
    name: 'assembly_nameKey_unique',
    unique: true,
    partialFilterExpression: { deletedAt: { $exists: false } },
  },
]

/**
 * The `tags` collection. With no `client`, the process singleton from
 * core/db (constructed on THIS first call — importing never connects); the
 * `client` parameter is the DB-free test seam, mirroring peopleCollection.
 */
export function tagsCollection(client?: MongoClient): Collection<TagDocument> {
  const db = client ? client.db() : getDb()
  return db.collection<TagDocument>(TAGS_COLLECTION)
}

/** Creates the tags indexes. Idempotent — safe on every call. */
export async function ensureTagsIndexes(collection: Collection<TagDocument>): Promise<void> {
  await collection.createIndexes(TAGS_INDEXES)
}

// One ensure per client, memoized — the people.ts pattern, verbatim in intent:
// createIndexes is a DDL round-trip that must never repeat per read/write nor
// sit inside a transaction. A failed ensure is dropped so the next call
// retries; the awaiting caller still receives the rejection.
const ensuredTagClients = new WeakMap<MongoClient, Promise<void>>()

/**
 * ensureTagsIndexes, once per client. With no `client`, keyed by the process
 * singleton from core/db (stable per process, so the DDL runs once per server
 * instance).
 */
export async function ensureTagsIndexesOnce(client?: MongoClient): Promise<void> {
  const key = client ?? getMongoClient()
  let pending = ensuredTagClients.get(key)
  if (pending === undefined) {
    pending = ensureTagsIndexes(tagsCollection(key))
    ensuredTagClients.set(key, pending)
    pending.catch(() => {
      ensuredTagClients.delete(key)
    })
  }
  await pending
}

/**
 * The `tagFolders` collection. With no `client`, the process singleton from
 * core/db; the `client` parameter is the DB-free test seam.
 */
export function tagFoldersCollection(client?: MongoClient): Collection<TagFolderDocument> {
  const db = client ? client.db() : getDb()
  return db.collection<TagFolderDocument>(TAG_FOLDERS_COLLECTION)
}

/** Creates the tagFolders indexes. Idempotent — safe on every call. */
export async function ensureTagFoldersIndexes(
  collection: Collection<TagFolderDocument>,
): Promise<void> {
  await collection.createIndexes(TAG_FOLDERS_INDEXES)
}

// One ensure per client, memoized — the tags.ts pattern, verbatim in intent.
const ensuredTagFolderClients = new WeakMap<MongoClient, Promise<void>>()

/**
 * ensureTagFoldersIndexes, once per client. With no `client`, keyed by the
 * process singleton from core/db.
 */
export async function ensureTagFoldersIndexesOnce(client?: MongoClient): Promise<void> {
  const key = client ?? getMongoClient()
  let pending = ensuredTagFolderClients.get(key)
  if (pending === undefined) {
    pending = ensureTagFoldersIndexes(tagFoldersCollection(key))
    ensuredTagFolderClients.set(key, pending)
    pending.catch(() => {
      ensuredTagFolderClients.delete(key)
    })
  }
  await pending
}

/**
 * The Assembly-scoped `tags` repository (spec 2.3 Always: every tag write goes
 * through mutate() via createRepository('tags')). `options.client` is the
 * DB-free test seam.
 */
export function tagsRepository(options: RepositoryOptions = {}): CorrectableRepository<TagDocument> {
  return createRepository<TagDocument>(TAGS_COLLECTION, options)
}

/**
 * The Assembly-scoped `tagFolders` repository (spec 2.3). Not protected →
 * correctable by default; deletes are soft (updateById stamps deletedAt), the
 * factory carries no hard-delete surface at all. `options.client` is the
 * DB-free test seam.
 */
export function tagFoldersRepository(
  options: RepositoryOptions = {},
): CorrectableRepository<TagFolderDocument> {
  return createRepository<TagFolderDocument>(TAG_FOLDERS_COLLECTION, options)
}
