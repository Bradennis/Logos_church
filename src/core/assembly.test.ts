// Spec 1.8 matrix rows, DB-free per the 1.2/1.3 doctrine (vitest; no
// mongodb-memory-server, no new devDependencies): model/schema pins, the pure
// chain builder (the second-Assembly AC), the insert accessor and the
// resolver through fake-collection seams, plus a child-process probe proving
// that importing core/assembly under a dead MONGODB_URI constructs no client
// (1.1's frozen dead-URI build posture). Codes are unique per scenario: the
// resolver's context cache is module-global and keyed by code.
import { spawnSync } from 'node:child_process'
import { ObjectId, type ClientSession, type Collection, type MongoClient } from 'mongodb'
import { describe, expect, it } from 'vitest'
import {
  ASSEMBLIES_COLLECTION,
  ASSEMBLY_CODE_PATTERN,
  ASSEMBLY_INDEXES,
  ASSEMBLY_LEVELS,
  AssemblyError,
  assemblyDocumentSchema,
  buildAssemblyChain,
  ensureAssemblyIndexes,
  insertAssembly,
  resolveAssemblyContext,
  toAssemblyContext,
  type AssemblyChainEntry,
  type AssemblyDocument,
  type AssemblyLevel,
} from './assembly.ts'

/** Deterministic 24-hex ObjectId for the injectable-id seams. */
function oid(seed: number): ObjectId {
  return ObjectId.createFromHexString(seed.toString(16).padStart(24, '0'))
}

/** Deterministic id factory for buildAssemblyChain. */
function idFactory(start = 1): () => ObjectId {
  let next = start
  return () => oid(next++)
}

/** Fake MongoClient: `db().collection()` records the requested name;
 * findOne serves from `documents` by code (the resolver's only read). */
function fakeClient(documents: readonly AssemblyDocument[]) {
  const findOneCodes: string[] = []
  const requestedCollections: string[] = []
  const collection = {
    findOne: async (filter: { code: string }) => {
      findOneCodes.push(filter.code)
      return documents.find((document) => document.code === filter.code) ?? null
    },
  }
  const client = {
    db: () => ({
      collection: (name: string) => {
        requestedCollections.push(name)
        return collection
      },
    }),
  } as unknown as MongoClient
  return { client, findOneCodes, requestedCollections }
}

/** Fake Collection for insertAssembly: findOne serves `documents`; insertOne
 * records the insert — or throws `insertError` (the E11000 seam). Both arms
 * record the options argument they received, so the Story 1.6 session
 * passthrough (the seed's transaction contract) is pinned: every driver call
 * must carry the caller's `{ session }`, or the seed's write would silently
 * autocommit outside mutate()'s transaction. */
function fakeInsertCollection(options: {
  documents?: AssemblyDocument[]
  insertError?: unknown
} = {}) {
  const documents = options.documents ?? []
  const inserted: AssemblyDocument[] = []
  const findOneCodes: string[] = []
  const findOneOptions: unknown[] = []
  const insertOptions: unknown[] = []
  const collection = {
    findOne: async (filter: { code: string }, findOneOpts?: unknown) => {
      findOneCodes.push(filter.code)
      findOneOptions.push(findOneOpts)
      return documents.find((document) => document.code === filter.code) ?? null
    },
    insertOne: async (document: AssemblyDocument, insertOpts?: unknown) => {
      insertOptions.push(insertOpts)
      if (options.insertError !== undefined) throw options.insertError
      inserted.push(document)
      documents.push(document)
      return { acknowledged: true }
    },
  } as unknown as Collection<AssemblyDocument>
  return { collection, inserted, findOneCodes, findOneOptions, insertOptions }
}

