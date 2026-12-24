// Story 2.1 matrix rows against the REAL addPersonAction, DB-free per the
// owner's standing decision: the session, the headers, revalidatePath and the
// Assembly resolver are stub-injected (vi.mock — the features/auth precedent),
// and the DB is a fake client (the repositories.test.ts fakeWorld shape: the
// people store + the auditLogs capture + the transaction session), so the
// commit/audit/force-injection guarantees are read off one world. The live
// Atlas transaction path is the spec's operator check.
import { ObjectId } from 'mongodb'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AssemblyContext } from '@/core/assembly'
import { AssemblyError } from '@/core/assembly'
import { HOUSEHOLDS_INDEXES, NOTES_INDEXES, PEOPLE_INDEXES } from './repository'

const ASSEMBLY_HEX = '507f1f77bcf86cd799439011'
const STAFF_ID = '507f1f77bcf86cd799439033'

const CTX: AssemblyContext = {
  assemblyId: ASSEMBLY_HEX,
  code: 'ACTIONS-A',
  name: 'Assembly A',
  level: 'assembly',
}

interface StoredPerson {
  _id: ObjectId
  assemblyId: ObjectId
  firstName: string
  lastName: string
  email?: string
  phone?: string
  status: string
  joinedAt: string
  householdId?: ObjectId
  /** Story 2.3: the chips' resolved tag ids (absent when no chips toggled). */
  tagIds?: ObjectId[]
}

interface SeedHousehold {
  name: string
  nameKey: string
  /** Fixed hex id (defaults to a fresh ObjectId). */
  id?: string
}

interface StoredHousehold {
  _id: ObjectId
  assemblyId: ObjectId
  name: string
  nameKey: string
}

/** Story 2.6: a stored note (the notes collection's rows). */
interface StoredNote {
  _id: ObjectId
  assemblyId: ObjectId
  personId: ObjectId
  body: string
  authorKind: 'staff' | 'system'
  authorName: string
  authorId?: string
  createdAt: string
}

interface FakeWorld {
  client: import('mongodb').MongoClient
  people: StoredPerson[]
  households: StoredHousehold[]
  /** Story 2.6: the notes store (the timeline's rows). */
  notes: StoredNote[]
  auditRows: Array<Record<string, unknown>>
  indexSpecs: Array<{ collection: string; specs: unknown }>
  writeSessions: unknown[]
}

const holder = vi.hoisted(() => ({
  world: undefined as FakeWorld | undefined,
  getSession: vi.fn(),
  headers: vi.fn(),
  revalidatePath: vi.fn(),
  resolveAssemblyContext: vi.fn(),
}))

vi.mock('@/core/db', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/core/db')>()
  return {
    ...actual,
    getMongoClient: () => {
      if (holder.world === undefined) throw new Error('no fake world installed')
      return holder.world.client
    },
    getDb: () => {
      if (holder.world === undefined) throw new Error('no fake world installed')
      return holder.world.client.db()
    },
  }
})

vi.mock('@/core/auth', () => ({
  auth: { api: { getSession: holder.getSession } },
  handler: vi.fn(),
}))

vi.mock('@/core/assembly', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/core/assembly')>()
  return { ...actual, resolveAssemblyContext: holder.resolveAssemblyContext }
})

vi.mock('next/headers', () => ({ headers: holder.headers }))
vi.mock('next/cache', () => ({ revalidatePath: holder.revalidatePath }))

const {
  addNoteAction,
  addPersonAction,
  assignHouseholdAction,
  assignPersonTagsAction,
} = await import('./actions')
const {
  ADD_NOTE_SESSION_REFUSAL,
  ADD_PERSON_SESSION_REFUSAL,
  ASSIGN_HOUSEHOLD_SESSION_REFUSAL,
  ASSIGN_PERSON_TAGS_SESSION_REFUSAL,
  PERSON_NOT_FOUND_REFUSAL,
} = await import('./schemas')

