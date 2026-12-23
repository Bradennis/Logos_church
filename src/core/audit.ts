// Story 1.6 — the audited write path (AD-7): `mutate()` is the ONLY way a
// domain write happens. Every write runs as a callback inside ONE MongoDB
// transaction together with its audit row `{actor, action, entity, before,
// after, at, meta}` (the conventions table — exactly these seven fields);
// any failure aborts both, so a half-committed write is inexpressible and
// the audit trail is unskippable from the very first record.
//
// Doctrine inherited from core/assembly (1.8): importing this module NEVER
// connects — the client is only touched inside `mutate()`, and the lazy
// index ensure runs OUTSIDE the transaction (DDL is illegal inside one).
// No ObjectId ever appears in this module: rows and payloads are strings at
// every field (AD-13), so the only driver imports here are type-only — the
// lint rule (Story 1.6) erases them and lets them pass anywhere.
//
// DB-free by design (owner's standing 2026-12-22 decision): the injected
// `client` seam is what the unit tests fake; the live transaction path is
// the spec's documented operator check. Atlas M0 is a replica set and
// transactions are confirmed available there (AD-7).
//
// Explicit .ts import specifiers: the seed CLI loads this module through
// plain Node type-stripping, which requires full specifiers.
import type {
  ClientSession,
  Collection,
  Document,
  FindOneAndUpdateOptions,
  Filter,
  IndexDescription,
  InsertOneResult,
  MongoClient,
  UpdateFilter,
  UpdateResult,
  WithId,
} from 'mongodb'
import { OBJECT_ID_PATTERN, getDb, getMongoClient } from './db.ts'
import { utcIso } from './time.ts'

// ── Errors ─────────────────────────────────────────────────────────────────

/**
 * The module's loud, named failure (mirroring AssemblyError's 1.8 doctrine):
 * every validation refusal from this module is an AuditError naming the
 * offending value. Run-callback throws and driver errors propagate as-is —
 * the matrix pins the ORIGINAL error as the re-thrown one.
 */
export class AuditError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'AuditError'
  }
}

// ── Actors ─────────────────────────────────────────────────────────────────

/**
 * The declared system actors (AD-18): the seeding CLIs stamp
 * `system:bootstrap`; the Epic 9 migration importer stamps
 * `system:migration:{runId}`. Nothing else may prefix `system:` — a
 * near-miss is malformed and refused, never silently treated as a Staff id.
 */
export const SYSTEM_BOOTSTRAP_ACTOR = 'system:bootstrap'