describe('assembly model — level enum and code format (spec 1.8 Boundaries)', () => {
  it('declares exactly the five canonical levels in chain order', () => {
    expect([...ASSEMBLY_LEVELS]).toEqual(['national', 'region', 'district', 'zone', 'assembly'])
  })

  it('accepts 3-20 characters of uppercase letters, digits and hyphens', () => {
    for (const code of ['ABC', 'ACCRA-001', 'GH-GREATER-ACCRA', 'A'.repeat(20), '123']) {
      expect(ASSEMBLY_CODE_PATTERN.test(code), code).toBe(true)
    }
  })

  it('rejects lowercase, too-short, too-long and off-alphabet codes', () => {
    for (const code of ['accra', 'Ab', 'A'.repeat(21), 'ACC RA', 'ACC_RA', 'ACC.RA', '']) {
      expect(ASSEMBLY_CODE_PATTERN.test(code), code).toBe(false)
    }
  })

  it('the document schema pins level to the enum', () => {
    expect(() =>
      assemblyDocumentSchema.parse({
        _id: oid(1),
        code: 'ACCRA-001',
        name: 'Osu',
        level: 'diocese',
        parentId: null,
      }),
    ).toThrow()
  })

  it('the document schema requires parentId to be present — nullable, not optional', () => {
    expect(() =>
      assemblyDocumentSchema.parse({
        _id: oid(1),
        code: 'ACCRA-001',
        name: 'Osu',
        level: 'assembly',
      }),
    ).toThrow()
  })

  it('the document schema accepts a null parent and an ObjectId parent', () => {
    expect(() =>
      assemblyDocumentSchema.parse({
        _id: oid(1),
        code: 'ACCRA-001',
        name: 'Osu',
        level: 'assembly',
        parentId: null,
      }),
    ).not.toThrow()
    expect(() =>
      assemblyDocumentSchema.parse({
        _id: oid(1),
        code: 'ACCRA-001',
        name: 'Osu',
        level: 'zone',
        parentId: oid(2),
      }),
    ).not.toThrow()
  })

  it('the document schema rejects a malformed code', () => {
    expect(() =>
      assemblyDocumentSchema.parse({
        _id: oid(1),
        code: 'accra',
        name: 'Osu',
        level: 'assembly',
        parentId: null,
      }),
    ).toThrow()
  })

  it('toAssemblyContext stringifies the id — the AD-13 boundary shape', () => {
    const document: AssemblyDocument = {
      _id: oid(0xd1),
      code: 'BOUND-01',
      name: 'Boundary',
      level: 'zone',
      parentId: null,
    }
    expect(toAssemblyContext(document)).toEqual({
      assemblyId: oid(0xd1).toHexString(),
      code: 'BOUND-01',
      name: 'Boundary',
      level: 'zone',
    })
  })
})

describe('index anchor — AD-7 idempotency (spec 1.8 Code Map)', () => {
  it('declares exactly one unique index on code', () => {
    expect(ASSEMBLY_INDEXES).toEqual([{ key: { code: 1 }, unique: true, name: 'code_unique' }])
  })
})

const FULL_CHAIN: AssemblyChainEntry[] = [
  { level: 'national', code: 'GH-NATIONAL', name: 'Logos National' },
  { level: 'region', code: 'GH-REGION-GA', name: 'Greater Accra Region' },
  { level: 'district', code: 'GH-DISTRICT-ACCRA', name: 'Accra Metro District' },
  { level: 'zone', code: 'GH-ZONE-EAST', name: 'East Zone' },
  { level: 'assembly', code: 'GH-ASSEMBLY-OSO', name: 'Osu Assembly' },
]