function fakeWorld(
  seeds: StoredPerson[] = [],
  knobs: {
    createIndexesError?: Error
    households?: SeedHousehold[]
    householdsFindError?: Error
    householdsInsertError?: Error
    /** The nameKey the households findOne misses ONCE (the race's snapshot lag). */
    hiddenHouseholdFirstFind?: string
  } = {},
): FakeWorld {
  const people: StoredPerson[] = seeds.map((seed) => ({
    _id: seed._id ?? new ObjectId(),
    assemblyId: new ObjectId(ASSEMBLY_HEX),
    firstName: seed.firstName,
    lastName: seed.lastName,
    email: seed.email,
    phone: seed.phone,
    status: seed.status,
    joinedAt: seed.joinedAt,
    householdId: seed.householdId,
    // Story 2.5: the seed's tag set must survive into the stored doc — the
    // profile write's before-snapshot reads it from here (the mapping is the
    // fake's field whitelist; a dropped field is a silently empty snapshot).
    tagIds: seed.tagIds,
  }))
  const households: StoredHousehold[] = (knobs.households ?? []).map((seed) => ({
    _id: seed.id === undefined ? new ObjectId() : new ObjectId(seed.id),
    assemblyId: new ObjectId(ASSEMBLY_HEX),
    name: seed.name,
    nameKey: seed.nameKey,
  }))
  // Story 2.6: the notes store on the SAME client — the explicit `notes`
  // branch below routes it; WITHOUT the branch the default fall-through would
  // silently push notes into the people fake (the spec's house rule).
  const notes: StoredNote[] = []
  const auditRows: Array<Record<string, unknown>> = []
  const indexSpecs: Array<{ collection: string; specs: unknown }> = []
  const writeSessions: unknown[] = []
  let hiddenHouseholdFindUsed = false

  const client = {
    // A fresh session per mutate() call (the driver's shape): the domain
    // write + its audit row share ONE session; two sequential mutates are two
    // sessions — the pairing the tests pin.
    startSession: () => ({
      startTransaction: () => undefined,
      commitTransaction: async () => undefined,
      abortTransaction: async () => undefined,
      endSession: async () => undefined,
    }),
    db: () => ({
      collection: (name: string) => {
        if (name === 'auditLogs') {
          return {
            createIndexes: async (specs: unknown) => {
              indexSpecs.push({ collection: name, specs })
            },
            insertOne: async (row: Record<string, unknown>, options: { session?: unknown }) => {
              writeSessions.push(options.session)
              auditRows.push(row)
              return { acknowledged: true }
            },
          }
        }
        if (name === 'households') {
          return {
            createIndexes: async (specs: unknown) => {
              indexSpecs.push({ collection: name, specs })
              // The ensure-failure knob (the audit.test.ts fakeMongo precedent):
              // the attempt is recorded, then the DDL refuses.
              if (knobs.createIndexesError !== undefined) {
                throw knobs.createIndexesError
              }
            },
            findOne: async (filter: { assemblyId?: ObjectId; nameKey?: string }) => {
              if (knobs.householdsFindError !== undefined) {
                throw knobs.householdsFindError
              }
              const match =
                households.find(
                  (doc) =>
                    doc.assemblyId.equals(filter.assemblyId ?? new ObjectId(ASSEMBLY_HEX)) &&
                    doc.nameKey === filter.nameKey,
                ) ?? null
              // The race knob: the loser's first read misses the winner's row
              // (the concurrent create committed after the snapshot); the
              // re-resolve after the unique-index refusal sees it.
              if (
                knobs.hiddenHouseholdFirstFind === filter.nameKey &&
                !hiddenHouseholdFindUsed
              ) {
                hiddenHouseholdFindUsed = true
                return null
              }
              return match
            },
            insertOne: async (doc: StoredHousehold, options: { session?: unknown }) => {
              if (knobs.householdsInsertError !== undefined) {
                throw knobs.householdsInsertError
              }
              // The unique {assemblyId, nameKey} index's refusal, shaped like
              // the driver's E11000 MongoServerError (numeric code field).
              if (
                households.some(
                  (existing) =>
                    existing.assemblyId.equals(doc.assemblyId) &&
                    existing.nameKey === doc.nameKey,
                )
              ) {
                const error = new Error('E11000 duplicate key error') as Error & {
                  code?: unknown
                }
                error.code = 11000
                throw error
              }
              writeSessions.push(options.session)
              households.push(doc)
              return { acknowledged: true }
            },
          }
        }
        if (name === 'notes') {
          return {
            createIndexes: async (specs: unknown) => {
              indexSpecs.push({ collection: name, specs })
              // The ensure-failure knob (the audit.test.ts fakeMongo
              // precedent): the attempt is recorded, then the DDL refuses.
              if (knobs.createIndexesError !== undefined) {
                throw knobs.createIndexesError
              }
            },
            insertOne: async (doc: StoredNote, options: { session?: unknown }) => {
              writeSessions.push(options.session)
              notes.push(doc)
              return { acknowledged: true }
            },
            // The append-only surface's findById shape (the factory's frozen
            // ScopedRepository): exact {_id, assemblyId}, with the
            // honest-throw discipline — an unhandled filter key refuses
            // loudly instead of matching everything here.
            findOne: async (filter: { _id?: ObjectId; assemblyId?: ObjectId }) => {
              for (const key of Object.keys(filter)) {
                if (key !== '_id' && key !== 'assemblyId') {
                  throw new Error(
                    `fakeWorld notes findOne received an unhandled filter key "${key}" — teach the fake.`,
                  )
                }
              }
              return (
                notes.find(
                  (doc) =>
                    (filter._id === undefined || doc._id.equals(filter._id)) &&
                    (filter.assemblyId === undefined ||
                      doc.assemblyId.equals(filter.assemblyId)),
                ) ?? null
              )
            },
          }
        }
        return {
          createIndexes: async (specs: unknown) => {
            indexSpecs.push({ collection: name, specs })
            // The ensure-failure knob (the audit.test.ts fakeMongo precedent):
            // the attempt is recorded, then the DDL refuses.
            if (knobs.createIndexesError !== undefined) {
              throw knobs.createIndexesError
            }
          },
          insertOne: async (doc: StoredPerson, options: { session?: unknown }) => {
            writeSessions.push(options.session)
            people.push(doc)
            return { acknowledged: true }
          },
          // The updateById pre-read (the move surface): exact {_id, assemblyId}.
          findOne: async (filter: { _id?: ObjectId; assemblyId?: ObjectId }) =>
            people.find(
              (doc) =>
                doc._id.equals(filter._id ?? doc._id) &&
                doc.assemblyId.equals(filter.assemblyId ?? doc.assemblyId),
            ) ?? null,
          updateOne: async (
            filter: { _id?: ObjectId; assemblyId?: ObjectId },
            update: { $set?: Record<string, unknown> },
          ) => {
            const doc = people.find(
              (person) =>
                person._id.equals(filter._id ?? person._id) &&
                person.assemblyId.equals(filter.assemblyId ?? person.assemblyId),
            )
            if (doc === undefined || update.$set === undefined) {
              return { acknowledged: true, matchedCount: 0, modifiedCount: 0 }
            }
            Object.assign(doc, update.$set)
            return { acknowledged: true, matchedCount: 1, modifiedCount: 1 }
          },
          findOneAndUpdate: async () => null,
          // The duplicate lookup's cursor: exact-equality matches on the
          // assembly scope + the canonical contact fields (queries.ts).
          find: (filter: { assemblyId?: ObjectId; email?: string; phone?: string }) => ({
            toArray: async () =>
              people.filter((doc) => {
                if (
                  filter.assemblyId !== undefined &&
                  !doc.assemblyId.equals(filter.assemblyId)
                ) {
                  return false
                }
                if (filter.email !== undefined && doc.email !== filter.email) return false
                if (filter.phone !== undefined && doc.phone !== filter.phone) return false
                return true
              }),
          }),
        }
      },
    }),
  } as unknown as import('mongodb').MongoClient

  return { client, people, households, notes, auditRows, indexSpecs, writeSessions }
}

function formWith(fields: Record<string, string>): FormData {
  const formData = new FormData()
  for (const [key, value] of Object.entries(fields)) formData.append(key, value)
  return formData
}

const VALID = { firstName: 'Akosua', lastName: 'Mensah' }

function seedPerson(overrides: Partial<StoredPerson> = {}): StoredPerson {
  return {
    _id: new ObjectId(),
    assemblyId: new ObjectId(ASSEMBLY_HEX),
    firstName: 'Ama',
    lastName: 'Mensah',
    email: 'ama@x.com',
    phone: '233240001122',
    status: 'member',
    joinedAt: '2026-01-10T00:00:00.000Z',
    ...overrides,
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  holder.world = fakeWorld()
  holder.getSession.mockResolvedValue({ user: { id: STAFF_ID, role: 'staff' } })
  holder.headers.mockResolvedValue(new Headers())
  holder.resolveAssemblyContext.mockResolvedValue(CTX)
  holder.revalidatePath.mockImplementation(() => undefined)
})

describe('matrix row "No session" — fail-closed, named refusal, no write', () => {
  it('a missing session refuses with the named message and writes nothing', async () => {
    holder.getSession.mockResolvedValue(null)
    const result = await addPersonAction(null, formWith(VALID))
    expect(result).toEqual({ ok: false, error: { session: ADD_PERSON_SESSION_REFUSAL } })
    expect(holder.world!.people).toHaveLength(0)
    expect(holder.world!.auditRows).toHaveLength(0)
    expect(holder.revalidatePath).not.toHaveBeenCalled()
  })

  it('a throwing session validation fails closed the same way', async () => {
    holder.getSession.mockRejectedValue(new Error('db unreachable mid-session'))
    const result = await addPersonAction(null, formWith(VALID))
    expect(result).toEqual({ ok: false, error: { session: ADD_PERSON_SESSION_REFUSAL } })
    expect(holder.world!.people).toHaveLength(0)
  })

  it('headerless traffic refuses before the auth call', async () => {
    holder.headers.mockRejectedValue(new Error('no request headers'))
    const result = await addPersonAction(null, formWith(VALID))
    expect(result).toEqual({ ok: false, error: { session: ADD_PERSON_SESSION_REFUSAL } })
    expect(holder.getSession).not.toHaveBeenCalled()
    expect(holder.world!.people).toHaveLength(0)
  })
})

