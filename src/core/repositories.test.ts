// Spec 1.6 matrix rows "Repository read", "Hostile parameter" and "Protected
// surface" — DB-free per the owner's standing 2026-12-22 decision: a fake
// client enforces the structural scope (documents match only on _id AND
// assemblyId), records every filter/update it receives, and the audit rows
// land in the same fake so force-injection and the audit payload are read
// off one world. The live path is the spec's documented operator check.
import { ObjectId } from 'mongodb'
import { describe, expect, it } from 'vitest'
import type { AssemblyContext } from './assembly.ts'
import { AuditError, type AuditRow } from './audit.ts'
import {
  PROTECTED_COLLECTIONS,
  RepositoryError,
  createRepository,
  type DomainDocument,
} from './repositories.ts'

// Test file: the runtime driver import is sanctioned here (the lint rule
// exempts tests) — the fakes need real ObjectIds for their equality checks.

const ASSEMBLY_A = '507f1f77bcf86cd799439011'
const ASSEMBLY_B = '507f1f77bcf86cd799439012'

const ctxA: AssemblyContext = {
  assemblyId: ASSEMBLY_A,
  code: 'REPO-A',
  name: 'Assembly A',
  level: 'assembly',
}
const ctxB: AssemblyContext = {
  assemblyId: ASSEMBLY_B,
  code: 'REPO-B',
  name: 'Assembly B',
  level: 'assembly',
}

interface StoredDoc extends DomainDocument {
  label?: string
  amount?: number
  /** Nested-id shape (the AssemblyDocument.parentId precedent) — the deep
   * stringify walk's target: an ObjectId inside an object inside the doc. */
  profile?: { owner: ObjectId; tags: ObjectId[]; joinedAt: Date }
}

interface FakeWorld {
  client: import('mongodb').MongoClient
  auditRows: AuditRow[]
  auditInsertOptions: unknown[]
  filters: unknown[]
  updates: Array<{ collection: string; filter: unknown; update: unknown }>
  writeSessions: unknown[]
}

/**
 * The fake client: `db().collection(name)` serves a per-name store; reads
 * match ONLY on `_id` AND `assemblyId` (the structural scope the factory
 * promises — a document from another Assembly simply does not match, which
 * is the "wrong-Assembly id → not found" row proven at the query level);
 * the `auditLogs` collection captures the rows mutate() commits, and every
 * write records the session option it carried.
 *
 * `updateMiss`: the updateOne arm answers matchedCount 0 WITHOUT applying
 * anything even though the store holds the document — the race seam for the
 * "scoped read saw it, scoped write matched nothing" row (a success row for
 * a write that changed nothing must never commit).
 */
function fakeWorld(worldOptions: { updateMiss?: boolean } = {}): FakeWorld {
  const stores = new Map<string, StoredDoc[]>()
  const auditRows: AuditRow[] = []
  const auditInsertOptions: unknown[] = []
  const filters: unknown[] = []
  const updates: Array<{ collection: string; filter: unknown; update: unknown }> = []
  const writeSessions: unknown[] = []

  const session = {
    startTransaction: () => undefined,
    commitTransaction: async () => undefined,
    abortTransaction: async () => undefined,
    endSession: async () => undefined,
  }

  const matches = (doc: StoredDoc, filter: { _id?: unknown; assemblyId?: unknown }): boolean => {
    if (filter._id !== undefined && !(doc._id as ObjectId).equals(filter._id as ObjectId)) {
      return false
    }
    if (
      filter.assemblyId !== undefined &&
      !(doc.assemblyId as ObjectId).equals(filter.assemblyId as ObjectId)
    ) {
      return false
    }
    return true
  }

  const client = {
    startSession: () => session,
    db: () => ({
      collection: (name: string) => {
        if (name === 'auditLogs') {
          return {
            createIndexes: async () => undefined,
            insertOne: async (row: AuditRow, options: unknown) => {
              auditInsertOptions.push(options)
              auditRows.push(row)
              return { acknowledged: true }
            },
          }
        }
        const store = stores.get(name) ?? []
        stores.set(name, store)
        return {
          findOne: async (filter: { _id?: unknown; assemblyId?: unknown }) => {
            filters.push(filter)
            return store.find((doc) => matches(doc, filter)) ?? null
          },
          insertOne: async (doc: StoredDoc, options: { session?: unknown }) => {
            writeSessions.push(options?.session)
            store.push(doc)
            return { acknowledged: true }
          },
          updateOne: async (
            filter: { _id?: unknown; assemblyId?: unknown },
            update: unknown,
            options?: { session?: unknown },
          ) => {
            filters.push(filter)
            updates.push({ collection: name, filter, update })
            writeSessions.push(options?.session)
            if (worldOptions.updateMiss) {
              // The race seam: matched nothing, applied nothing.
              return { acknowledged: true, matchedCount: 0, modifiedCount: 0 }
            }
            const doc = store.find((candidate) => matches(candidate, filter))
            if (doc === undefined) {
              return { acknowledged: true, matchedCount: 0, modifiedCount: 0 }
            }
            const set = (update as { $set?: Record<string, unknown> }).$set ?? {}
            Object.assign(doc, set)
            return { acknowledged: true, matchedCount: 1, modifiedCount: 1 }
          },
          findOneAndUpdate: async (filter: unknown, update: unknown) => {
            filters.push(filter)
            updates.push({ collection: name, filter, update })
            return null
          },
        }
      },
    }),
  } as unknown as import('mongodb').MongoClient

  return { client, auditRows, auditInsertOptions, filters, updates, writeSessions }
}

