// Story 1.6 — the Assembly-scoped repository factory (AD-4/AD-7): the
// structural enforcement of "every record knows its Assembly, and no write
// escapes the audit trail".
//
//   - Reads take `AssemblyContext` as their MANDATORY first arg and their
//     filter is structurally `{_id, assemblyId}` — there is no parameter
//     through which a caller could widen the scope, so a wrong-Assembly id
//     is simply not found (no cross-scope leak).
//   - Writes require actor + action at the type level and execute inside
//     core/audit's `mutate()` — an un-audited repository write is
//     inexpressible. The factory force-injects `assemblyId` (and `_id`)
//     LAST, after spreading caller data, so even a hostile runtime parameter
//     cannot override or bypass the context (pinned by test).
//   - Append/correct-only collections (PROTECTED_COLLECTIONS — AD-7's five
//     plus `notes`, per FR-9's append-only Notes and C-10's enumeration-gap
//     flag) get the append-only variant: findById + insert, and NO update or
//     delete key — not at the type, not at runtime (Object.keys pin). Their
//     corrections arrive as story-built methods routed through mutate(),
//     never as a generic destructive surface.
//
// The factory never exposes the underlying Collection: the surface IS the
// safety. No concrete feature repository lives here — each Epic 2+ story
// builds its collection's repository against this factory.
//
// No runtime driver import: ObjectIds come from core/db's kernel surface
// (Story 1.6's lint rule confines runtime driver imports to core/db,
// core/assembly and test files); everything else here is type-only and
// erased. Explicit .ts specifiers: the seed CLI loads core through plain
// Node type-stripping.
import type {
  Collection,
  Document,
  Filter,
  MongoClient,
  ObjectId,
  UpdateFilter,
  WithId,
} from 'mongodb'
import { type AssemblyContext } from './assembly.ts'
import { type Actor, mutate } from './audit.ts'
import { getDb, newObjectId, objectIdFromHexString } from './db.ts'

// ── Protected collections (AD-7 + FR-9; C-10's gap fill) ───────────────────

/**
 * The append/correct-only collections: `contributions`, `welfareEntries`,
 * `consentChanges`, `attendanceRecords`, `messages` (AD-7's enumeration)
 * plus `notes` (FR-9 append-only Notes — C-10 flagged the enumeration gap;
 * the collection doesn't exist yet, so the guard is free). Repositories for
 * these expose no update/delete surface; corrections ride story-built,
 * mutate()-routed methods (e.g. Story 6.3's void flow).
 */
export const PROTECTED_COLLECTIONS = [
  'contributions',
  'welfareEntries',
  'consentChanges',
  'attendanceRecords',
  'messages',
  'notes',
] as const

export type ProtectedCollection = (typeof PROTECTED_COLLECTIONS)[number]

// ── Document floor ─────────────────────────────────────────────────────────

/**
 * The floor every repository document clears (AD-4): the owning Assembly,
 * as an ObjectId, required. Feature stories extend this with their own
 * fields; `assemblyId` is first in every compound index there.
 */
export interface DomainDocument extends WithId<Document> {
  assemblyId: ObjectId
}

/** Fields a caller supplies on insert — ids and the scope are the factory's. */
export type RepositoryInsertData<TDoc> = Omit<TDoc, '_id' | 'assemblyId'>

/** Fields a caller supplies on a correct-only update. */
export type RepositoryChanges<TDoc> = Partial<Omit<TDoc, '_id' | 'assemblyId'>>

// ── Errors ─────────────────────────────────────────────────────────────────

/**
 * The module's loud, named failure (mirroring AssemblyError/AuditError):
 * a malformed context id, document id or missing update target raises a
 * RepositoryError naming the offending value — never a silent miss.
 */
export class RepositoryError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'RepositoryError'
  }
}

// ── The repository surface ─────────────────────────────────────────────────

/**
 * The Assembly-scoped read+insert surface — the WHOLE surface of an
 * append-only repository. No update/delete key exists on it, at the type or
 * at runtime (the object is frozen; pinned by test).
 */