describe('matrix row "Invalid input" — per-field FieldErrors, nothing persists', () => {
  it('a missing name refuses per-field and opens no transaction', async () => {
    const result = await addPersonAction(null, formWith({ lastName: 'Mensah' }))
    expect(result).toEqual({
      ok: false,
      error: { firstName: 'First name is required.' },
    })
    expect(holder.world!.people).toHaveLength(0)
    expect(holder.world!.auditRows).toHaveLength(0)
    expect(holder.revalidatePath).not.toHaveBeenCalled()
  })

  it('a malformed email refuses with its own field error', async () => {
    const result = await addPersonAction(
      null,
      formWith({ ...VALID, email: 'not-an-email' }),
    )
    expect(result).toEqual({
      ok: false,
      error: { email: 'Enter a valid email address.' },
    })
    expect(holder.world!.people).toHaveLength(0)
  })

  it('a malformed phone refuses with its own field error', async () => {
    const result = await addPersonAction(null, formWith({ ...VALID, phone: 'nope' }))
    expect(result).toEqual({ ok: false, error: { phone: 'Enter a valid phone number.' } })
    expect(holder.world!.people).toHaveLength(0)
  })
})

describe('matrix row "Happy save" — persists through mutate(), audited, revalidated', () => {
  it('stores the person (status visitor, joinedAt now, canonical contacts) + one person.create row', async () => {
    const result = await addPersonAction(
      null,
      formWith({
        ...VALID,
        email: '  Akosua.M@Example.COM ',
        phone: '+233 24 000 1122',
      }),
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.data.id).toMatch(/^[0-9a-f]{24}$/)

    // The domain write: canonical contacts, status defaulted to visitor,
    // joinedAt a UTC ISO instant.
    expect(holder.world!.people).toHaveLength(1)
    const stored = holder.world!.people[0]!
    expect(stored.firstName).toBe('Akosua')
    expect(stored.lastName).toBe('Mensah')
    expect(stored.email).toBe('akosua.m@example.com')
    expect(stored.phone).toBe('233240001122')
    expect(stored.status).toBe('visitor')
    expect(stored.joinedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)

    // The audit row: same transaction, actor = the Staff User id, entity
    // scoped, before null, after the stored snapshot with stringified ids.
    expect(holder.world!.auditRows).toHaveLength(1)
    const row = holder.world!.auditRows[0]!
    expect(row['actor']).toBe(STAFF_ID)
    expect(row['action']).toBe('person.create')
    expect(row['entity']).toEqual({
      collection: 'people',
      assemblyId: ASSEMBLY_HEX,
      docId: result.data.id,
    })
    expect(row['before']).toBeNull()
    expect(row['after']).toMatchObject({ firstName: 'Akosua', status: 'visitor' })
    const after = row['after'] as Record<string, unknown> | undefined
    expect(after?.['_id']).toBe(result.data.id)
    expect(after?.['assemblyId']).toBe(ASSEMBLY_HEX)

    // Domain insert + audit insert rode ONE session (the transaction).
    expect(holder.world!.writeSessions[0]).toBeDefined()
    expect(holder.world!.writeSessions[1]).toBe(holder.world!.writeSessions[0])

    // The story owns its people-index ensure (the factory ensures nothing).
    const peopleEnsure = holder.world!.indexSpecs.find((entry) => entry.collection === 'people')
    expect(peopleEnsure?.specs).toBe(PEOPLE_INDEXES)

    // The directory revalidates so the new person shows up.
    expect(holder.revalidatePath).toHaveBeenCalledWith('/people')
  })

  it('a crafted status POST is ignored — intake is ALWAYS the schema\'s visitor default', async () => {
    // The form never submits a status: a crafted POST cannot mint member/
    // inactive past the frozen visitor-default intake (Story 2.7 owns status
    // changes). The action does not parse the field at all.
    const result = await addPersonAction(null, formWith({ ...VALID, status: 'member' }))
    expect(result.ok).toBe(true)
    expect(holder.world!.people[0]!.status).toBe('visitor')
  })
})