const SYSTEM_MIGRATION_ACTOR_PATTERN = /^system:migration:[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/

/** A declared non-human writer (see above). */
export type SystemActor = typeof SYSTEM_BOOTSTRAP_ACTOR | `system:migration:${string}`

/**
 * The actor of an audit row: a Staff User id (better-auth's user id, a
 * string) or exactly one of the two declared system-actor shapes. Staff ids
 * are validated as strings (non-empty, unpadded, control-free); the strict
 * shape check is the system-actor side, where a malformed prefix would
 * otherwise impersonate a human writer.
 */
export type Actor = string

// The 24-hex ObjectId pattern (AD-13's boundary shape — assemblyId/docId)
// lives in core/db as OBJECT_ID_PATTERN, the single source of truth: db.ts's
// own parse and this module's entity guard both test against it, so the two
// can never diverge. audit.ts imports the lower module — no cycle.

/**
 * C0 (U+0000–U+001F), DEL and C1 (U+007F–U+009F) controls — an actor or
 * action carrying any of them is corrupted or smuggled and is refused. The
 * C1 block counts: \u0085 (NEL) and friends are controls too, and a
 * C0-only class would let them ride.
 */
const CONTROL_CHARACTER_PATTERN = /[\u0000-\u001F\u007F-\u009F]/

/** True exactly for the two declared system-actor shapes. */
export function isSystemActor(actor: string): actor is SystemActor {
  return actor === SYSTEM_BOOTSTRAP_ACTOR || SYSTEM_MIGRATION_ACTOR_PATTERN.test(actor)
}

/**
 * True exactly for a well-formed actor: a Staff User id, or a declared
 * system actor. Anything `system:`-prefixed that is not one of the two
 * declared shapes is malformed — refused (AuditError), never reinterpreted.
 */
export function isActor(actor: unknown): actor is Actor {
  if (typeof actor !== 'string' || actor.length === 0) return false
  // A padded id is not an id — trailing/leading whitespace means the value
  // was assembled by hand or corrupted; refuse rather than guess.
  if (actor.trim() !== actor) return false
  if (CONTROL_CHARACTER_PATTERN.test(actor)) return false
  // The system-prefix branch is detected CASE-INSENSITIVELY: 'System:' or
  // 'SYSTEM:' must satisfy isSystemActor or be refused, never silently ride
  // through as a Staff id (the matrix's "malformed system actors refused").
  // A hex Staff id can never match /^system:/i ('s' is not a hex digit), so
  // no legitimate id is affected.
  if (/^system:/i.test(actor)) return isSystemActor(actor)
  return true
}

// ── Row shape (conventions table — exactly seven fields) ───────────────────

/**
 * The entity a row describes. `assemblyId` is the owning Assembly's id
 * (stringified, AD-13) — `null` ONLY for app-level infra rows (the bootstrap
 * Staff User belongs to no Assembly); domain repositories always supply the
 * context's string (pinned by test). `docId` is the changed document's id,
 * present when the row is document-scoped.
 */
export interface AuditEntity {
  collection: string
  assemblyId: string | null
  docId?: string
}

/**
 * A before/after domain snapshot: ids stringified (AD-13 — the audit row is
 * the human record; no ObjectId ever lands in it), plain JSON-shaped values.
 * `null` for a creation's `before` (and for any side the caller has no
 * snapshot of).
 */
export type AuditSnapshot = Readonly<Record<string, unknown>> | null

/** Free-form row context (origin, related ids, …). */
export type AuditMeta = Readonly<Record<string, unknown>>

/**
 * A committed `auditLogs` row — exactly these seven fields, in the frozen
 * order of the conventions table: `{actor, action, entity, before, after,
 * at, meta}`. `at` is UTC ISO (AD-13; minted by core/time's utcIso).
 */
export interface AuditRow {
  actor: Actor
  action: string
  entity: AuditEntity
  before: AuditSnapshot
  after: AuditSnapshot
  at: string
  meta: AuditMeta
}

/**
 * The `mutate()` payload — the row minus `at` (mutate stamps the instant)
 * and with `meta` optional (defaults to `{}`). `before`/`after` are required
 * and nullable: a creation passes `before: null`, and an update may leave
 * them `null` in the payload when the run callback stamps the real
 * snapshots (see `MutateTransaction.stamp`).
 */
export interface MutatePayload {
  actor: Actor
  /** What happened — a non-empty verb phrase ('assembly.create', …). */
  action: string
  entity: AuditEntity
  before: AuditSnapshot
  after: AuditSnapshot
  meta?: AuditMeta
}

// ── The transaction handle ─────────────────────────────────────────────────

/**
 * The session-bound write surface `mutate()` hands to its run callback —
 * every operation through it carries the transaction session, injected HERE
 * and never by the caller (a write that cannot forget its session cannot
 * leave the transaction). Deliberately narrow: insert / update / findOne /
 * findOneAndUpdate only. There is no delete surface at the write path's
 * core — v1 doctrine carries no hard deletes (conventions: no soft-delete
 * except the Contribution void state and Group archive), and corrections
 * ride `updateOne` inside the transaction. A story that needs another
 * operation EXTENDS this interface; it never bypasses it.
 */
export interface MutateCollection {
  findOne<TDoc extends Document>(filter: Filter<TDoc>): Promise<WithId<TDoc> | null>
  insertOne<TDoc extends Document>(doc: TDoc): Promise<InsertOneResult<TDoc>>
  updateOne<TDoc extends Document>(
    filter: Filter<TDoc>,
    update: UpdateFilter<TDoc>,
  ): Promise<UpdateResult>
  findOneAndUpdate<TDoc extends Document>(
    filter: Filter<TDoc>,
    update: UpdateFilter<TDoc>,
    options?: FindOneAndUpdateOptions,
  ): Promise<WithId<TDoc> | null>
}

/**
 * Facts a run callback discovered inside the transaction. The committed row
 * merges them over the payload (re-validated) before the audit insert —
 * still exactly seven fields. Resolution is uniform: a stamped entity field
 * wins iff it is `!== undefined`, so an explicit `assemblyId: null` stamp
 * produces a null-assemblyId row (app-level infra shape) rather than being
 * dropped. `entity` merges key-by-key, so a callback may stamp the Assembly
 * scope and the document id in separate calls. `collection` may be stamped
 * only with the payload's OWN collection — `tx.collection` is bound to it, so
 * a differing stamp is refused with an AuditError at row-build (the abort
 * rolls the transaction back).
 */
export interface MutateStamp {
  entity?: Partial<AuditEntity>
  before?: AuditSnapshot
  after?: AuditSnapshot
}

export interface MutateTransaction {
  /**
   * The session — exposed for callers that bind their own driver operations
   * (the seed CLIs pass it to `insertAssembly`'s session passthrough). Every
   * write through the raw collection must carry it; the `collection`/
   * `bound` handles below already do.
   */
  readonly session: ClientSession
  /** Session-bound handle for the payload's `entity.collection`. */
  readonly collection: MutateCollection
  /**
   * Session-bound handle for any OTHER collection — multi-op transactions
   * (AD-8's headroom: a counter `$inc` via `bound('counters')` and the
   * insert committing together, Story 6.1).
   */
  bound(name: string): MutateCollection
  /** Records discovered facts; see `MutateStamp`. */
  stamp(fields: MutateStamp): void
}

export interface MutateOptions {
  /**
   * Resolve through this client instead of the process singleton — the
   * DB-free test seam (the unit suite injects a fake client/session) and the
   * seed CLIs' already-connected client. Importing this module never
   * connects either way (1.1's frozen dead-URI posture).
   */
  client?: MongoClient
}

// ── auditLogs collection + lazy index ensure ───────────────────────────────

export const AUDIT_LOGS_COLLECTION = 'auditLogs'

/**
 * The `auditLogs` indexes — lazy-ensured OUTSIDE the transaction on the
 * first mutate per client (DDL is illegal inside one), mirroring 1.8's
 * ASSEMBLY_INDEXES pattern. They serve the two read shapes the audit trail
 * needs: per-collection-per-Assembly timelines, and the per-document history
 * FR-32's "audit readable in-app per Contribution" reads.
 */
export const AUDIT_INDEXES: IndexDescription[] = [
  { key: { 'entity.collection': 1, 'entity.assemblyId': 1, at: -1 }, name: 'entity_scope_at' },
  { key: { 'entity.docId': 1, at: -1 }, name: 'entity_doc_at' },
]

/**
 * The `auditLogs` collection. With no `client`, the process singleton from
 * core/db (constructed on THIS first call — importing never connects). The
 * `client` parameter is the DB-free test seam.
 */
export function auditCollection(client?: MongoClient): Collection<AuditRow> {
  const db = client ? client.db() : getDb()
  return db.collection<AuditRow>(AUDIT_LOGS_COLLECTION)
}

/** Creates the auditLogs indexes. Idempotent — safe on every run. */
export async function ensureAuditIndexes(collection: Collection<AuditRow>): Promise<void> {
  await collection.createIndexes(AUDIT_INDEXES)
}

// One ensure per client, memoized: createIndexes is a DDL round-trip that
// must never repeat per write (M0 ops budget) nor sit inside a transaction.
// Keyed by client so each injected fake (fresh per test scenario) pays it
// exactly once; a failed ensure is dropped so the next mutate retries.
const ensuredClients = new WeakMap<MongoClient, Promise<void>>()

async function ensureAuditIndexesOnce(client: MongoClient): Promise<void> {
  let pending = ensuredClients.get(client)
  if (pending === undefined) {
    pending = ensureAuditIndexes(auditCollection(client))
    ensuredClients.set(client, pending)
    // A failed ensure must not poison the memo — drop it so the next mutate
    // retries. The awaiting caller still receives the rejection below.
    pending.catch(() => {
      ensuredClients.delete(client)
    })
  }
  await pending
}

// ── Session-bound handle ───────────────────────────────────────────────────

function sessionBoundCollection(
  client: MongoClient,
  name: string,
  session: ClientSession,
): MutateCollection {
  // The driver collection is the same object regardless of the generic the
  // interface advertises — the session injection is the only behavior this
  // wrapper adds, so the casts are confined to this seam.
  const collection = client.db().collection(name) as Collection<Document>
  // The generic TDoc and the driver's Filter<Document> differ only in the
  // $where `this`-type — an artifact of the wrapper's seam, not a real
  // variance; the casts are confined to this one function.
  return {
    findOne: <TDoc extends Document>(filter: Filter<TDoc>): Promise<WithId<TDoc> | null> =>
      collection.findOne(filter as unknown as Filter<Document>, { session }) as Promise<
        WithId<TDoc> | null
      >,
    insertOne: <TDoc extends Document>(doc: TDoc): Promise<InsertOneResult<TDoc>> =>
      collection.insertOne(doc, { session }) as Promise<InsertOneResult<TDoc>>,
    updateOne: <TDoc extends Document>(
      filter: Filter<TDoc>,
      update: UpdateFilter<TDoc>,
    ): Promise<UpdateResult> =>
      collection.updateOne(
        filter as unknown as Filter<Document>,
        update as unknown as UpdateFilter<Document>,
        { session },
      ) as Promise<UpdateResult>,
    findOneAndUpdate: <TDoc extends Document>(
      filter: Filter<TDoc>,
      update: UpdateFilter<TDoc>,
      options?: FindOneAndUpdateOptions,
    ): Promise<WithId<TDoc> | null> =>
      collection.findOneAndUpdate(
        filter as unknown as Filter<Document>,
        update as unknown as UpdateFilter<Document>,
        { ...options, session },
      ) as Promise<WithId<TDoc> | null>,
  }
}

// ── Validation ─────────────────────────────────────────────────────────────

function describe(value: unknown): string {
  if (typeof value === 'string') return JSON.stringify(value)
  if (value === null || value === undefined) return String(value)
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value) ?? Object.prototype.toString.call(value)
    } catch {
      return String(value)
    }
  }
  return `${typeof value} ${String(value)}`
}

