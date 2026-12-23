// Spec 1.6 matrix rows, DB-free per the owner's standing 2026-12-22 decision
// (no mongodb-memory-server): an injected fake client/session proves the
// commit, the abort-on-failure and the row shape — the live transaction path
// (Atlas M0 replica set) is the spec's documented operator check.
//
// The fake mirrors the driver's session contract: startSession →
// startTransaction → (ops carrying the session) → commitTransaction, with
// abortTransaction on any throw and endSession always last. Every event is
// recorded in order, so the ordering pins (index ensure BEFORE the session;
// abort WITHOUT commit) are read directly off the event list.
import { describe, expect, it } from 'vitest'
import type { ClientSession, MongoClient } from 'mongodb'
import {
  AUDIT_INDEXES,
  AUDIT_LOGS_COLLECTION,
  AuditError,
  ensureAuditIndexes,
  isActor,
  isSystemActor,
  mutate,
  type AuditRow,
} from './audit.ts'

const ASSEMBLY_HEX = '507f1f77bcf86cd799439011'
const DOC_HEX = '507f1f77bcf86cd799439022'

interface FakeMongo {
  client: MongoClient
  session: ClientSession
  events: string[]
  auditRows: AuditRow[]
  auditInsertOptions: unknown[]
  domainWrites: Array<{ collection: string; doc: unknown; options: unknown }>
  domainUpdates: Array<{ collection: string; filter: unknown; update: unknown; options: unknown }>
  createIndexesSpecs: unknown[]
}

function fakeMongo(
  options: {
    /** The error the fake audit insert throws — the "audit insert fails" row. */
    auditInsertError?: unknown
    /** The error the fake createIndexes throws — the ensure-failure path. */
    createIndexesError?: unknown
  } = {},
): FakeMongo {
  const events: string[] = []
  const auditRows: AuditRow[] = []
  const auditInsertOptions: unknown[] = []
  const domainWrites: Array<{ collection: string; doc: unknown; options: unknown }> = []
  const domainUpdates: Array<{
    collection: string
    filter: unknown
    update: unknown
    options: unknown
  }> = []
  const createIndexesSpecs: unknown[] = []

  const session = {
    startTransaction: () => {
      events.push('startTransaction')
    },
    commitTransaction: async () => {
      events.push('commitTransaction')
    },
    abortTransaction: async () => {
      events.push('abortTransaction')
    },
    endSession: async () => {
      events.push('endSession')
    },
  } as unknown as ClientSession

  const client = {
    startSession: () => {
      events.push('startSession')
      return session
    },
    db: () => ({
      collection: (name: string) => {
        if (name === AUDIT_LOGS_COLLECTION) {
          return {
            createIndexes: async (specs: unknown) => {
              events.push('createIndexes')
              createIndexesSpecs.push(specs)
              if (options.createIndexesError !== undefined) throw options.createIndexesError
            },
            insertOne: async (row: AuditRow, insertOptions: unknown) => {
              events.push('auditInsert')
              auditInsertOptions.push(insertOptions)
              if (options.auditInsertError !== undefined) throw options.auditInsertError
              auditRows.push(row)
              return { acknowledged: true }
            },
          }
        }
        return {
          insertOne: async (doc: unknown, insertOptions: unknown) => {
            events.push(`domainInsert:${name}`)
            domainWrites.push({ collection: name, doc, options: insertOptions })
            return { acknowledged: true }
          },
          updateOne: async (filter: unknown, update: unknown, updateOptions: unknown) => {
            events.push(`domainUpdate:${name}`)
            domainUpdates.push({ collection: name, filter, update, options: updateOptions })
            return { acknowledged: true, matchedCount: 1, modifiedCount: 1 }
          },
          findOne: async () => {
            events.push(`domainFind:${name}`)
            return null
          },
          findOneAndUpdate: async (filter: unknown, update: unknown, fnaOptions: unknown) => {
            events.push(`domainFindAndUpdate:${name}`)
            domainUpdates.push({ collection: name, filter, update, options: fnaOptions })
            return null
          },
        }
      },
    }),
  } as unknown as MongoClient

  return {
    client,
    session,
    events,
    auditRows,
    auditInsertOptions,
    domainWrites,
    domainUpdates,
    createIndexesSpecs,
  }
}