describe('PROTECTED_COLLECTIONS — AD-7 five plus notes (C-10)', () => {
  it('declares exactly the six append/correct-only collections', () => {
    expect([...PROTECTED_COLLECTIONS]).toEqual([
      'contributions',
      'welfareEntries',
      'consentChanges',
      'attendanceRecords',
      'messages',
      'notes',
    ])
  })
})

describe('matrix row "Repository read" — findById is structurally scoped', () => {
  it('the filter is exactly {_id, assemblyId} — both real ObjectIds from the args', async () => {
    const world = fakeWorld()
    const repo = createRepository<StoredDoc>('people', { client: world.client })
    const id = new ObjectId()
    // Seed a document through the world's own store by inserting via the repo
    // is circular for this row — read the captured filter off a miss instead:
    // the filter the factory built is what the matrix pins.
    await repo.findById(ctxA, id.toHexString())
    expect(world.filters).toHaveLength(1)
    const filter = world.filters[0] as { _id: ObjectId; assemblyId: ObjectId }
    expect(Object.keys(filter).sort()).toEqual(['_id', 'assemblyId'])
    expect(filter._id).toBeInstanceOf(ObjectId)
    expect(filter.assemblyId).toBeInstanceOf(ObjectId)
    expect(filter._id.toHexString()).toBe(id.toHexString())
    expect(filter.assemblyId.toHexString()).toBe(ASSEMBLY_A)
  })

  it('returns the document when it belongs to the context Assembly', async () => {
    const world = fakeWorld()
    const repo = createRepository<StoredDoc>('people', { client: world.client })
    const id = await repo.insert(ctxA, 'system:bootstrap', 'person.create', { label: 'Ama' })
    const found = await repo.findById(ctxA, id)
    expect(found).not.toBeNull()
    expect(found!.label).toBe('Ama')
    expect(found!.assemblyId.toHexString()).toBe(ASSEMBLY_A)
  })

  it('a wrong-Assembly id is not found — no cross-scope leak (matrix error column)', async () => {
    const world = fakeWorld()
    const repo = createRepository<StoredDoc>('people', { client: world.client })
    const id = await repo.insert(ctxA, 'system:bootstrap', 'person.create', { label: 'Ama' })
    // The same id, read through Assembly B's context: the scope is in the
    // query (assemblyId: B), so the document simply does not match.
    expect(await repo.findById(ctxB, id)).toBeNull()
    // And the captured filter proves the scope was in the query, not a
    // post-filter: every read filter carries exactly one assemblyId — B's.
    const lastFilter = world.filters[world.filters.length - 1] as { assemblyId: ObjectId }
    expect(lastFilter.assemblyId.toHexString()).toBe(ASSEMBLY_B)
  })

  it('a malformed id or context assemblyId raises the named RepositoryError', async () => {
    const world = fakeWorld()
    const repo = createRepository<StoredDoc>('people', { client: world.client })
    await expect(repo.findById(ctxA, 'not-an-id')).rejects.toThrowError(RepositoryError)
    await expect(
      repo.findById({ ...ctxA, assemblyId: 'nope' }, new ObjectId().toHexString()),
    ).rejects.toThrowError(RepositoryError)
    expect(world.filters).toHaveLength(0)
  })
})