describe('matrix row "Exact duplicate" — warn-not-block, acknowledge persists', () => {
  it('an exact email match (case-insensitive) warns and writes nothing', async () => {
    holder.world = fakeWorld([seedPerson()])
    const result = await addPersonAction(
      null,
      formWith({ ...VALID, email: 'AMA@X.COM' }),
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect('code' in result.error).toBe(true)
    if (!('code' in result.error)) return
    expect(result.error.code).toBe('CONFLICT_DUPLICATE')
    expect(result.error.message).toContain('Ama Mensah')
    expect(result.error.message).toContain('Member')
    expect(result.error.message).toContain('ama@x.com')
    // Nothing persisted, nothing audited — the warn step writes nothing.
    expect(holder.world!.people).toHaveLength(1)
    expect(holder.world!.auditRows).toHaveLength(0)
    expect(holder.revalidatePath).not.toHaveBeenCalled()
  })

  it('a phone match normalized to digits warns the same way', async () => {
    holder.world = fakeWorld([seedPerson()])
    const result = await addPersonAction(
      null,
      formWith({ ...VALID, phone: '+233 24 000 1122' }),
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect('code' in result.error && result.error.code).toBe('CONFLICT_DUPLICATE')
    expect(holder.world!.people).toHaveLength(1)
  })

  it('the acknowledge flag persists the person anyway (one more audited write)', async () => {
    holder.world = fakeWorld([seedPerson()])
    const result = await addPersonAction(
      null,
      formWith({ ...VALID, email: 'ama@x.com', acknowledge: '1' }),
    )
    expect(result.ok).toBe(true)
    expect(holder.world!.people).toHaveLength(2)
    expect(holder.world!.auditRows).toHaveLength(1)
    expect(holder.world!.auditRows[0]!['action']).toBe('person.create')
    expect(holder.revalidatePath).toHaveBeenCalledWith('/people')
  })

  it('an unacknowledged resubmit re-checks (the flag is absent, not "1")', async () => {
    holder.world = fakeWorld([seedPerson()])
    const result = await addPersonAction(
      null,
      formWith({ ...VALID, email: 'ama@x.com', acknowledge: '0' }),
    )
    expect(result.ok).toBe(false)
    expect(holder.world!.people).toHaveLength(1)
  })

  it('a non-matching contact never warns', async () => {
    holder.world = fakeWorld([seedPerson()])
    const result = await addPersonAction(
      null,
      formWith({ ...VALID, email: 'other@x.com', phone: '0244000111' }),
    )
    expect(result.ok).toBe(true)
    expect(holder.world!.people).toHaveLength(2)
  })

  it('a warned save never mints an orphan household — the duplicate refusal precedes resolve-or-create', async () => {
    // The gate-order invariant claimed in the action's header comment: with
    // the household step AFTER the duplicate refusal, a CONFLICT_DUPLICATE
    // save writes nothing at all — no household row, no household.create.
    holder.world = fakeWorld([seedPerson()])
    const result = await addPersonAction(
      null,
      formWith({ ...VALID, email: 'ama@x.com', household: 'Mensah Family' }),
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect('code' in result.error).toBe(true)
    if (!('code' in result.error)) return
    expect(result.error.code).toBe('CONFLICT_DUPLICATE')
    expect(holder.world!.households).toHaveLength(0)
    expect(
      holder.world!.auditRows.filter((row) => row['action'] === 'household.create'),
    ).toHaveLength(0)
    expect(holder.world!.auditRows).toHaveLength(0)
    expect(holder.revalidatePath).not.toHaveBeenCalled()
  })
})

describe('matrix row "Assembly unseeded" — named refusal carrying the seed command', () => {
  it('the resolver\'s AssemblyError becomes a named refusal, no write', async () => {
    holder.resolveAssemblyContext.mockRejectedValue(
      new AssemblyError(
        'ASSEMBLY_ID "X" does not match any assembly in the "assemblies" collection — seed one with `pnpm seed:assembly --name <name> --code <CODE>` (the code must match ^[A-Z0-9-]{3,20}$), or fix ASSEMBLY_ID in .env.local.',
      ),
    )
    const result = await addPersonAction(null, formWith(VALID))
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect('code' in result.error).toBe(false)
    if ('code' in result.error) return
    expect(result.error.assembly).toContain('pnpm seed:assembly')
    expect(holder.world!.people).toHaveLength(0)
    expect(holder.world!.auditRows).toHaveLength(0)
  })
})

describe('the directory DB refuses — a named non-field refusal, never a rejected action', () => {
  it('a DB failure at the duplicate/persist steps resolves with err({ server }) — nothing persisted, no revalidate', async () => {
    holder.world = fakeWorld([], {
      createIndexesError: new Error('connection refused'),
    })
    const result = await addPersonAction(null, formWith(VALID))
    // The frozen ActionResult contract: the promise RESOLVES with a refusal —
    // useActionState gets an update and the form is never lost to the root
    // error boundary. A rejection here is the exact regression this pins.
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect('code' in result.error).toBe(false)
    if ('code' in result.error) return
    expect('server' in result.error).toBe(true)
    expect(result.error.server).toBeTruthy()
    // Nothing persisted, nothing audited, no revalidation — the refusal is
    // honest about the directory's state.
    expect(holder.world!.people).toHaveLength(0)
    expect(holder.world!.auditRows).toHaveLength(0)
    expect(holder.revalidatePath).not.toHaveBeenCalled()
  })
})

describe('matrix row "Happy assign" — the typed household resolves-or-creates at save (Story 2.2)', () => {
  it('a new name creates the household audited and the person carries its id from birth', async () => {
    const result = await addPersonAction(
      null,
      formWith({ ...VALID, household: '  Mensah Family ' }),
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return

    // One household row: the trimmed display name + the canonical key.
    expect(holder.world!.households).toHaveLength(1)
    const household = holder.world!.households[0]!
    expect(household.name).toBe('Mensah Family')
    expect(household.nameKey).toBe('mensah family')

    // The person carries the household id from birth (the insert's data).
    expect(holder.world!.people).toHaveLength(1)
    expect(holder.world!.people[0]!.householdId?.toHexString()).toBe(
      household._id.toHexString(),
    )

    // Two audit rows, one per mutate() call: household.create (before null,
    // after the stored snapshot) then person.create (after carries the
    // householdId, stringified — AD-13).
    expect(holder.world!.auditRows).toHaveLength(2)
    const [householdRow, personRow] = holder.world!.auditRows
    expect(householdRow['actor']).toBe(STAFF_ID)
    expect(householdRow['action']).toBe('household.create')
    expect(householdRow['entity']).toEqual({
      collection: 'households',
      assemblyId: ASSEMBLY_HEX,
      docId: household._id.toHexString(),
    })
    expect(householdRow['before']).toBeNull()
    expect(householdRow['after']).toMatchObject({
      name: 'Mensah Family',
      nameKey: 'mensah family',
    })
    expect(personRow['action']).toBe('person.create')
    const after = personRow['after'] as Record<string, unknown>
    expect(after['householdId']).toBe(household._id.toHexString())

    // The household's insert + audit rode ONE session; the person's rode
    // another — two sequential mutate() calls (the spec's Design Notes: mutate
    // audits one entity per call).
    expect(holder.world!.writeSessions[0]).toBeDefined()
    expect(holder.world!.writeSessions[1]).toBe(holder.world!.writeSessions[0])
    expect(holder.world!.writeSessions[2]).toBe(holder.world!.writeSessions[3])
    expect(holder.world!.writeSessions[2]).not.toBe(holder.world!.writeSessions[0])

    // The households indexes are ensured before the write (DDL outside tx).
    const householdsEnsure = holder.world!.indexSpecs.find(
      (entry) => entry.collection === 'households',
    )
    expect(householdsEnsure?.specs).toBe(HOUSEHOLDS_INDEXES)
    expect(holder.revalidatePath).toHaveBeenCalledWith('/people')
  })

  it('a canonical match (case differs) reuses the household — no second row, no household.create', async () => {
    const FAMILY = '507f1f77bcf86cd799439021'
    holder.world = fakeWorld([], {
      households: [{ name: 'Mensah Family', nameKey: 'mensah family', id: FAMILY }],
    })
    const result = await addPersonAction(
      null,
      formWith({ ...VALID, household: 'mensah FAMILY' }),
    )
    expect(result.ok).toBe(true)
    expect(holder.world!.households).toHaveLength(1)
    expect(holder.world!.people[0]!.householdId?.toHexString()).toBe(FAMILY)
    expect(holder.world!.auditRows).toHaveLength(1)
    expect(holder.world!.auditRows[0]!['action']).toBe('person.create')
  })

  it('a blank/whitespace household writes nothing and the person stays household-less', async () => {
    for (const household of ['', '   ']) {
      holder.world = fakeWorld()
      const result = await addPersonAction(null, formWith({ ...VALID, household }))
      expect(result.ok).toBe(true)
      expect(holder.world!.households).toHaveLength(0)
      expect(holder.world!.people).toHaveLength(1)
      expect(holder.world!.people[0]!.householdId).toBeUndefined()
      expect(holder.world!.auditRows).toHaveLength(1)
      expect(holder.world!.auditRows[0]!['action']).toBe('person.create')
    }
  })

  it('the race loser re-resolves onto the winner: one household row, no orphan audit row', async () => {
    const WINNER = '507f1f77bcf86cd799439022'
    // The winner's row is already stored (the concurrent create committed);
    // this save's first lookup still misses it (snapshot lag), so its insert
    // hits the unique {assemblyId, nameKey} refusal (E11000) and the action
    // re-resolves onto the winner's row.
    holder.world = fakeWorld([], {
      households: [{ name: 'Mensah Family', nameKey: 'mensah family', id: WINNER }],
      hiddenHouseholdFirstFind: 'mensah family',
    })
    const result = await addPersonAction(
      null,
      formWith({ ...VALID, household: 'Mensah Family' }),
    )
    expect(result.ok).toBe(true)
    expect(holder.world!.households).toHaveLength(1)
    expect(holder.world!.households[0]!._id.toHexString()).toBe(WINNER)
    expect(holder.world!.people[0]!.householdId?.toHexString()).toBe(WINNER)
    // The loser's refused household.create committed nothing — not even an
    // audit row (the transaction aborted); only person.create remains.
    expect(holder.world!.auditRows).toHaveLength(1)
    expect(holder.world!.auditRows[0]!['action']).toBe('person.create')
  })
})

describe('matrix row "Move member" — assignHouseholdAction commits audited with before/after', () => {
  const PERSON = '507f1f77bcf86cd799439044'

  it('the move is the factory\'s updateById, audited person.household.assign with before/after snapshots', async () => {
    holder.world = fakeWorld([seedPerson({ _id: new ObjectId(PERSON) })])
    const result = await assignHouseholdAction(PERSON, 'Mensah Family')
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.data.id).toBe(PERSON)

    // The household was created audited, then the person's field moved.
    expect(holder.world!.households).toHaveLength(1)
    const household = holder.world!.households[0]!
    expect(holder.world!.people[0]!.householdId?.toHexString()).toBe(
      household._id.toHexString(),
    )

    const assign = holder.world!.auditRows.find(
      (row) => row['action'] === 'person.household.assign',
    )
    expect(assign).toBeDefined()
    expect(assign!['actor']).toBe(STAFF_ID)
    expect(assign!['entity']).toEqual({
      collection: 'people',
      assemblyId: ASSEMBLY_HEX,
      docId: PERSON,
    })
    // before: the person exactly as the update saw it (household-less);
    // after: the same record carrying the new household id (hex, AD-13).
    const before = assign!['before'] as Record<string, unknown>
    const after = assign!['after'] as Record<string, unknown>
    expect(before['householdId']).toBeUndefined()
    expect(after['householdId']).toBe(household._id.toHexString())
    expect(after['firstName']).toBe('Ama')
    expect(holder.revalidatePath).toHaveBeenCalledWith('/people')
  })

  it('moving onto an existing household reuses it — no second household row', async () => {
    const FAMILY = '507f1f77bcf86cd799439021'
    holder.world = fakeWorld([seedPerson({ _id: new ObjectId(PERSON) })], {
      households: [{ name: 'Mensah Family', nameKey: 'mensah family', id: FAMILY }],
    })
    const result = await assignHouseholdAction(PERSON, '  MENSAH family ')
    expect(result.ok).toBe(true)
    expect(holder.world!.households).toHaveLength(1)
    expect(holder.world!.people[0]!.householdId?.toHexString()).toBe(FAMILY)
    expect(
      holder.world!.auditRows.filter((row) => row['action'] === 'household.create'),
    ).toHaveLength(0)
    expect(
      holder.world!.auditRows.filter((row) => row['action'] === 'person.household.assign'),
    ).toHaveLength(1)
  })

  it('a TRUE reassignment audits before/after household ids (A → B)', async () => {
    // Every other move pin starts from a household-less person, so the
    // before-side of a real move (household A leaving, B arriving) would be
    // unpinned: the audit row's before carries A's hex, the after B's.
    const FAMILY_A = '507f1f77bcf86cd799439021'
    const FAMILY_B = '507f1f77bcf86cd799439022'
    holder.world = fakeWorld(
      [seedPerson({ _id: new ObjectId(PERSON), householdId: new ObjectId(FAMILY_A) })],
      {
        households: [
          { name: 'Mensah Family', nameKey: 'mensah family', id: FAMILY_A },
          { name: 'Asare Family', nameKey: 'asare family', id: FAMILY_B },
        ],
      },
    )
    const result = await assignHouseholdAction(PERSON, 'Asare Family')
    expect(result.ok).toBe(true)
    const assign = holder.world!.auditRows.find(
      (row) => row['action'] === 'person.household.assign',
    )
    expect(assign).toBeDefined()
    const before = assign!['before'] as Record<string, unknown>
    const after = assign!['after'] as Record<string, unknown>
    expect(before['householdId']).toBe(FAMILY_A)
    expect(after['householdId']).toBe(FAMILY_B)
    expect(holder.world!.people[0]!.householdId?.toHexString()).toBe(FAMILY_B)
    // Both households pre-existed: the move created nothing.
    expect(
      holder.world!.auditRows.filter((row) => row['action'] === 'household.create'),
    ).toHaveLength(0)
  })

  it('the assign action fail-closes on a missing session, named and writeless', async () => {
    holder.getSession.mockResolvedValue(null)
    const result = await assignHouseholdAction(PERSON, 'Mensah Family')
    expect(result).toEqual({ ok: false, error: { session: ASSIGN_HOUSEHOLD_SESSION_REFUSAL } })
    expect(holder.world!.households).toHaveLength(0)
    expect(holder.world!.people).toHaveLength(0)
    expect(holder.world!.auditRows).toHaveLength(0)
  })

  it('a blank name on an explicit assign is a field refusal, never a silent no-op', async () => {
    holder.world = fakeWorld([seedPerson({ _id: new ObjectId(PERSON) })])
    const result = await assignHouseholdAction(PERSON, '   ')
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect('code' in result.error).toBe(false)
    if ('code' in result.error) return
    expect(result.error.household).toBe('Household name is required.')
    expect(holder.world!.households).toHaveLength(0)
    expect(holder.world!.people[0]!.householdId).toBeUndefined()
    expect(holder.world!.auditRows).toHaveLength(0)
  })

  it("matrix row \"Assembly unseeded\": the resolver's AssemblyError becomes a named refusal, no write", async () => {
    holder.resolveAssemblyContext.mockRejectedValue(
      new AssemblyError(
        'ASSEMBLY_ID "X" does not match any assembly — seed one with `pnpm seed:assembly --name <name> --code <CODE>`.',
      ),
    )
    holder.world = fakeWorld([seedPerson({ _id: new ObjectId(PERSON) })])
    const result = await assignHouseholdAction(PERSON, 'Mensah Family')
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect('code' in result.error).toBe(false)
    if ('code' in result.error) return
    expect(result.error.assembly).toContain('pnpm seed:assembly')
    expect(holder.world!.households).toHaveLength(0)
    expect(holder.world!.auditRows).toHaveLength(0)
    expect(holder.revalidatePath).not.toHaveBeenCalled()
  })
})

describe('matrix row "DB failure" — the household path refuses named, never rejects', () => {
  it('Mongo down at the household step resolves with err({ server }) — nothing persisted', async () => {
    holder.world = fakeWorld([], {
      createIndexesError: new Error('connection refused'),
    })
    const result = await addPersonAction(
      null,
      formWith({ ...VALID, household: 'Mensah Family' }),
    )
    // The frozen ActionResult contract: the promise RESOLVES with a named
    // non-field refusal — never a rejection on the directory DB.
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect('code' in result.error).toBe(false)
    if ('code' in result.error) return
    expect('server' in result.error).toBe(true)
    expect(holder.world!.people).toHaveLength(0)
    expect(holder.world!.households).toHaveLength(0)
    expect(holder.world!.auditRows).toHaveLength(0)
    expect(holder.revalidatePath).not.toHaveBeenCalled()
  })

  it('Mongo down at the household RESOLVE resolves with err({ server }) — the lookup failure is guarded too', async () => {
    holder.world = fakeWorld([], {
      householdsFindError: new Error('connection refused'),
    })
    const result = await addPersonAction(
      null,
      formWith({ ...VALID, household: 'Mensah Family' }),
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect('code' in result.error).toBe(false)
    if ('code' in result.error) return
    expect('server' in result.error).toBe(true)
    expect(holder.world!.people).toHaveLength(0)
    expect(holder.world!.households).toHaveLength(0)
    expect(holder.world!.auditRows).toHaveLength(0)
    expect(holder.revalidatePath).not.toHaveBeenCalled()
  })

  it('a NON-E11000 failure at the household INSERT is re-thrown untouched into the named refusal', async () => {
    // The race branch only swallows the unique-index refusal: any other
    // insert failure must propagate to the guard verbatim, never be
    // misread as "the winner exists".
    holder.world = fakeWorld([], {
      householdsInsertError: new Error('write concern failed'),
    })
    const result = await addPersonAction(
      null,
      formWith({ ...VALID, household: 'Mensah Family' }),
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect('code' in result.error).toBe(false)
    if ('code' in result.error) return
    expect('server' in result.error).toBe(true)
    expect(holder.world!.people).toHaveLength(0)
    expect(holder.world!.households).toHaveLength(0)
    expect(holder.world!.auditRows).toHaveLength(0)
    expect(holder.revalidatePath).not.toHaveBeenCalled()
  })

  it('the race loser whose re-resolve STILL finds nothing refuses named — no household row, no household.create', async () => {
    // The E11000-shaped insert refusal with an EMPTY store: the re-resolve
    // after the race still finds nothing, so the original error re-throws
    // (the matrix's "named refusal only if re-resolve still fails"). The
    // aborted household.create commits no audit row either way.
    const error = new Error('E11000 duplicate key error') as Error & { code?: unknown }
    error.code = 11000
    holder.world = fakeWorld([], { householdsInsertError: error })
    const result = await addPersonAction(
      null,
      formWith({ ...VALID, household: 'Mensah Family' }),
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect('code' in result.error).toBe(false)
    if ('code' in result.error) return
    expect('server' in result.error).toBe(true)
    expect(holder.world!.households).toHaveLength(0)
    expect(holder.world!.people).toHaveLength(0)
    expect(
      holder.world!.auditRows.filter((row) => row['action'] === 'household.create'),
    ).toHaveLength(0)
    expect(holder.world!.auditRows).toHaveLength(0)
    expect(holder.revalidatePath).not.toHaveBeenCalled()
  })

  it('the assign twin: a not-found person id aborts the update — named server refusal, no write, no revalidate', async () => {
    const FAMILY = '507f1f77bcf86cd799439021'
    // The household resolves (seeded); the PERSON id does not exist, so the
    // factory's updateById throws inside mutate() and aborts — no commit, no
    // audit row. A rejection here would be the exact regression this pins.
    holder.world = fakeWorld([], {
      households: [{ name: 'Mensah Family', nameKey: 'mensah family', id: FAMILY }],
    })
    const result = await assignHouseholdAction('507f1f77bcf86cd799439099', 'Mensah Family')
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect('code' in result.error).toBe(false)
    if ('code' in result.error) return
    expect('server' in result.error).toBe(true)
    // The action's named refusal copy (a 'use server' file exports only
    // async functions + types, so the test pins the literal string).
    expect(result.error.server).toBe(
      'The directory database could not complete the household assignment — please try again.',
    )
    expect(holder.world!.people).toHaveLength(0)
    expect(holder.world!.auditRows).toHaveLength(0)
    expect(holder.revalidatePath).not.toHaveBeenCalled()
  })
})

describe('Story 2.3 — the Add Person chips ride person.create', () => {
  const TAG_HEX = '507f1f77bcf86cd799439041'

  it('toggled chips carry their tagIds onto the new person, deduped', async () => {
    const formData = formWith(VALID)
    formData.append('tagIds', TAG_HEX)
    formData.append('tagIds', TAG_HEX)
    const result = await addPersonAction(null, formData)
    expect(result.ok).toBe(true)
    expect(holder.world!.people).toHaveLength(1)
    expect(holder.world!.people[0]?.tagIds?.map((id) => id.toHexString())).toEqual([TAG_HEX])
    // The audit row carries the assignment (ids stringified at every depth).
    const create = holder.world!.auditRows.find((row) => row['action'] === 'person.create')
    expect(create).toBeDefined()
    const after = create?.['after'] as Record<string, unknown>
    expect(after['tagIds']).toEqual([TAG_HEX])
  })

  it('garbage chips stay inert — dropped at save, never a refusal', async () => {
    const formData = formWith(VALID)
    formData.append('tagIds', 'not-an-id')
    formData.append('tagIds', TAG_HEX)
    const result = await addPersonAction(null, formData)
    expect(result.ok).toBe(true)
    expect(holder.world!.people[0]?.tagIds?.map((id) => id.toHexString())).toEqual([TAG_HEX])
  })

  it('no chips toggled writes no tagIds field at all', async () => {
    const result = await addPersonAction(null, formWith(VALID))
    expect(result.ok).toBe(true)
    expect(holder.world!.people[0]?.tagIds).toBeUndefined()
  })
})

describe('Story 2.5 — assignPersonTagsAction REPLACES tagIds through person.tag.assign', () => {
  const PERSON = '507f1f77bcf86cd799439044'
  const TAG_A = '507f1f77bcf86cd799439041'
  const TAG_B = '507f1f77bcf86cd799439042'
  const TAG_C = '507f1f77bcf86cd799439043'

  it('the save replaces the tag set, audited person.tag.assign with before/after snapshots', async () => {
    holder.world = fakeWorld([
      seedPerson({ _id: new ObjectId(PERSON), tagIds: [new ObjectId(TAG_A)] }),
    ])
    const result = await assignPersonTagsAction(PERSON, [TAG_B, TAG_B])
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.data.id).toBe(PERSON)

    // tagIds REPLACED (not appended): A left, B arrived — deduped first.
    expect(holder.world!.people[0]?.tagIds?.map((id) => id.toHexString())).toEqual([TAG_B])

    // The audit row: the factory's updateById snapshot pair, actor = staff.
    const assign = holder.world!.auditRows.find(
      (row) => row['action'] === 'person.tag.assign',
    )
    expect(assign).toBeDefined()
    expect(assign!['actor']).toBe(STAFF_ID)
    expect(assign!['entity']).toEqual({
      collection: 'people',
      assemblyId: ASSEMBLY_HEX,
      docId: PERSON,
    })
    const before = assign!['before'] as Record<string, unknown>
    const after = assign!['after'] as Record<string, unknown>
    expect(before['tagIds']).toEqual([TAG_A])
    expect(after['tagIds']).toEqual([TAG_B])
    expect(after['firstName']).toBe('Ama')

    // BOTH surfaces revalidate — and only after the guarded write.
    expect(holder.revalidatePath).toHaveBeenCalledWith('/people')
    expect(holder.revalidatePath).toHaveBeenCalledWith(`/people/${PERSON}`)
  })

  it('saving with nothing selected clears the set (an empty list is a real change)', async () => {
    holder.world = fakeWorld([
      seedPerson({ _id: new ObjectId(PERSON), tagIds: [new ObjectId(TAG_A)] }),
    ])
    const result = await assignPersonTagsAction(PERSON, [])
    expect(result.ok).toBe(true)
    expect(holder.world!.people[0]?.tagIds).toEqual([])
    expect(holder.revalidatePath).toHaveBeenCalledWith('/people')
    expect(holder.revalidatePath).toHaveBeenCalledWith(`/people/${PERSON}`)
  })

  it('garbage chip ids stay inert — dropped at save, never a refusal', async () => {
    holder.world = fakeWorld([seedPerson({ _id: new ObjectId(PERSON) })])
    const result = await assignPersonTagsAction(PERSON, ['not-an-id', TAG_A, TAG_A])
    expect(result.ok).toBe(true)
    expect(holder.world!.people[0]?.tagIds?.map((id) => id.toHexString())).toEqual([TAG_A])
  })

  it('the assign fail-closes on a missing session, named and writeless', async () => {
    holder.getSession.mockResolvedValue(null)
    holder.world = fakeWorld([seedPerson({ _id: new ObjectId(PERSON) })])
    const result = await assignPersonTagsAction(PERSON, [TAG_A])
    expect(result).toEqual({ ok: false, error: { session: ASSIGN_PERSON_TAGS_SESSION_REFUSAL } })
    expect(holder.world!.auditRows).toHaveLength(0)
    expect(holder.revalidatePath).not.toHaveBeenCalled()
  })

  it('a missing or malformed person id is the named not-found refusal — no write, no revalidate', async () => {
    holder.world = fakeWorld([seedPerson({ _id: new ObjectId(PERSON) })])
    const missing = await assignPersonTagsAction('507f1f77bcf86cd799439099', [TAG_A])
    expect(missing).toEqual({ ok: false, error: { server: PERSON_NOT_FOUND_REFUSAL } })
    const malformed = await assignPersonTagsAction('notanid', [TAG_A])
    expect(malformed).toEqual({ ok: false, error: { server: PERSON_NOT_FOUND_REFUSAL } })
    expect(holder.world!.people[0]?.tagIds).toBeUndefined()
    expect(holder.world!.auditRows).toHaveLength(0)
    expect(holder.revalidatePath).not.toHaveBeenCalled()
  })

  it("matrix row \"Assembly unseeded\": the resolver's AssemblyError becomes a named refusal, no write", async () => {
    holder.resolveAssemblyContext.mockRejectedValue(
      new AssemblyError(
        'ASSEMBLY_ID "X" does not match any assembly — seed one with `pnpm seed:assembly --name <name> --code <CODE>`.',
      ),
    )
    holder.world = fakeWorld([seedPerson({ _id: new ObjectId(PERSON) })])
    const result = await assignPersonTagsAction(PERSON, [TAG_A])
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect('code' in result.error).toBe(false)
    if ('code' in result.error) return
    expect(result.error.assembly).toContain('pnpm seed:assembly')
    expect(holder.world!.auditRows).toHaveLength(0)
    expect(holder.revalidatePath).not.toHaveBeenCalled()
  })

  it('matrix row "DB failure": a Mongo failure resolves the named refusal — the promise never rejects', async () => {
    holder.world = fakeWorld([seedPerson({ _id: new ObjectId(PERSON) })], {
      createIndexesError: new Error('connection refused'),
    })
    const result = await assignPersonTagsAction(PERSON, [TAG_A])
    // The frozen ActionResult contract: RESOLVES with a named non-field
    // refusal; a rejection here is the exact regression this pins.
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect('code' in result.error).toBe(false)
    if ('code' in result.error) return
    expect('server' in result.error).toBe(true)
    // The action's named refusal copy (a 'use server' file exports only
    // async functions + types, so the test pins the literal string).
    expect(result.error.server).toBe(
      'The directory database could not complete the tag assignment — please try again.',
    )
    expect(holder.world!.people[0]?.tagIds).toBeUndefined()
    expect(holder.world!.auditRows).toHaveLength(0)
    expect(holder.revalidatePath).not.toHaveBeenCalled()
  })
})

describe('Story 2.6 — addNoteAction appends to the notes timeline (note.create)', () => {
  const PERSON = '507f1f77bcf86cd799439044'

  it('the save appends ONE note.create row: before null, after carries author + body + createdAt; /people/<id> revalidates ONLY', async () => {
    holder.world = fakeWorld([seedPerson({ _id: new ObjectId(PERSON) })])
    const result = await addNoteAction(PERSON, '  Met re: baptism interest.  ')
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.data.id).toMatch(/^[0-9a-f]{24}$/)

    // The domain write: ONE note doc, trimmed body, staff author denormalized
    // from the session (the default mock carries no name/email → the
    // fallback), createdAt a UTC ISO instant, ids stringified in the audit.
    expect(holder.world!.notes).toHaveLength(1)
    const stored = holder.world!.notes[0]!
    expect(stored.personId.toHexString()).toBe(PERSON)
    expect(stored.body).toBe('Met re: baptism interest.')
    expect(stored.authorKind).toBe('staff')
    expect(stored.authorName).toBe('Staff user')
    expect(stored.authorId).toBe(STAFF_ID)
    expect(stored.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)

    // The audit row: ONE note.create row, actor = the Staff User id, entity
    // scoped to the notes collection, before null, after the stored snapshot.
    expect(holder.world!.auditRows).toHaveLength(1)
    const row = holder.world!.auditRows[0]!
    expect(row['actor']).toBe(STAFF_ID)
    expect(row['action']).toBe('note.create')
    expect(row['entity']).toEqual({
      collection: 'notes',
      assemblyId: ASSEMBLY_HEX,
      docId: result.data.id,
    })
    expect(row['before']).toBeNull()
    const after = row['after'] as Record<string, unknown>
    expect(after).toMatchObject({
      personId: PERSON,
      body: 'Met re: baptism interest.',
      authorKind: 'staff',
      authorName: 'Staff user',
      authorId: STAFF_ID,
    })
    expect(after['createdAt']).toBe(stored.createdAt)
    expect(after['_id']).toBe(result.data.id)
    expect(after['assemblyId']).toBe(ASSEMBLY_HEX)

    // Domain insert + audit insert rode ONE session (the transaction).
    expect(holder.world!.writeSessions[0]).toBeDefined()
    expect(holder.world!.writeSessions[1]).toBe(holder.world!.writeSessions[0])

    // The story owns its ensures (the factory ensures nothing): the people
    // pre-read and the notes timeline DDL, both outside mutate().
    expect(
      holder.world!.indexSpecs.find((entry) => entry.collection === 'notes')?.specs,
    ).toBe(NOTES_INDEXES)

    // ONLY the profile revalidates: notes never surface in the directory.
    expect(holder.revalidatePath).toHaveBeenCalledTimes(1)
    expect(holder.revalidatePath).toHaveBeenCalledWith(`/people/${PERSON}`)
    expect(holder.revalidatePath).not.toHaveBeenCalledWith('/people')
  })

  it('the author denormalizes from the session: name first, then email, then the fallback', async () => {
    holder.world = fakeWorld([seedPerson({ _id: new ObjectId(PERSON) })])
    holder.getSession.mockResolvedValue({
      user: { id: STAFF_ID, role: 'staff', name: '  Pastor Awuah ', email: 'p@x.com' },
    })
    await addNoteAction(PERSON, 'a')
    expect(holder.world!.notes[0]?.authorName).toBe('Pastor Awuah')

    holder.world = fakeWorld([seedPerson({ _id: new ObjectId(PERSON) })])
    holder.getSession.mockResolvedValue({
      user: { id: STAFF_ID, role: 'staff', name: '   ', email: 'p@x.com' },
    })
    await addNoteAction(PERSON, 'a')
    expect(holder.world!.notes[0]?.authorName).toBe('p@x.com')
  })

  it('an empty/whitespace body is a field refusal on body; an over-cap body rides the same channel', async () => {
    holder.world = fakeWorld([seedPerson({ _id: new ObjectId(PERSON) })])
    for (const body of ['', '   ']) {
      const result = await addNoteAction(PERSON, body)
      expect(result).toEqual({ ok: false, error: { body: 'Note is required.' } })
    }
    const overCap = await addNoteAction(PERSON, 'x'.repeat(2001))
    expect(overCap.ok).toBe(false)
    if (overCap.ok) return
    expect('code' in overCap.error).toBe(false)
    if ('code' in overCap.error) return
    expect(overCap.error.body).toContain('2000')
    // Nothing persisted, nothing audited, no revalidation on a refusal.
    expect(holder.world!.notes).toHaveLength(0)
    expect(holder.world!.auditRows).toHaveLength(0)
    expect(holder.revalidatePath).not.toHaveBeenCalled()
  })

  it('the note save fail-closes on a missing session, named and writeless', async () => {
    holder.world = fakeWorld([seedPerson({ _id: new ObjectId(PERSON) })])
    holder.getSession.mockResolvedValue(null)
    const result = await addNoteAction(PERSON, 'a')
    expect(result).toEqual({ ok: false, error: { session: ADD_NOTE_SESSION_REFUSAL } })
    expect(holder.world!.notes).toHaveLength(0)
    expect(holder.world!.auditRows).toHaveLength(0)
    expect(holder.revalidatePath).not.toHaveBeenCalled()
  })

  it('a missing or malformed person id is the named not-found refusal — no write, no revalidate', async () => {
    holder.world = fakeWorld([seedPerson({ _id: new ObjectId(PERSON) })])
    const missing = await addNoteAction('507f1f77bcf86cd799439099', 'a')
    expect(missing).toEqual({ ok: false, error: { server: PERSON_NOT_FOUND_REFUSAL } })
    const malformed = await addNoteAction('notanid', 'a')
    expect(malformed).toEqual({ ok: false, error: { server: PERSON_NOT_FOUND_REFUSAL } })
    expect(holder.world!.notes).toHaveLength(0)
    expect(holder.world!.auditRows).toHaveLength(0)
    expect(holder.revalidatePath).not.toHaveBeenCalled()
  })

  it("matrix row \"Assembly unseeded\": the resolver's AssemblyError becomes a named refusal, no write", async () => {
    holder.resolveAssemblyContext.mockRejectedValue(
      new AssemblyError(
        'ASSEMBLY_ID "X" does not match any assembly — seed one with `pnpm seed:assembly --name <name> --code <CODE>`.',
      ),
    )
    holder.world = fakeWorld([seedPerson({ _id: new ObjectId(PERSON) })])
    const result = await addNoteAction(PERSON, 'a')
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect('code' in result.error).toBe(false)
    if ('code' in result.error) return
    expect(result.error.assembly).toContain('pnpm seed:assembly')
    expect(holder.world!.notes).toHaveLength(0)
    expect(holder.world!.auditRows).toHaveLength(0)
    expect(holder.revalidatePath).not.toHaveBeenCalled()
  })

  it('matrix row "DB failure": a Mongo failure resolves the named refusal — the promise never rejects', async () => {
    holder.world = fakeWorld([seedPerson({ _id: new ObjectId(PERSON) })], {
      createIndexesError: new Error('connection refused'),
    })
    const result = await addNoteAction(PERSON, 'a')
    // The frozen ActionResult contract: RESOLVES with a named non-field
    // refusal; a rejection here is the exact regression this pins.
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect('code' in result.error).toBe(false)
    if ('code' in result.error) return
    expect('server' in result.error).toBe(true)
    // The action's named refusal copy (a 'use server' file exports only
    // async functions + types, so the test pins the literal string).
    expect(result.error.server).toBe(
      'The directory database could not save the note — please try again.',
    )
    expect(holder.world!.notes).toHaveLength(0)
    expect(holder.world!.auditRows).toHaveLength(0)
    expect(holder.revalidatePath).not.toHaveBeenCalled()
  })
})