export interface ScopedRepository<TDoc extends DomainDocument> {
  /**
   * Structurally scoped read (AD-4): the filter is `{_id, assemblyId}` and
   * nothing else. A wrong-Assembly id is not found — the scope is in the
   * query itself, never a post-filter.
   */
  findById(ctx: AssemblyContext, id: string): Promise<TDoc | null>
  /**
   * Audited insert inside `mutate()`: actor + action required at the type
   * level; `assemblyId` and `_id` force-injected by the factory (a hostile
   * `data.assemblyId`/`data._id` cannot ride through). Resolves with the new
   * document's stringified id (AD-13). Duplicate-key errors propagate loudly
   * — retry idempotency is the unique indexes' job (AD-7).
   */
  insert(
    ctx: AssemblyContext,
    actor: Actor,
    action: string,
    data: RepositoryInsertData<TDoc>,
  ): Promise<string>
}

/**
 * The standard (non-append-only) surface adds one correct-only update —
 * still mutate()-routed, still actor+action-required, still scoped, still
 * force-injecting the Assembly scope (a hostile `changes.assemblyId` is
 * stripped). There is no delete method anywhere in the factory: v1 carries
 * no hard deletes (conventions).
 */
export interface CorrectableRepository<TDoc extends DomainDocument>
  extends ScopedRepository<TDoc> {
  updateById(
    ctx: AssemblyContext,
    actor: Actor,
    action: string,
    id: string,
    changes: RepositoryChanges<TDoc>,
  ): Promise<string>
}

export interface RepositoryOptions {
  /**
   * Resolve collections through this client instead of the process
   * singleton — the DB-free test seam and the seed CLIs' connected client.
   */
  client?: MongoClient
  /**
   * Force the append-only surface for a collection OUTSIDE
   * PROTECTED_COLLECTIONS. Protected names are append-only regardless —
   * the flag can only narrow, never widen.
   */
  appendOnly?: boolean
}

// ── Factory ────────────────────────────────────────────────────────────────

function isProtectedCollection(name: string): name is ProtectedCollection {
  return (PROTECTED_COLLECTIONS as readonly string[]).includes(name)
}

function requireAssemblyId(ctx: AssemblyContext): ObjectId {
  const assemblyId = objectIdFromHexString(ctx.assemblyId)
  if (assemblyId === null) {
    throw new RepositoryError(
      `assembly context assemblyId "${ctx.assemblyId}" is not a 24-hex ObjectId string — refusing to scope a repository operation.`,
    )
  }
  return assemblyId
}

function requireDocumentId(id: string): ObjectId {
  const objectId = objectIdFromHexString(id)
  if (objectId === null) {
    throw new RepositoryError(
      `"${id}" is not a valid 24-hex ObjectId document id — refusing the operation.`,
    )
  }
  return objectId
}

/**
 * The audit snapshot of a stored document: ids stringified (AD-13 — the row
 * is the human record; no ObjectId ever lands in an audit snapshot).
 */
function snapshot<TDoc extends DomainDocument>(doc: TDoc): Record<string, unknown> {
  const { _id, assemblyId, ...rest } = doc as TDoc & Record<string, unknown>
  return { ...rest, _id: _id.toHexString(), assemblyId: assemblyId.toHexString() }
}

/**
 * Strips the factory-owned fields from caller-supplied changes — a hostile
 * `assemblyId`/`_id` in the payload can never ride an update (force-
 * injection wins; pinned by test).
 */
function stripFactoryFields(changes: Record<string, unknown>): Record<string, unknown> {
  const rest: Record<string, unknown> = { ...changes }
  delete rest._id
  delete rest.assemblyId
  return rest
}

/**
 * Creates an Assembly-scoped repository for `name`.
 *
 * Overloads mirror the structural rule: a PROTECTED_COLLECTIONS name yields
 * the append-only `ScopedRepository` (compile- and runtime-pinned); any
 * other name yields the standard `CorrectableRepository` unless
 * `appendOnly` is set. A protected name passed as a non-literal `string`
 * type-widens to the standard surface, but the RUNTIME surface stays safe —
 * the factory's append-only decision is structural, not a type promise.
 */