describe('matrix row "Hostile parameter" — force-injected assemblyId wins', () => {
  it('insert: a caller-supplied assemblyId/_id in data cannot override the context', async () => {
    const world = fakeWorld()
    const repo = createRepository<StoredDoc>('people', { client: world.client })
    const hostile = { label: 'Hostile', assemblyId: ASSEMBLY_B, _id: 'HOSTILE' } as unknown as {
      label: string
    }
    const id = await repo.insert(ctxA, 'system:bootstrap', 'person.create', hostile)
    // The stored document carries the CONTEXT's Assembly and a factory-minted
    // id — the hostile values were overwritten (force-injected last).
    expect(id).toMatch(/^[0-9a-f]{24}$/)
    const found = await repo.findById(ctxA, id)
    expect(found!.assemblyId.toHexString()).toBe(ASSEMBLY_A)
    expect(found!._id.toHexString()).toBe(id)
    // The hostile Assembly's scope sees nothing.
    expect(await repo.findById(ctxB, id)).toBeNull()
  })

  it('updateById: a hostile changes.assemblyId is stripped — $set carries only the change', async () => {
    const world = fakeWorld()
    const repo = createRepository<StoredDoc>('people', { client: world.client })
    const id = await repo.insert(ctxA, 'system:bootstrap', 'person.create', { label: 'Ama' })
    const hostileChanges = { label: 'Renamed', assemblyId: ASSEMBLY_B } as unknown as {
      label: string
    }
    await repo.updateById(ctxA, '507f1f77bcf86cd799439033', 'person.rename', id, hostileChanges)
    const update = world.updates[world.updates.length - 1]!
    expect(update.update).toEqual({ $set: { label: 'Renamed' } })
    const found = await repo.findById(ctxA, id)
    expect(found!.assemblyId.toHexString()).toBe(ASSEMBLY_A)
    expect(found!.label).toBe('Renamed')
  })

  it('the write path is scoped too — the update reads through the same structural filter', async () => {
    const world = fakeWorld()
    const repo = createRepository<StoredDoc>('people', { client: world.client })
    const id = await repo.insert(ctxA, 'system:bootstrap', 'person.create', { label: 'Ama' })
    // Assembly B's update of Assembly A's document: the read inside the
    // transaction carries B's scope, the document never matches, and the
    // update refuses loudly with no audit row.
    await expect(
      repo.updateById(ctxB, 'system:bootstrap', 'person.rename', id, { label: 'Nope' }),
    ).rejects.toThrowError(RepositoryError)
    const lastFilter = world.filters[world.filters.length - 1] as { assemblyId: ObjectId }
    expect(lastFilter.assemblyId.toHexString()).toBe(ASSEMBLY_B)
    expect(world.auditRows).toHaveLength(1) // only the insert's row
    // The document is untouched.
    expect((await repo.findById(ctxA, id))!.label).toBe('Ama')
  })
})