describe('chain builder — a second Assembly with a full chain validates with zero schema change (AC 2, DB-free)', () => {
  it('builds a five-level chain: root null parent, each child wired to its predecessor', () => {
    const documents = buildAssemblyChain(FULL_CHAIN, idFactory())
    expect(documents).toHaveLength(5)
    expect(documents.map((document) => document.level)).toEqual([...ASSEMBLY_LEVELS])
    expect(documents[0]!.parentId).toBeNull()
    for (let index = 1; index < documents.length; index++) {
      expect(documents[index]!.parentId?.equals(documents[index - 1]!._id), `entry ${index + 1}`).toBe(
        true,
      )
    }
  })

  it('every built document validates through the same schema — zero schema change', () => {
    const documents = buildAssemblyChain(FULL_CHAIN, idFactory())
    for (const document of documents) {
      expect(() => assemblyDocumentSchema.parse(document)).not.toThrow()
    }
  })

  it('a second, independent full chain validates through the same schema — the AC pin', () => {
    const first = buildAssemblyChain(FULL_CHAIN, idFactory())
    const second = buildAssemblyChain(
      [
        { level: 'national', code: 'GH-NATIONAL-2', name: 'Second National' },
        { level: 'region', code: 'GH-REGION-AH', name: 'Ashanti Region' },
        { level: 'district', code: 'GH-DISTRICT-KMA', name: 'Kumasi Metro District' },
        { level: 'zone', code: 'GH-ZONE-CENTRAL', name: 'Central Zone' },
        { level: 'assembly', code: 'GH-ASSEMBLY-KMA', name: 'Kumasi Assembly' },
      ],
      idFactory(100),
    )
    for (const document of [...first, ...second]) {
      expect(() => assemblyDocumentSchema.parse(document)).not.toThrow()
    }
    // The two chains are disjoint — no shared codes.
    const firstCodes = new Set(first.map((document) => document.code))
    expect(second.every((document) => !firstCodes.has(document.code))).toBe(true)
  })

  it('the chain is traversable: walking parentId from the assembly reaches national', () => {
    const documents = buildAssemblyChain(FULL_CHAIN, idFactory())
    const byId = new Map(documents.map((document) => [document._id.toHexString(), document]))
    const walked: AssemblyLevel[] = []
    let current: AssemblyDocument | undefined = documents[documents.length - 1]
    while (current !== undefined) {
      walked.push(current.level)
      current = current.parentId === null ? undefined : byId.get(current.parentId.toHexString())
    }
    expect(walked).toEqual(['assembly', 'zone', 'district', 'region', 'national'])
  })

  it('uses the injectable id factory for every _id — deterministic documents', () => {
    const documents = buildAssemblyChain(FULL_CHAIN, idFactory(7))
    expect(documents.map((document) => document._id.toHexString())).toEqual(
      [7, 8, 9, 10, 11].map((seed) => oid(seed).toHexString()),
    )
  })

  it('a partial chain starting at a non-national root builds (contiguous ascent)', () => {
    const documents = buildAssemblyChain(
      [
        { level: 'zone', code: 'GH-ZONE-EAST', name: 'East Zone' },
        { level: 'assembly', code: 'GH-ASSEMBLY-OSO', name: 'Osu Assembly' },
      ],
      idFactory(),
    )
    expect(documents).toHaveLength(2)
    expect(documents[0]!.parentId).toBeNull()
    expect(documents[1]!.parentId?.equals(documents[0]!._id)).toBe(true)
  })
})