function validateActor(actor: unknown): asserts actor is Actor {
  if (!isActor(actor)) {
    throw new AuditError(
      `audit actor ${describe(actor)} is not a valid actor — expected a Staff User id, or exactly "system:bootstrap" / "system:migration:<runId>".`,
    )
  }
}

function validateAction(action: unknown): asserts action is string {
  if (
    typeof action !== 'string' ||
    action.trim().length === 0 ||
    CONTROL_CHARACTER_PATTERN.test(action)
  ) {
    throw new AuditError(
      `audit action ${describe(action)} is not a valid action — expected a non-empty string naming what happened.`,
    )
  }
}

function validateEntity(entity: AuditEntity): void {
  if (typeof entity.collection !== 'string' || entity.collection.trim().length === 0) {
    throw new AuditError(
      `audit entity collection ${describe(entity.collection)} is not a valid collection — expected a non-empty string.`,
    )
  }
  if (entity.assemblyId !== null) {
    if (typeof entity.assemblyId !== 'string' || !OBJECT_ID_PATTERN.test(entity.assemblyId)) {
      throw new AuditError(
        `audit entity assemblyId ${describe(entity.assemblyId)} is not a valid Assembly id — expected a 24-hex ObjectId string, or null (app-level infra rows only; domain rows always carry their Assembly).`,
      )
    }
  }
  if (entity.docId !== undefined) {
    if (typeof entity.docId !== 'string' || !OBJECT_ID_PATTERN.test(entity.docId)) {
      throw new AuditError(
        `audit entity docId ${describe(entity.docId)} is not a valid document id — expected a 24-hex ObjectId string, or no docId.`,
      )
    }
  }
}