const VALID_PAYLOAD = {
  actor: 'system:bootstrap',
  action: 'assembly.create',
  entity: { collection: 'assemblies', assemblyId: null },
  before: null,
  after: { code: 'OSO-001', name: 'Osu Assembly' },
  meta: { source: 'seed:assembly' },
} as const

describe('mutate — matrix row "Happy write": domain + audit commit in one transaction', () => {
  it('runs the callback, inserts the audit row on the same session, commits, returns the result', async () => {
    const world = fakeMongo()
    const result = await mutate(
      { ...VALID_PAYLOAD, entity: { collection: 'assemblies', assemblyId: ASSEMBLY_HEX } },
      async (tx) => {
        await tx.collection.insertOne({ code: 'OSO-001' })
        return 'run-result'
      },
      { client: world.client },
    )
    expect(result).toBe('run-result')
    // The full ordering: ensure → session → transaction → domain write →
    // audit insert → commit → session end.
    expect(world.events).toEqual([
      'createIndexes',
      'startSession',
      'startTransaction',
      'domainInsert:assemblies',
      'auditInsert',
      'commitTransaction',
      'endSession',
    ])
    // Both writes carried the transaction session — neither could have
    // escaped the transaction.
    expect(world.domainWrites[0]!.options).toEqual({ session: world.session })
    expect(world.auditInsertOptions[0]).toEqual({ session: world.session })
    expect(world.auditRows).toHaveLength(1)
  })

  it('the audit insert carries the same session object the run handle exposes', async () => {
    const world = fakeMongo()
    await mutate(VALID_PAYLOAD, async (tx) => {
      expect(tx.session).toBeDefined()
      await tx.collection.insertOne({})
    }, { client: world.client })
    expect(world.auditInsertOptions[0]).toEqual({ session: world.session })
  })
})

describe('mutate — matrix row "Run fails after writing": abort both, re-throw the original', () => {
  it('aborts without committing, keeps no audit row, re-throws the ORIGINAL error', async () => {
    const world = fakeMongo()
    const boom = new Error('run exploded after its write')
    await expect(
      mutate(VALID_PAYLOAD, async (tx) => {
        await tx.collection.insertOne({ half: 'written' })
        throw boom
      }, { client: world.client }),
    ).rejects.toBe(boom)
    // The domain write happened, then the abort — no audit insert, no commit.
    expect(world.events).toEqual([
      'createIndexes',
      'startSession',
      'startTransaction',
      'domainInsert:assemblies',
      'abortTransaction',
      'endSession',
    ])
    expect(world.auditRows).toHaveLength(0)
  })
})

describe('mutate — matrix row "Audit insert fails": domain write rolls back with it', () => {
  it('loud failure — the insert error propagates, the transaction aborts, nothing half-commits', async () => {
    const world = fakeMongo({ auditInsertError: new Error('audit write rejected') })
    await expect(
      mutate(VALID_PAYLOAD, async (tx) => {
        await tx.collection.insertOne({})
      }, { client: world.client }),
    ).rejects.toThrowError('audit write rejected')
    expect(world.events).toContain('domainInsert:assemblies')
    expect(world.events).toContain('abortTransaction')
    expect(world.events).not.toContain('commitTransaction')
    expect(world.auditRows).toHaveLength(0)
  })

  it('an abortTransaction failure never masks the original error', async () => {
    const world = fakeMongo({ auditInsertError: new Error('audit write rejected') })
    // Make the abort itself throw — the matrix pins the ORIGINAL error.
    ;(world.session as unknown as { abortTransaction: () => Promise<void> }).abortTransaction =
      async () => {
        throw new Error('abort also failed')
      }
    await expect(
      mutate(VALID_PAYLOAD, async () => undefined, { client: world.client }),
    ).rejects.toThrowError('audit write rejected')
  })
})