describe('chain builder — named errors on invalid input', () => {
  it('refuses an empty chain', () => {
    expect(() => buildAssemblyChain([])).toThrowError(AssemblyError)
    expect(() => buildAssemblyChain([])).toThrowError(/at least one chain entry/)
  })

  it('refuses a skipped level', () => {
    expect(() =>
      buildAssemblyChain([
        { level: 'national', code: 'GH-NATIONAL', name: 'National' },
        { level: 'assembly', code: 'GH-ASSEMBLY-OSO', name: 'Osu' },
      ]),
    ).toThrowError(/entry 2 must continue the canonical levels/)
  })

  it('refuses a repeated level', () => {
    expect(() =>
      buildAssemblyChain([
        { level: 'national', code: 'GH-NATIONAL', name: 'National' },
        { level: 'national', code: 'GH-NATIONAL-2', name: 'Second' },
      ]),
    ).toThrowError(/entry 2 must continue the canonical levels/)
  })

  it('refuses a level past the leaf', () => {
    expect(() =>
      buildAssemblyChain([
        ...FULL_CHAIN.slice(0, 4),
        { level: 'assembly', code: 'GH-ASSEMBLY-OSO', name: 'Osu' },
        { level: 'national', code: 'GH-NATIONAL-2', name: 'Loop' },
      ]),
    ).toThrowError(/entry 6 must continue the canonical levels/)
  })

  it('refuses a lowercase code, naming it', () => {
    expect(() =>
      buildAssemblyChain([{ level: 'assembly', code: 'accra', name: 'Osu' }]),
    ).toThrowError(/assembly code "accra" \(entry 1\) does not match/)
  })

  it('refuses a >20-char code', () => {
    expect(() =>
      buildAssemblyChain([{ level: 'assembly', code: 'A'.repeat(21), name: 'Osu' }]),
    ).toThrowError(/does not match/)
  })

  it('refuses duplicate codes within the chain', () => {
    expect(() =>
      buildAssemblyChain([
        { level: 'national', code: 'GH-SAME', name: 'One' },
        { level: 'region', code: 'GH-SAME', name: 'Two' },
      ]),
    ).toThrowError(/duplicate assembly code "GH-SAME" \(entries 1 and 2\)/)
  })

  it('refuses an empty name', () => {
    expect(() =>
      buildAssemblyChain([{ level: 'assembly', code: 'GH-OSO', name: '   ' }]),
    ).toThrowError(/name \(entry 1\) must not be empty/)
  })
})

describe('resolver — matrix row "Resolve context" (DB-free, injectable client/id)', () => {
  it('resolves a seeded code into the stringified AssemblyContext', async () => {
    const document: AssemblyDocument = {
      _id: oid(0xa11),
      code: 'RESOLVE-001',
      name: 'Osu Assembly',
      level: 'assembly',
      parentId: null,
    }
    const { client, requestedCollections } = fakeClient([document])
    const context = await resolveAssemblyContext({ assemblyId: 'RESOLVE-001', client })
    expect(context).toEqual({
      assemblyId: oid(0xa11).toHexString(),
      code: 'RESOLVE-001',
      name: 'Osu Assembly',
      level: 'assembly',
    })
    expect(typeof context.assemblyId).toBe('string')
    // Exactly the four boundary keys — no ObjectId crosses the boundary.
    expect(Object.keys(context).sort()).toEqual(['assemblyId', 'code', 'level', 'name'])
    expect(requestedCollections).toEqual([ASSEMBLIES_COLLECTION])
  })

  it('unknown id → loud named error on first use, naming ASSEMBLY_ID and the code', async () => {
    const { client, findOneCodes } = fakeClient([])
    await expect(
      resolveAssemblyContext({ assemblyId: 'NOPE-404', client }),
    ).rejects.toThrowError(AssemblyError)
    await expect(
      resolveAssemblyContext({ assemblyId: 'NOPE-404', client }),
    ).rejects.toThrowError(/ASSEMBLY_ID "NOPE-404" does not match any assembly/)
    // The suggested seed command stays executable for a MALFORMED id too: a
    // <CODE> placeholder plus the format mention, never the raw id (the CLI's
    // own arg gate would refuse the raw malformed id).
    await expect(
      resolveAssemblyContext({ assemblyId: 'nope-404', client }),
    ).rejects.toThrowError(/--code <CODE>/)
    // Failures are never cached — every call queries again.
    expect(findOneCodes).toEqual(['NOPE-404', 'NOPE-404', 'nope-404'])
  })

  it('caches after the first resolve — the second call queries nothing', async () => {
    const document: AssemblyDocument = {
      _id: oid(2),
      code: 'CACHE-001',
      name: 'Cache Assembly',
      level: 'assembly',
      parentId: null,
    }
    const { client, findOneCodes } = fakeClient([document])
    const first = await resolveAssemblyContext({ assemblyId: 'CACHE-001', client })
    const second = await resolveAssemblyContext({ assemblyId: 'CACHE-001', client })
    expect(first).toEqual(second)
    // The cached context is served by reference — and frozen, so one consumer
    // writing name/level can never poison a later resolve.
    expect(second).toBe(first)
    expect(Object.isFrozen(first)).toBe(true)
    expect(findOneCodes).toEqual(['CACHE-001'])
  })

  it('distinct codes do not share the cache entry', async () => {
    const documents: AssemblyDocument[] = [
      { _id: oid(3), code: 'CODE-A-001', name: 'A', level: 'assembly', parentId: null },
      { _id: oid(4), code: 'CODE-B-002', name: 'B', level: 'assembly', parentId: null },
    ]
    const { client, findOneCodes } = fakeClient(documents)
    await resolveAssemblyContext({ assemblyId: 'CODE-A-001', client })
    await resolveAssemblyContext({ assemblyId: 'CODE-B-002', client })
    expect(findOneCodes).toEqual(['CODE-A-001', 'CODE-B-002'])
  })

  it('defaults to env.ASSEMBLY_ID when no id is injected', async () => {
    // vitest.setup.ts pins ASSEMBLY_ID='ASSEMBLY-TEST' (a valid code slug)
    // for the process env.
    const document: AssemblyDocument = {
      _id: oid(5),
      code: 'ASSEMBLY-TEST',
      name: 'Env Assembly',
      level: 'assembly',
      parentId: null,
    }
    const { client } = fakeClient([document])
    const context = await resolveAssemblyContext({ client })
    expect(context.code).toBe('ASSEMBLY-TEST')
  })

  it('an out-of-band malformed document fails with a named AssemblyError, never cached', async () => {
    // Hand-edited / out-of-band doc (string _id, bad level): the schema
    // failure must surface as the module's named AssemblyError — not a raw
    // ZodError/TypeError — and must never be cached process-wide.
    const malformed = {
      _id: 'not-an-object-id',
      code: 'MALFORMED-01',
      name: 'Malformed',
      level: 'diocese',
      parentId: null,
    } as unknown as AssemblyDocument
    const { client, findOneCodes } = fakeClient([malformed])
    await expect(
      resolveAssemblyContext({ assemblyId: 'MALFORMED-01', client }),
    ).rejects.toThrowError(AssemblyError)
    await expect(
      resolveAssemblyContext({ assemblyId: 'MALFORMED-01', client }),
    ).rejects.toThrowError(/failed schema validation/)
    expect(findOneCodes).toEqual(['MALFORMED-01', 'MALFORMED-01'])
  })
})