function validateRecord(field: string, value: unknown): void {
  if (value === null) return
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw new AuditError(
      `audit ${field} ${describe(value)} is not a valid snapshot — expected a plain object (ids stringified) or null.`,
    )
  }
}

// ── mutate() ───────────────────────────────────────────────────────────────

function buildAuditRow(payload: MutatePayload, stamps: MutateStamp): AuditRow {
  // Uniform stamp resolution: a stamped entity field wins IFF it is
  // !== undefined — assemblyId included, so an explicit null stamp produces
  // a null-assemblyId row (re-validated below) instead of being silently
  // dropped by `??`. The collection is the one field that cannot follow a
  // stamp: tx.collection is bound to the payload's collection, so a row
  // describing a DIFFERENT collection could never be honest — a differing
  // stamp is refused (equal or absent passes).
  const stampedCollection = stamps.entity?.collection
  if (stampedCollection !== undefined && stampedCollection !== payload.entity.collection) {
    throw new AuditError(
      `audit stamp collection ${describe(stampedCollection)} does not match the payload collection ${describe(payload.entity.collection)} — tx.collection is bound to the payload's collection, so the row can never honestly follow a different stamp.`,
    )
  }
  const collection = stampedCollection ?? payload.entity.collection
  const assemblyId =
    stamps.entity?.assemblyId !== undefined
      ? stamps.entity.assemblyId
      : payload.entity.assemblyId
  const docId = stamps.entity?.docId !== undefined ? stamps.entity.docId : payload.entity.docId
  const entity: AuditEntity =
    docId === undefined ? { collection, assemblyId } : { collection, assemblyId, docId }
  // Stamped facts re-validate: a bad stamp aborts the transaction like any
  // other failure — a malformed row never commits.
  validateEntity(entity)
  const before = stamps.before !== undefined ? stamps.before : payload.before
  const after = stamps.after !== undefined ? stamps.after : payload.after
  validateRecord('before', before)
  validateRecord('after', after)
  return {
    actor: payload.actor,
    action: payload.action,
    entity,
    before,
    after,
    at: utcIso(),
    meta: payload.meta ?? {},
  }
}