describe('audit row shape — matrix row "Row exactness" + the epics pin', () => {
  it('commits exactly the seven fields, at in UTC ISO, entity assemblyId string-or-null', async () => {
    const world = fakeMongo()
    await mutate(
      {
        actor: '507f1f77bcf86cd799439033',
        action: 'contribution.create',
        entity: { collection: 'contributions', assemblyId: ASSEMBLY_HEX, docId: DOC_HEX },
        before: null,
        after: { amount: 12854000 },
        meta: { source: 'test' },
      },
      async () => undefined,
      { client: world.client },
    )
    const row = world.auditRows[0]!
    // Exactly seven fields — the conventions table, no more, no less.
    expect(Object.keys(row).sort()).toEqual([
      'action',
      'actor',
      'after',
      'at',
      'before',
      'entity',
      'meta',
    ])
    expect(row.actor).toBe('507f1f77bcf86cd799439033')
    expect(row.action).toBe('contribution.create')
    expect(row.entity).toEqual({
      collection: 'contributions',
      assemblyId: ASSEMBLY_HEX,
      docId: DOC_HEX,
    })
    expect(row.before).toBeNull()
    expect(row.after).toEqual({ amount: 12854000 })
    expect(row.meta).toEqual({ source: 'test' })
    // at is UTC ISO (ends in Z, millisecond precision).
    expect(row.at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
  })

  it('assemblyId: null is carried for app-level infra rows (the bootstrap user)', async () => {
    const world = fakeMongo()
    await mutate(
      {
        actor: 'system:bootstrap',
        action: 'user.create',
        entity: { collection: 'users', assemblyId: null, docId: DOC_HEX },
        before: null,
        after: { email: 'ama@logo.church' },
      },
      async () => undefined,
      { client: world.client },
    )
    expect(world.auditRows[0]!.entity.assemblyId).toBeNull()
  })

  it('meta defaults to {} when omitted — the row still carries exactly seven fields', async () => {
    const world = fakeMongo()
    await mutate(
      {
        actor: 'system:bootstrap',
        action: 'test.action',
        entity: { collection: 'things', assemblyId: ASSEMBLY_HEX },
        before: null,
        after: {},
      },
      async () => undefined,
      { client: world.client },
    )
    const row = world.auditRows[0]!
    expect(row.meta).toEqual({})
    expect(Object.keys(row)).toHaveLength(7)
    // No docId key at all when the payload carries none — never an explicit
    // undefined.
    expect('docId' in row.entity).toBe(false)
  })

  it('stamp() merges discovered facts into the row — entity key-by-key, before/after over payload', async () => {
    const world = fakeMongo()
    await mutate(
      {
        actor: 'system:bootstrap',
        action: 'assembly.create',
        entity: { collection: 'assemblies', assemblyId: null },
        before: null,
        after: { code: 'OSO-001' },
      },
      async (tx) => {
        tx.stamp({ entity: { assemblyId: ASSEMBLY_HEX } })
        tx.stamp({ entity: { docId: DOC_HEX }, before: { seen: 1 }, after: { code: 'OSO-001' } })
        await tx.collection.insertOne({})
      },
      { client: world.client },
    )
    const row = world.auditRows[0]!
    expect(row.entity).toEqual({
      collection: 'assemblies',
      assemblyId: ASSEMBLY_HEX,
      docId: DOC_HEX,
    })
    expect(row.before).toEqual({ seen: 1 })
    expect(row.after).toEqual({ code: 'OSO-001' })
    expect(Object.keys(row).sort()).toHaveLength(7)
  })

  it('a malformed stamp aborts like any other failure — a bad row never commits', async () => {
    const world = fakeMongo()
    await expect(
      mutate(
        {
          actor: 'system:bootstrap',
          action: 'test.action',
          entity: { collection: 'things', assemblyId: ASSEMBLY_HEX },
          before: null,
          after: {},
        },
        async (tx) => {
          tx.stamp({ entity: { assemblyId: 'not-an-object-id' } })
        },
        { client: world.client },
      ),
    ).rejects.toThrowError(AuditError)
    expect(world.events).not.toContain('auditInsert')
    expect(world.events).toContain('abortTransaction')
  })

  it('an explicit null assemblyId stamp WINS — resolution is uniform !== undefined', async () => {
    // The old `??` resolution silently dropped an explicit null stamp and
    // kept the payload's assemblyId; the review pinned the uniform rule: a
    // stamped field wins iff !== undefined, null included.
    const world = fakeMongo()
    await mutate(
      {
        actor: 'system:bootstrap',
        action: 'user.create',
        entity: { collection: 'users', assemblyId: ASSEMBLY_HEX },
        before: null,
        after: { email: 'ama@logo.church' },
      },
      async (tx) => {
        tx.stamp({ entity: { assemblyId: null } })
      },
      { client: world.client },
    )
    // The null stamp produced a null-assemblyId row (the app-level infra
    // shape) — re-validated as legal, never discarded.
    expect(world.auditRows[0]!.entity.assemblyId).toBeNull()
  })

  it('a stamped collection that differs from the payload is refused — AuditError, abort', async () => {
    // tx.collection is bound to the payload's collection, so a row describing
    // a DIFFERENT collection could never be honest — the stamp is refused.
    const world = fakeMongo()
    await expect(
      mutate(
        VALID_PAYLOAD,
        async (tx) => {
          tx.stamp({ entity: { collection: 'otherCollection' } })
          await tx.collection.insertOne({})
        },
        { client: world.client },
      ),
    ).rejects.toThrowError(AuditError)
    expect(world.events).toContain('abortTransaction')
    expect(world.events).not.toContain('commitTransaction')
    expect(world.auditRows).toHaveLength(0)
  })

  it('an EQUAL collection stamp passes — the row carries it, still seven fields', async () => {
    const world = fakeMongo()
    await mutate(
      VALID_PAYLOAD,
      async (tx) => {
        tx.stamp({ entity: { collection: 'assemblies' } })
      },
      { client: world.client },
    )
    expect(world.auditRows[0]!.entity.collection).toBe('assemblies')
    expect(Object.keys(world.auditRows[0]!).sort()).toHaveLength(7)
  })
})

describe('actor guards — matrix row "Actor shape"', () => {
  const validActors = [
    'system:bootstrap',
    'system:migration:run-2026-12-22',
    'system:migration:abc_1.2-3',
    '507f1f77bcf86cd799439033', // a Staff User id
    'staff-ama', // any non-system string is a Staff id
  ]
  const malformedActors: unknown[] = [
    '', // empty
    'system:', // bare prefix
    'system:bootstrp', // near-miss
    'system:BOOTSTRAP', // case
    'system:migration:', // empty runId
    'system:migration:has space', // runId with whitespace
    ' system:bootstrap', // padded
    'system:bootstrap ', // padded
    'system:other', // undeclared system shape
    'System:bootstrap', // case variant — the prefix branch is case-INsensitive,
    'SYSTEM:migration:run-1', // so a cased near-miss is refused, never
    'SyStEm:bootstrap', // silently reinterpreted as a Staff id
    'has\nnewline', // C0 control character
    'has\u0085NEL', // C1 control character (U+0085) — the class covers C1 too
    null,
    42,
    {},
    [],
  ]

  it('accepts exactly the Staff-id and declared system shapes', () => {
    for (const actor of validActors) expect(isActor(actor), actor).toBe(true)
    expect(isSystemActor('system:bootstrap')).toBe(true)
    expect(isSystemActor('system:migration:run-1')).toBe(true)
    expect(isSystemActor('system:bootstrap ')).toBe(false)
    expect(isSystemActor('staff-ama')).toBe(false)
  })

  it('refuses malformed system actors and non-strings — AuditError, nothing touched', async () => {
    for (const actor of malformedActors) {
      const world = fakeMongo()
      await expect(
        mutate(
          {
            actor: actor as string,
            action: 'test.action',
            entity: { collection: 'things', assemblyId: null },
            before: null,
            after: {},
          },
          async () => undefined,
          { client: world.client },
        ),
        `actor ${JSON.stringify(actor)}`,
      ).rejects.toThrowError(AuditError)
      // Validation runs before anything exists — no session, no transaction,
      // no index ensure, no write (the fail-before-write doctrine).
      expect(world.events, `actor ${JSON.stringify(actor)}`).toEqual([])
    }
  })

  it('the valid shapes commit — including both declared system actors', async () => {
    for (const actor of ['system:bootstrap', 'system:migration:run-9', '507f1f77bcf86cd799439033']) {
      const world = fakeMongo()
      await mutate(
        {
          actor,
          action: 'test.action',
          entity: { collection: 'things', assemblyId: null },
          before: null,
          after: {},
        },
        async () => undefined,
        { client: world.client },
      )
      expect(world.auditRows[0]!.actor, actor).toBe(actor)
    }
  })
})

describe('payload guards — entity/action/snapshot validation before any DB touch', () => {
  it('refuses a malformed entity assemblyId (not null, not 24-hex)', async () => {
    for (const assemblyId of ['not-an-id', ASSEMBLY_HEX.slice(0, 23), 42, '']) {
      const world = fakeMongo()
      await expect(
        mutate(
          {
            actor: 'system:bootstrap',
            action: 'test.action',
            entity: { collection: 'things', assemblyId: assemblyId as string },
            before: null,
            after: {},
          },
          async () => undefined,
          { client: world.client },
        ),
        `assemblyId ${JSON.stringify(assemblyId)}`,
      ).rejects.toThrowError(AuditError)
      expect(world.events).toEqual([])
    }
  })

  it('refuses a malformed docId and an empty collection', async () => {
    const world = fakeMongo()
    await expect(
      mutate(
        {
          actor: 'system:bootstrap',
          action: 'test.action',
          entity: { collection: 'things', assemblyId: ASSEMBLY_HEX, docId: 'nope' },
          before: null,
          after: {},
        },
        async () => undefined,
        { client: world.client },
      ),
    ).rejects.toThrowError(AuditError)
    await expect(
      mutate(
        {
          actor: 'system:bootstrap',
          action: 'test.action',
          entity: { collection: '  ', assemblyId: null },
          before: null,
          after: {},
        },
        async () => undefined,
        { client: world.client },
      ),
    ).rejects.toThrowError(AuditError)
    expect(world.events).toEqual([])
  })

  it('refuses a blank action', async () => {
    const world = fakeMongo()
    await expect(
      mutate(
        {
          actor: 'system:bootstrap',
          action: '   ',
          entity: { collection: 'things', assemblyId: null },
          before: null,
          after: {},
        },
        async () => undefined,
        { client: world.client },
      ),
    ).rejects.toThrowError(AuditError)
    expect(world.events).toEqual([])
  })

  it('refuses non-object before/after snapshots (arrays included) — null passes', async () => {
    const world = fakeMongo()
    for (const snapshot of ['a string', 42, ['array']]) {
      await expect(
        mutate(
          {
            actor: 'system:bootstrap',
            action: 'test.action',
            entity: { collection: 'things', assemblyId: null },
            before: snapshot as unknown as null,
            after: {},
          },
          async () => undefined,
          { client: world.client },
        ),
        `snapshot ${JSON.stringify(snapshot)}`,
      ).rejects.toThrowError(AuditError)
    }
    expect(world.events).toEqual([])
  })
})

describe('index ensure — lazy, outside the transaction, once per client', () => {
  it('ensures the auditLogs indexes BEFORE the session starts, with exactly AUDIT_INDEXES', async () => {
    const world = fakeMongo()
    await mutate(VALID_PAYLOAD, async () => undefined, { client: world.client })
    // DDL is illegal inside a transaction — the ensure precedes everything.
    expect(world.events[0]).toBe('createIndexes')
    expect(world.events.indexOf('createIndexes')).toBeLessThan(world.events.indexOf('startSession'))
    expect(world.createIndexesSpecs).toEqual([AUDIT_INDEXES])
  })

  it('the second mutate on the same client does not re-ensure (M0 ops budget)', async () => {
    const world = fakeMongo()
    await mutate(VALID_PAYLOAD, async () => undefined, { client: world.client })
    await mutate(VALID_PAYLOAD, async () => undefined, { client: world.client })
    expect(world.events.filter((event) => event === 'createIndexes')).toHaveLength(1)
    expect(world.auditRows).toHaveLength(2)
  })

  it('a failed ensure fails the mutate loudly and is retried on the next call', async () => {
    const world = fakeMongo({ createIndexesError: new Error('index build refused') })
    await expect(
      mutate(VALID_PAYLOAD, async () => undefined, { client: world.client }),
    ).rejects.toThrowError('index build refused')
    // Nothing past the ensure ran — no session, no transaction, no write.
    expect(world.events).toEqual(['createIndexes'])
    // The memo dropped the failure: a fresh client retries (the fake's own
    // error is permanent, so a second mutate on the SAME client fails again
    // — proving the retry path re-issues the DDL rather than caching the
    // rejection).
    await expect(
      mutate(VALID_PAYLOAD, async () => undefined, { client: world.client }),
    ).rejects.toThrowError('index build refused')
    expect(world.events.filter((event) => event === 'createIndexes')).toHaveLength(2)
  })

  it('ensureAuditIndexes issues createIndexes with exactly AUDIT_INDEXES and awaits it', async () => {
    // Same deferred-promise discipline as 1.8's index-anchor test: dropping
    // the await (fire-and-forget) would race client.close(true).
    let resolveCreate: (() => void) | undefined
    const pending = new Promise<void>((resolve) => {
      resolveCreate = resolve
    })
    const issued: unknown[] = []
    const collection = {
      createIndexes: (specs: unknown) => {
        issued.push(specs)
        return pending
      },
    } as unknown as Parameters<typeof ensureAuditIndexes>[0]

    let settled = false
    const running = ensureAuditIndexes(collection).then(() => {
      settled = true
    })
    await Promise.resolve()
    expect(settled, 'resolved before createIndexes settled').toBe(false)
    resolveCreate!()
    await running
    expect(settled).toBe(true)
    expect(issued).toEqual([AUDIT_INDEXES])
  })
})

describe('AD-8 headroom — multi-op transactions commit together', () => {
  it('a counter $inc (bound) and the insert ride one session and one commit', async () => {
    const world = fakeMongo()
    await mutate(
      {
        actor: '507f1f77bcf86cd799439033',
        action: 'contribution.create',
        entity: { collection: 'contributions', assemblyId: ASSEMBLY_HEX },
        before: null,
        after: { receipt: 'R-OSO-000001' },
      },
      async (tx) => {
        // Story 6.1's shape: the counter advance and the insert are two
        // operations on two collections — one transaction, one commit.
        await tx.bound('counters').findOneAndUpdate(
          { assemblyId: ASSEMBLY_HEX, series: 'receipt' },
          { $inc: { value: 1 } },
          { upsert: true },
        )
        await tx.collection.insertOne({ receipt: 'R-OSO-000001' })
      },
      { client: world.client },
    )
    expect(world.domainUpdates).toHaveLength(1)
    expect(world.domainUpdates[0]!.collection).toBe('counters')
    expect(world.domainUpdates[0]!.options).toEqual({ session: world.session, upsert: true })
    expect(world.domainWrites[0]!.options).toEqual({ session: world.session })
    expect(world.events).toEqual([
      'createIndexes',
      'startSession',
      'startTransaction',
      'domainFindAndUpdate:counters',
      'domainInsert:contributions',
      'auditInsert',
      'commitTransaction',
      'endSession',
    ])
  })
})

describe('session hygiene', () => {
  it('endSession runs on both the success and the failure paths', async () => {
    const okWorld = fakeMongo()
    await mutate(VALID_PAYLOAD, async () => undefined, { client: okWorld.client })
    expect(okWorld.events[okWorld.events.length - 1]).toBe('endSession')

    const failWorld = fakeMongo()
    await expect(
      mutate(VALID_PAYLOAD, async () => {
        throw new Error('boom')
      }, { client: failWorld.client }),
    ).rejects.toThrowError('boom')
    expect(failWorld.events[failWorld.events.length - 1]).toBe('endSession')
  })

  it('a failing commit re-throws the commit error and attempts abort best-effort', async () => {
    // The docstring's "any throw (the run's, the audit insert's, the
    // commit's)" — the commit arm, pinned: the original (commit) error
    // re-throws, the abort is attempted (it cannot un-apply an ambiguous
    // commit — the docstring's caveat), and the session still ends.
    const world = fakeMongo()
    const commitError = new Error('commit rejected by the server')
    ;(world.session as unknown as { commitTransaction: () => Promise<void> }).commitTransaction =
      async () => {
        world.events.push('commitTransaction')
        throw commitError
      }
    await expect(
      mutate(
        VALID_PAYLOAD,
        async (tx) => {
          await tx.collection.insertOne({})
        },
        { client: world.client },
      ),
    ).rejects.toBe(commitError)
    expect(world.events).toEqual([
      'createIndexes',
      'startSession',
      'startTransaction',
      'domainInsert:assemblies',
      'auditInsert',
      'commitTransaction',
      'abortTransaction',
      'endSession',
    ])
  })
})