describe('writes are audited through mutate() — actor + action required', () => {
  it('insert commits one audit row: entity scoped, after snapshot with stringified ids', async () => {
    const world = fakeWorld()
    const repo = createRepository<StoredDoc>('people', { client: world.client })
    const id = await repo.insert(ctxA, '507f1f77bcf86cd799439033', 'person.create', {
      label: 'Ama',
    })
    expect(world.auditRows).toHaveLength(1)
    const row = world.auditRows[0]!
    expect(row.actor).toBe('507f1f77bcf86cd799439033')
    expect(row.action).toBe('person.create')
    expect(row.entity).toEqual({ collection: 'people', assemblyId: ASSEMBLY_A, docId: id })
    expect(row.before).toBeNull()
    expect(row.after).toMatchObject({ label: 'Ama' })
    // AD-13: the snapshot carries stringified ids — no ObjectId in the row.
    expect(row.after!['_id']).toBe(id)
    expect(row.after!['assemblyId']).toBe(ASSEMBLY_A)
    expect(row.at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
    // The domain insert and the audit insert rode ONE session — the
    // transaction the factory's write ran inside.
    expect(world.writeSessions[0]).toBeDefined()
    expect(world.auditInsertOptions[0]).toEqual({ session: world.writeSessions[0] })
  })

  it('updateById stamps before/after discovered inside the transaction', async () => {
    const world = fakeWorld()
    const repo = createRepository<StoredDoc>('people', { client: world.client })
    const id = await repo.insert(ctxA, 'system:bootstrap', 'person.create', { label: 'Ama' })
    await repo.updateById(ctxA, 'staff-ama', 'person.rename', id, { label: 'Ama Mensah' })
    const row = world.auditRows[world.auditRows.length - 1]!
    expect(row.action).toBe('person.rename')
    expect(row.before).toMatchObject({ label: 'Ama' })
    expect(row.after).toMatchObject({ label: 'Ama Mensah' })
    expect(row.entity.docId).toBe(id)
  })

  it('a malformed actor refuses the write — AuditError, nothing stored', async () => {
    const world = fakeWorld()
    const repo = createRepository<StoredDoc>('people', { client: world.client })
    await expect(repo.insert(ctxA, '', 'person.create', { label: 'Ama' })).rejects.toThrowError(
      AuditError,
    )
    expect(await repo.findById(ctxA, new ObjectId().toHexString())).toBeNull()
    expect(world.auditRows).toHaveLength(0)
  })
})

describe('matrix row "Protected surface" — append-only repos carry no destructive keys', () => {
  it('a PROTECTED_COLLECTIONS repo exposes exactly findById + insert (runtime pin)', () => {
    const world = fakeWorld()
    for (const name of PROTECTED_COLLECTIONS) {
      const repo = createRepository<StoredDoc>(name, { client: world.client })
      expect(Object.keys(repo).sort(), name).toEqual(['findById', 'insert'])
      for (const destructive of [
        'updateById',
        'updateOne',
        'update',
        'deleteOne',
        'delete',
        'remove',
        'findOneAndUpdate',
        'bulkWrite',
      ]) {
        expect(destructive in repo, `${name}.${destructive}`).toBe(false)
      }
      // Frozen: the surface cannot gain a key after construction.
      expect(Object.isFrozen(repo)).toBe(true)
    }
  })

  it('a protected name passed as a non-literal string still gets the safe runtime surface', () => {
    const world = fakeWorld()
    const name: string = 'contributions'
    const repo = createRepository<StoredDoc>(name, { client: world.client })
    // The type widens to the standard surface for a non-literal string, but
    // the RUNTIME decision is structural: append-only regardless.
    expect(Object.keys(repo).sort()).toEqual(['findById', 'insert'])
  })

  it('the appendOnly option narrows a non-protected collection too', () => {
    const world = fakeWorld()
    const repo = createRepository<StoredDoc>('people', { client: world.client, appendOnly: true })
    expect(Object.keys(repo).sort()).toEqual(['findById', 'insert'])
  })

  it('appendOnly: false cannot WIDEN a protected collection — still no updateById (runtime pin)', () => {
    // The flag can only narrow, never widen: 'contributions' is pinned
    // append-only by the frozen matrix, so an explicit false must not hand
    // back a CorrectableRepository with its live updateById. (The type
    // overload already says ScopedRepository — this pins the runtime half of
    // the same contract.)
    const world = fakeWorld()
    const repo = createRepository<StoredDoc>('contributions', {
      client: world.client,
      appendOnly: false,
    })
    expect(Object.keys(repo).sort()).toEqual(['findById', 'insert'])
    for (const destructive of ['updateById', 'updateOne', 'deleteOne', 'remove', 'bulkWrite']) {
      expect(destructive in repo, destructive).toBe(false)
    }
    expect(Object.isFrozen(repo)).toBe(true)
  })

  it('the standard (non-append-only) surface adds updateById — and nothing destructive beyond it', () => {
    const world = fakeWorld()
    const repo = createRepository<StoredDoc>('people', { client: world.client })
    expect(Object.keys(repo).sort()).toEqual(['findById', 'insert', 'updateById'])
    for (const destructive of ['updateOne', 'deleteOne', 'delete', 'remove', 'bulkWrite']) {
      expect(destructive in repo, destructive).toBe(false)
    }
    expect(Object.isFrozen(repo)).toBe(true)
  })

  // Compile pin: the append-only surface has NO updateById key at the type
  // level either. If the factory ever regresses to exposing one, the
  // assignment below becomes `true = false` and `pnpm typecheck` fails —
  // vitest itself strips types, so this pin rides the typecheck gate.
  it('compile pin — the append-only type surface excludes updateById', () => {
    const repo = createRepository<StoredDoc>('contributions', { client: fakeWorld().client })
    type HasUpdateById = 'updateById' extends keyof typeof repo ? true : false
    const hasUpdateById: HasUpdateById = false
    expect(hasUpdateById).toBe(false)

    const standard = createRepository<StoredDoc>('people', { client: fakeWorld().client })
    type StandardHasUpdateById = 'updateById' extends keyof typeof standard ? true : false
    const standardHasUpdateById: StandardHasUpdateById = true
    expect(standardHasUpdateById).toBe(true)
  })
})

// Review-round pins: updateById never commits a no-op row, and the audit
// snapshot deep-stringifies ObjectIds at every depth (AD-13).
describe('updateById discipline — no no-op rows, no raw ObjectIds in snapshots', () => {
  it('empty changes refuse BEFORE mutate() — RepositoryError, no transaction, no row', async () => {
    const world = fakeWorld()
    const repo = createRepository<StoredDoc>('people', { client: world.client })
    const id = await repo.insert(ctxA, 'system:bootstrap', 'person.create', { label: 'Ama' })
    // Genuinely empty:
    await expect(
      repo.updateById(ctxA, 'system:bootstrap', 'person.rename', id, {}),
    ).rejects.toThrowError(RepositoryError)
    // Stripped to empty — only factory-owned fields:
    await expect(
      repo.updateById(ctxA, 'system:bootstrap', 'person.rename', id, {
        assemblyId: ASSEMBLY_B,
      } as unknown as { label: string }),
    ).rejects.toThrowError(RepositoryError)
    // Only the insert's row — a no-op update commits nothing, and no
    // $set: {} ever rides to the driver.
    expect(world.auditRows).toHaveLength(1)
    expect(world.updates).toHaveLength(0)
  })

  it('a missed update (matchedCount 0) throws INSIDE the transaction — abort, no row', async () => {
    const world = fakeWorld({ updateMiss: true })
    const repo = createRepository<StoredDoc>('people', { client: world.client })
    const id = await repo.insert(ctxA, 'system:bootstrap', 'person.create', { label: 'Ama' })
    // The scoped read inside the transaction sees the document, but the
    // scoped write matches nothing (the race seam): the RepositoryError
    // thrown inside the run aborts — a success row for a write that changed
    // nothing must never commit.
    await expect(
      repo.updateById(ctxA, 'system:bootstrap', 'person.rename', id, { label: 'X' }),
    ).rejects.toThrowError(RepositoryError)
    expect(world.auditRows).toHaveLength(1) // only the insert's row
    // The document is untouched.
    expect((await repo.findById(ctxA, id))!.label).toBe('Ama')
  })

  it('the insert snapshot deep-stringifies ObjectIds at every depth (AD-13)', async () => {
    const world = fakeWorld()
    const repo = createRepository<StoredDoc>('people', { client: world.client })
    const owner = new ObjectId()
    const tag = new ObjectId()
    const joinedAt = new Date('2026-12-22T09:00:00.000Z')
    const id = await repo.insert(ctxA, 'system:bootstrap', 'person.create', {
      label: 'Ama',
      profile: { owner, tags: [tag], joinedAt },
    })
    const row = world.auditRows[0]!
    const profile = row.after!['profile'] as { owner: string; tags: string[]; joinedAt: Date }
    // Nested ObjectId → hex at depth (the AssemblyDocument.parentId shape).
    expect(profile.owner).toBe(owner.toHexString())
    expect(profile.tags).toEqual([tag.toHexString()])
    // Dates pass through as-is (legal BSON, not ids) — the same instance.
    expect(profile.joinedAt).toBe(joinedAt)
    // The top-level ids stringify as before.
    expect(row.after!['_id']).toBe(id)
    expect(row.after!['assemblyId']).toBe(ASSEMBLY_A)
  })

  it('the updateById after-merge deep-stringifies caller ObjectIds too', async () => {
    const world = fakeWorld()
    const repo = createRepository<StoredDoc>('people', { client: world.client })
    const owner = new ObjectId()
    const tag = new ObjectId()
    const joinedAt = new Date('2026-12-22T09:00:00.000Z')
    const id = await repo.insert(ctxA, 'system:bootstrap', 'person.create', { label: 'Ama' })
    await repo.updateById(ctxA, 'staff-ama', 'person.repoint', id, {
      profile: { owner, tags: [tag], joinedAt },
    })
    const row = world.auditRows[world.auditRows.length - 1]!
    const profile = row.after!['profile'] as { owner: string; tags: string[]; joinedAt: Date }
    expect(profile.owner).toBe(owner.toHexString())
    expect(profile.tags).toEqual([tag.toHexString()])
    expect(profile.joinedAt).toBe(joinedAt)
    // before carries the old state, ids stringified.
    expect(row.before).toMatchObject({ label: 'Ama' })
    expect(row.before!['_id']).toBe(id)
  })
})