describe('insertAssembly — the seed write surface (DB-free, fake collection)', () => {
  it('seeds a root Assembly: level assembly, parentId null, code as given (matrix row 1)', async () => {
    const { collection, inserted } = fakeInsertCollection()
    const result = await insertAssembly(collection, {
      code: 'ROOT-001',
      name: 'Osu Assembly',
      level: 'assembly',
    })
    expect(result.status).toBe('created')
    expect(inserted).toHaveLength(1)
    expect(inserted[0]!.parentId).toBeNull()
    expect(inserted[0]!.level).toBe('assembly')
    expect(result.assembly).toEqual({
      assemblyId: inserted[0]!._id.toHexString(),
      code: 'ROOT-001',
      name: 'Osu Assembly',
      level: 'assembly',
    })
  })

  it('links a parent: parentId → the parent _id (matrix row 3)', async () => {
    const parent: AssemblyDocument = {
      _id: oid(0xb0),
      code: 'PARENT-01',
      name: 'Parent Assembly',
      level: 'assembly',
      parentId: null,
    }
    const { collection, inserted } = fakeInsertCollection({ documents: [parent] })
    const result = await insertAssembly(collection, {
      code: 'CHILD-001',
      name: 'Child Assembly',
      level: 'assembly',
      parentCode: 'PARENT-01',
    })
    expect(result.status).toBe('created')
    expect(inserted[0]!.parentId?.equals(parent._id)).toBe(true)
  })

  it('missing parent → loud named error, nothing created (matrix row 3, error column)', async () => {
    const { collection, inserted } = fakeInsertCollection()
    await expect(
      insertAssembly(collection, {
        code: 'CHILD-001',
        name: 'Child Assembly',
        level: 'assembly',
        parentCode: 'GHOST-01',
      }),
    ).rejects.toThrowError(/parent assembly with code "GHOST-01" not found/)
    expect(inserted).toHaveLength(0)
  })

  it('re-run with the same code → E11000 caught, existing reported, no duplicate (matrix row 2)', async () => {
    const existing: AssemblyDocument = {
      _id: oid(0xc0),
      code: 'DUPE-001',
      name: 'Existing Assembly',
      level: 'assembly',
      parentId: null,
    }
    const { collection, inserted } = fakeInsertCollection({
      documents: [existing],
      // The driver's duplicate-key error shape (code 11000 on E11000).
      insertError: { code: 11000, errmsg: 'E11000 duplicate key error' },
    })
    const result = await insertAssembly(collection, {
      code: 'DUPE-001',
      name: 'New Name',
      level: 'assembly',
    })
    expect(result.status).toBe('already-seeded')
    expect(result.assembly.code).toBe('DUPE-001')
    // The EXISTING document is reported, never the refused insert.
    expect(result.assembly.name).toBe('Existing Assembly')
    expect(inserted).toHaveLength(0)
  })

  it('non-duplicate insert errors propagate — not swallowed as already-seeded', async () => {
    const { collection } = fakeInsertCollection({ insertError: new Error('write concern failure') })
    await expect(
      insertAssembly(collection, { code: 'BOOM-001', name: 'Boom', level: 'assembly' }),
    ).rejects.toThrowError('write concern failure')
  })

  it('a passed session rides EVERY driver call — parent lookup, insert, E11000 re-read', async () => {
    // The seed's transaction contract (Story 1.6): insertAssembly's reads and
    // write all carry the caller's session, so the domain insert and its
    // audit row commit together inside mutate(). Dropping { session } from
    // any call would silently autocommit outside the transaction — this pin
    // fails (reviewer-verified mutation). Same fake-session seam pattern
    // audit.test.ts uses for its session-equality pin.
    const session = { startTransaction: () => undefined } as unknown as ClientSession
    const parent: AssemblyDocument = {
      _id: oid(0xd0),
      code: 'PARENT-SESSION',
      name: 'Parent',
      level: 'assembly',
      parentId: null,
    }
    const world = fakeInsertCollection({ documents: [parent] })
    const result = await insertAssembly(
      world.collection,
      { code: 'CHILD-SESSION', name: 'Child', level: 'assembly', parentCode: 'PARENT-SESSION' },
      { session },
    )
    expect(result.status).toBe('created')
    // The parent-lookup findOne and the insertOne both carried the session —
    // shape AND identity (the same session object mutate() handed the CLI).
    expect(world.findOneOptions).toEqual([{ session }])
    expect((world.findOneOptions[0] as { session: ClientSession }).session).toBe(session)
    expect(world.insertOptions).toEqual([{ session }])
    expect((world.insertOptions[0] as { session: ClientSession }).session).toBe(session)

    // …and so does the E11000 re-read findOne (the already-seeded arm): the
    // duplicate insert throws, the re-read runs ON THE SESSION, and the
    // existing document is reported.
    const existing: AssemblyDocument = {
      _id: oid(0xd1),
      code: 'DUPE-SESSION',
      name: 'Existing',
      level: 'assembly',
      parentId: null,
    }
    const dupeWorld = fakeInsertCollection({
      documents: [existing],
      insertError: { code: 11000, errmsg: 'E11000 duplicate key error' },
    })
    const dupeResult = await insertAssembly(
      dupeWorld.collection,
      { code: 'DUPE-SESSION', name: 'Dup', level: 'assembly' },
      { session },
    )
    expect(dupeResult.status).toBe('already-seeded')
    expect(dupeResult.assembly.name).toBe('Existing')
    // One findOne (no parentCode): the E11000 re-read, on the session.
    expect(dupeWorld.findOneOptions).toEqual([{ session }])
    expect((dupeWorld.findOneOptions[0] as { session: ClientSession }).session).toBe(session)
    expect(dupeWorld.insertOptions).toEqual([{ session }])
    expect((dupeWorld.insertOptions[0] as { session: ClientSession }).session).toBe(session)
  })

  it('refuses a malformed code before touching the collection', async () => {
    const { collection, findOneCodes } = fakeInsertCollection()
    await expect(
      insertAssembly(collection, { code: 'accra', name: 'Osu', level: 'assembly' }),
    ).rejects.toThrowError(/assembly code "accra" does not match/)
    expect(findOneCodes).toHaveLength(0)
  })

  it('ensureAssemblyIndexes issues createIndexes with exactly ASSEMBLY_INDEXES and awaits it', async () => {
    // Deferred-promise seam: the helper must resolve only AFTER the driver's
    // createIndexes settles — dropping the await (fire-and-forget) would race
    // the seed CLI's client.close(true) and could ship a fresh DB without the
    // code_unique anchor the already-seeded contract rests on.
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
    } as unknown as Collection<AssemblyDocument>

    let settled = false
    const running = ensureAssemblyIndexes(collection).then(() => {
      settled = true
    })
    await Promise.resolve()
    expect(settled, 'resolved before createIndexes settled').toBe(false)
    resolveCreate!()
    await running
    expect(settled).toBe(true)
    expect(issued).toEqual([ASSEMBLY_INDEXES])
  })
})