export function createRepository<TDoc extends DomainDocument>(
  name: ProtectedCollection,
  options?: RepositoryOptions,
): ScopedRepository<TDoc>
export function createRepository<TDoc extends DomainDocument>(
  name: string,
  options: RepositoryOptions & { appendOnly: true },
): ScopedRepository<TDoc>
export function createRepository<TDoc extends DomainDocument>(
  name: string,
  options?: RepositoryOptions,
): CorrectableRepository<TDoc>
export function createRepository<TDoc extends DomainDocument>(
  name: string,
  options: RepositoryOptions = {},
): ScopedRepository<TDoc> | CorrectableRepository<TDoc> {
  const collectionName = name
  const appendOnly = options.appendOnly ?? isProtectedCollection(name)

  const resolveCollection = (): Collection<TDoc> =>
    options.client
      ? options.client.db().collection<TDoc>(collectionName)
      : getDb().collection<TDoc>(collectionName)

  const findById = async (ctx: AssemblyContext, id: string): Promise<TDoc | null> => {
    const assemblyId = requireAssemblyId(ctx)
    const objectId = requireDocumentId(id)
    // Structural scope (AD-4): the filter is exactly {_id, assemblyId} —
    // there is no parameter through which a caller could widen it, and no
    // post-filter: the scope is in the query, so a wrong-Assembly id is a
    // plain not-found.
    const filter = { _id: objectId, assemblyId } as Filter<TDoc>
    // The driver wraps findOne's result in WithId<TDoc> — redundant for a
    // TDoc that already extends WithId<Document> (DomainDocument), but the
    // compiler cannot prove that for an unresolved generic; the cast is
    // confined to this driver-boundary seam.
    return resolveCollection().findOne(filter) as Promise<TDoc | null>
  }

  const insert = async (
    ctx: AssemblyContext,
    actor: Actor,
    action: string,
    data: RepositoryInsertData<TDoc>,
  ): Promise<string> => {
    const assemblyId = requireAssemblyId(ctx)
    const objectId = newObjectId()
    // Force injection LAST: whatever a caller's data carries — even at
    // runtime, beyond the type — the factory's scope and id win, so a
    // hostile assemblyId parameter can never override the context (AD-4,
    // pinned by test).
    const doc = { ...(data as Record<string, unknown>), _id: objectId, assemblyId } as TDoc
    const id = objectId.toHexString()
    await mutate(
      {
        actor,
        action,
        entity: { collection: collectionName, assemblyId: ctx.assemblyId, docId: id },
        before: null,
        after: snapshot(doc),
      },
      async (tx) => {
        await tx.collection.insertOne(doc)
      },
      { client: options.client },
    )
    return id
  }

  const scoped: ScopedRepository<TDoc> = Object.freeze({ findById, insert })
  if (appendOnly) return scoped

  const updateById = async (
    ctx: AssemblyContext,
    actor: Actor,
    action: string,
    id: string,
    changes: RepositoryChanges<TDoc>,
  ): Promise<string> => {
    const assemblyId = requireAssemblyId(ctx)
    const objectId = requireDocumentId(id)
    const filter = { _id: objectId, assemblyId } as Filter<TDoc>
    // Factory-owned fields never ride an update — the scope is the context's,
    // permanently (a hostile changes.assemblyId is stripped; pinned).
    const safeChanges = stripFactoryFields(changes as Record<string, unknown>)
    const idHex = objectId.toHexString()
    await mutate(
      {
        actor,
        action,
        entity: { collection: collectionName, assemblyId: ctx.assemblyId, docId: idHex },
        before: null,
        after: null,
      },
      async (tx) => {
        // The before-snapshot is read INSIDE the transaction — the audit row
        // describes the state this update actually saw. (The driver's
        // WithId<TDoc> wrap is redundant for TDoc ⊇ WithId<Document>; cast
        // confined to this seam — see findById.)
        const current = await tx.collection.findOne<TDoc>(filter)
        if (current === null) {
          throw new RepositoryError(
            `no document with id "${id}" in collection "${collectionName}" for this assembly — nothing was updated (a wrong-Assembly id is indistinguishable from a missing one: no cross-scope leak).`,
          )
        }
        const before = snapshot(current as TDoc)
        const after = { ...before, ...safeChanges }
        await tx.collection.updateOne(filter, { $set: safeChanges } as UpdateFilter<TDoc>)
        tx.stamp({ before, after })
      },
      { client: options.client },
    )
    return idHex
  }

  const correctable: CorrectableRepository<TDoc> = Object.freeze({
    ...scoped,
    updateById,
  })
  return correctable
}