/**
 * The write path's core (AD-7): run the callback inside one MongoDB
 * transaction, insert the audit row on the SAME session, commit both — or
 * abort both. Any throw (the run's, the audit insert's, the commit's) rolls
 * the whole thing back and re-throws the ORIGINAL error; `mutate()` never
 * half-commits and never swallows.
 *
 * The commit arm's honest caveat: a commit that FAILS AFTER THE SERVER
 * APPLIED IT cannot be uncommitted — the ambiguous-commit window is real,
 * and the best-effort abort cannot close it. That is exactly why retry
 * idempotency comes from unique indexes only, never from client-supplied
 * keys (below): a retried write after an ambiguous commit is refused by the
 * index, not duplicated.
 *
 * Ordering, pinned by test: payload validation (before anything exists) →
 * lazy index ensure (outside the transaction — DDL is illegal inside one) →
 * session → transaction → run → audit insert → commit. Retry idempotency
 * comes from unique indexes only — never from client-supplied keys (the
 * C-5 IdempotencyKey rejection stands).
 */
export async function mutate<T>(
  payload: MutatePayload,
  run: (tx: MutateTransaction) => Promise<T>,
  options: MutateOptions = {},
): Promise<T> {
  // Validation first — a malformed actor/action/entity fails before any
  // session, transaction or write exists (the seed CLIs' fail-before-write
  // doctrine, applied to the write path itself).
  validateActor(payload.actor)
  validateAction(payload.action)
  validateEntity(payload.entity)
  validateRecord('before', payload.before)
  validateRecord('after', payload.after)
  if (payload.meta !== undefined) validateRecord('meta', payload.meta)

  const client = options.client ?? getMongoClient()
  await ensureAuditIndexesOnce(client)

  const session = client.startSession()
  const stamps: MutateStamp = {}
  let transactionStarted = false
  try {
    session.startTransaction()
    transactionStarted = true
    const tx: MutateTransaction = {
      session,
      collection: sessionBoundCollection(client, payload.entity.collection, session),
      bound: (name: string) => sessionBoundCollection(client, name, session),
      stamp: (fields: MutateStamp) => {
        if (fields.entity !== undefined) {
          stamps.entity = { ...stamps.entity, ...fields.entity }
        }
        if (fields.before !== undefined) stamps.before = fields.before
        if (fields.after !== undefined) stamps.after = fields.after
      },
    }
    const result = await run(tx)
    const row = buildAuditRow(payload, stamps)
    await auditCollection(client).insertOne(row, { session })
    await session.commitTransaction()
    return result
  } catch (error) {
    if (transactionStarted) {
      try {
        await session.abortTransaction()
      } catch {
        // The abort is best-effort: a failure here must never mask the
        // original error (the run's throw or the audit insert's), which the
        // matrix pins as the re-thrown one.
      }
    }
    throw error
  } finally {
    try {
      await session.endSession()
    } catch {
      // endSession returns the session to the client's pool; a failure
      // there is never worth masking the real outcome.
    }
  }
}