describe('import safety — dead URI never connects (AC 1; 1.1 frozen gate)', () => {
  it('importing core/assembly under a dead MONGODB_URI constructs no client and exits 0', () => {
    // Same entry style as the seed CLI: plain Node + type-stripping. The
    // probe imports the module and checks db.ts's client slot — a module-scope
    // getDb()/getMongoClient() (or any eager connection) would set it or hang.
    const assemblyUrl = new URL('./assembly.ts', import.meta.url).href
    const script = [
      'const mod = await import(' + JSON.stringify(assemblyUrl) + ');',
      'const built = globalThis.__logosChmMongoClient !== undefined;',
      'console.log(built ? "CLIENT_BUILT" : typeof mod.resolveAssemblyContext === "function" ? "IMPORT_OK_NO_CLIENT" : "MISSING_EXPORTS");',
    ].join('\n')
    const nodeMajor = Number(process.versions.node.split('.')[0])
    // Scrubbed app env + a dead-but-parseable MONGODB_URI (port 1 can never
    // listen) — the exact posture `next build` runs under with no DB.
    const appKeys = ['ASSEMBLY_ID', 'MONGODB_URI', 'BETTER_AUTH_SECRET', 'AUTH_URL']
    const env: Record<string, string> = {}
    for (const [key, value] of Object.entries(process.env)) {
      if (value !== undefined && !appKeys.includes(key)) env[key] = value
    }
    env.ASSEMBLY_ID = 'PROBE-001'
    env.MONGODB_URI = 'mongodb://127.0.0.1:1/logos-chm-assembly-probe'
    env.BETTER_AUTH_SECRET = 'test-secret-value-not-a-real-one-32+'
    env.AUTH_URL = 'http://localhost:3000'
    const result = spawnSync(
      process.execPath,
      [
        '--input-type=module',
        ...(nodeMajor < 23 ? ['--experimental-strip-types'] : []),
        '--eval',
        script,
      ],
      // Cast: same ProcessEnv NODE_ENV quirk as src/core/boot-env.test.ts.
      { cwd: process.cwd(), env: env as NodeJS.ProcessEnv, encoding: 'utf8', timeout: 30_000 },
    )
    const output = `${result.stdout ?? ''}${result.stderr ?? ''}`
    expect(result.status, output).toBe(0)
    expect(output).toContain('IMPORT_OK_NO_CLIENT')
  })
})
