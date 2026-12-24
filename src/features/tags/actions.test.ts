// Story 2.3 matrix rows against the REAL tag/folder actions, DB-free per the
// owner's standing decision (the people actions.test.ts precedent): the
// session, headers, revalidatePath and Assembly resolver are stub-injected
// (vi.mock), and the DB is a fake client — `tags`/`tagFolders` stores + the
// auditLogs capture + a fresh session per mutate() — so the commit/audit/
// collision/confirm guarantees are read off one world. The fake matches the
// driver's filter semantics the queries use (equality + `deletedAt: {$exists:
// false}` + `_id`), so the live-only reads and the partial-index intent are
// read off one world. The live Atlas transaction path is the operator check.
import { ObjectId } from 'mongodb'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AssemblyError, type AssemblyContext } from '@/core/assembly'
import type { TagActionResult } from './actions'
import type { TagColor } from './schemas'

const ASSEMBLY_HEX = '507f1f77bcf86cd799439011'
const STAFF_ID = '507f1f77bcf86cd799439033'

const CTX: AssemblyContext = {
  assemblyId: ASSEMBLY_HEX,
  code: 'TAG-ACTIONS-A',
  name: 'Assembly A',
  level: 'assembly',
}

interface StoredTag {
  _id: ObjectId
  assemblyId: ObjectId
  name: string
  nameKey: string
  color: TagColor
  folderId?: ObjectId | null
  deletedAt?: string
}

interface StoredFolder {
  _id: ObjectId
  assemblyId: ObjectId
  name: string
  nameKey: string
  deletedAt?: string
}

interface FakeWorld {
  client: import('mongodb').MongoClient
  tags: StoredTag[]
  folders: StoredFolder[]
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
  createTagAction,
  updateTagAction,
  deleteTagAction,
  createTagFolderAction,
  renameTagFolderAction,
  deleteTagFolderAction,
} = await import('./actions')
const {
  TAG_DB_REFUSAL,
  TAG_DELETE_CONFIRM_REFUSAL,
  TAG_FOLDER_DB_REFUSAL,
  TAG_FOLDER_DELETE_CONFIRM_REFUSAL,
  TAG_FOLDER_ID_INVALID_REFUSAL,
  TAG_FOLDER_ID_UNRESOLVED_REFUSAL,
  TAG_FOLDER_NOT_FOUND_REFUSAL,
  TAG_FOLDER_SESSION_REFUSAL,
  TAG_NOT_FOUND_REFUSAL,
  TAG_SESSION_REFUSAL,
  tagNameTakenRefusal,
  tagFolderNameTakenRefusal,
  tagFolderReferencedRefusal,
} = await import('./schemas')

interface Seeds {
  tags?: Array<{
    name: string
    nameKey: string
    color?: TagColor
    folderId?: string
    deletedAt?: string
  }>
  folders?: Array<{ name: string; nameKey: string; deletedAt?: string; id?: string }>
  /** Knobs: the directory DB's failures (the guard must RESOLVE named). */
  tagInsertError?: Error
  tagUpdateError?: Error
  folderWriteError?: Error
}

interface TagFilter {
  assemblyId?: ObjectId
  nameKey?: string
  folderId?: ObjectId
  _id?: ObjectId
  deletedAt?: { $exists: boolean }
}

interface FolderFilter {
  assemblyId?: ObjectId
  nameKey?: string
  _id?: ObjectId
  deletedAt?: { $exists: boolean }
}

function duplicateKeyError(): Error & { code?: unknown } {
  const error = new Error('E11000 duplicate key error') as Error & { code?: unknown }
  error.code = 11000
  return error
}

function fakeWorld(seeds: Seeds = {}): FakeWorld {
  const tags: StoredTag[] = (seeds.tags ?? []).map((seed) => ({
    _id: new ObjectId(),
    assemblyId: new ObjectId(ASSEMBLY_HEX),
    name: seed.name,
    nameKey: seed.nameKey,
    color: seed.color ?? 'gold',
    folderId: seed.folderId === undefined ? undefined : new ObjectId(seed.folderId),
    deletedAt: seed.deletedAt,
  }))
  const folders: StoredFolder[] = (seeds.folders ?? []).map((seed) => ({
    _id: seed.id === undefined ? new ObjectId() : new ObjectId(seed.id),
    assemblyId: new ObjectId(ASSEMBLY_HEX),
    name: seed.name,
    nameKey: seed.nameKey,
    deletedAt: seed.deletedAt,
  }))
  const auditRows: Array<Record<string, unknown>> = []
  const indexSpecs: Array<{ collection: string; specs: unknown }> = []
  const writeSessions: unknown[] = []

  // The driver's filter semantics the queries ride: equality on the declared
  // fields, `_id` equality, and `deletedAt: {$exists: false}` = live-only.
  const matchesTag = (doc: StoredTag, filter: TagFilter): boolean => {
    if (filter.assemblyId !== undefined && !doc.assemblyId.equals(filter.assemblyId)) return false
    if (filter.nameKey !== undefined && doc.nameKey !== filter.nameKey) return false
    if (filter.folderId !== undefined && !doc.folderId?.equals(filter.folderId)) return false
    if (filter._id !== undefined && !doc._id.equals(filter._id)) return false
    if (filter.deletedAt?.$exists === false && doc.deletedAt !== undefined) return false
    return true
  }
  const matchesFolder = (doc: StoredFolder, filter: FolderFilter): boolean => {
    if (filter.assemblyId !== undefined && !doc.assemblyId.equals(filter.assemblyId)) return false
    if (filter.nameKey !== undefined && doc.nameKey !== filter.nameKey) return false
    if (filter._id !== undefined && !doc._id.equals(filter._id)) return false
    if (filter.deletedAt?.$exists === false && doc.deletedAt !== undefined) return false
    return true
  }

  const tagsCollection = {
    createIndexes: async (specs: unknown) => {
      indexSpecs.push({ collection: 'tags', specs })
    },
    findOne: async (filter: TagFilter) => tags.find((doc) => matchesTag(doc, filter)) ?? null,
    countDocuments: async (filter: TagFilter) =>
      tags.filter((doc) => matchesTag(doc, filter)).length,
    insertOne: async (doc: StoredTag, options: { session?: unknown }) => {
      if (seeds.tagInsertError !== undefined) throw seeds.tagInsertError
      // The partial unique {assemblyId, nameKey} index's refusal, shaped like
      // the driver's E11000 MongoServerError (numeric code field).
      if (
        tags.some(
          (existing) =>
            existing.assemblyId.equals(doc.assemblyId) &&
            existing.nameKey === doc.nameKey &&
            existing.deletedAt === undefined,
        )
      ) {
        throw duplicateKeyError()
      }
      writeSessions.push(options.session)
      tags.push(doc)
      return { acknowledged: true }
    },
    updateOne: async (
      filter: { _id?: ObjectId; assemblyId?: ObjectId },
      update: { $set?: Record<string, unknown> },
    ) => {
      if (seeds.tagUpdateError !== undefined) throw seeds.tagUpdateError
      const doc = tags.find(
        (tag) =>
          tag._id.equals(filter._id ?? tag._id) &&
          tag.assemblyId.equals(filter.assemblyId ?? tag.assemblyId),
      )
      if (doc === undefined || update.$set === undefined) {
        return { acknowledged: true, matchedCount: 0, modifiedCount: 0 }
      }
      Object.assign(doc, update.$set)
      return { acknowledged: true, matchedCount: 1, modifiedCount: 1 }
    },
    findOneAndUpdate: async () => null,
  }

  const foldersCollection = {
    createIndexes: async (specs: unknown) => {
      indexSpecs.push({ collection: 'tagFolders', specs })
    },
    findOne: async (filter: FolderFilter) =>
      folders.find((doc) => matchesFolder(doc, filter)) ?? null,
    insertOne: async (doc: StoredFolder, options: { session?: unknown }) => {
      if (seeds.folderWriteError !== undefined) throw seeds.folderWriteError
      if (
        folders.some(
          (existing) =>
            existing.assemblyId.equals(doc.assemblyId) &&
            existing.nameKey === doc.nameKey &&
            existing.deletedAt === undefined,
        )
      ) {
        throw duplicateKeyError()
      }
      writeSessions.push(options.session)
      folders.push(doc)
      return { acknowledged: true }
    },
    updateOne: async (
      filter: { _id?: ObjectId; assemblyId?: ObjectId },
      update: { $set?: Record<string, unknown> },
    ) => {
      if (seeds.folderWriteError !== undefined) throw seeds.folderWriteError
      const doc = folders.find(
        (folder) =>
          folder._id.equals(filter._id ?? folder._id) &&
          folder.assemblyId.equals(filter.assemblyId ?? folder.assemblyId),
      )
      if (doc === undefined || update.$set === undefined) {
        return { acknowledged: true, matchedCount: 0, modifiedCount: 0 }
      }
      Object.assign(doc, update.$set)
      return { acknowledged: true, matchedCount: 1, modifiedCount: 1 }
    },
    findOneAndUpdate: async () => null,
  }

  const client = {
    // A fresh session per mutate() call (the driver's shape): the domain
    // write + its audit row share ONE session.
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
        if (name === 'tags') return tagsCollection
        if (name === 'tagFolders') return foldersCollection
        throw new Error(`unexpected collection "${name}"`)
      },
    }),
  } as unknown as import('mongodb').MongoClient

  return { client, tags, folders, auditRows, indexSpecs, writeSessions }
}

function formWith(fields: Record<string, string>): FormData {
  const formData = new FormData()
  for (const [key, value] of Object.entries(fields)) formData.append(key, value)
  return formData
}

function tagId(world: FakeWorld, index = 0): string {
  return world.tags[index]!._id.toHexString()
}

function folderId(world: FakeWorld, index = 0): string {
  return world.folders[index]!._id.toHexString()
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
    const result = await createTagAction(null, formWith({ name: 'Prayer chain', color: 'gold' }))
    expect(result).toEqual({ ok: false, error: { session: TAG_SESSION_REFUSAL } })
    expect(holder.world!.tags).toHaveLength(0)
    expect(holder.world!.auditRows).toHaveLength(0)
  })

  it('the folder actions carry their own named session refusal', async () => {
    holder.getSession.mockResolvedValue(null)
    const result = await createTagFolderAction(null, formWith({ name: 'Serving' }))
    expect(result).toEqual({ ok: false, error: { session: TAG_FOLDER_SESSION_REFUSAL } })
    expect(holder.world!.folders).toHaveLength(0)
  })
})

describe('matrix row "Create tag" — field refusals and the happy save', () => {
  it('a blank name is a per-field refusal, nothing persists', async () => {
    const result = await createTagAction(null, formWith({ name: '   ', color: 'gold' }))
    expect(result).toEqual({ ok: false, error: { name: 'Tag name is required.' } })
    expect(holder.world!.tags).toHaveLength(0)
    expect(holder.world!.auditRows).toHaveLength(0)
  })

  it('a missing color is a per-field refusal, nothing persists', async () => {
    const result = await createTagAction(null, formWith({ name: 'Prayer chain' }))
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error).toEqual({ color: 'Pick one of the five tag colors.' })
    expect(holder.world!.tags).toHaveLength(0)
  })

  it('the happy save audits tag.create and the card appears with count 0', async () => {
    const result = await createTagAction(
      null,
      formWith({ name: '  Prayer chain ', color: 'gold' }),
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(holder.world!.tags).toHaveLength(1)
    expect(holder.world!.tags[0]?.name).toBe('Prayer chain')
    expect(holder.world!.tags[0]?.nameKey).toBe('prayer chain')
    expect(holder.world!.tags[0]?.color).toBe('gold')
    const create = holder.world!.auditRows.find((row) => row['action'] === 'tag.create')
    expect(create).toBeDefined()
    expect((create?.['entity'] as Record<string, unknown>)['collection']).toBe('tags')
    expect((create?.['after'] as Record<string, unknown>)['nameKey']).toBe('prayer chain')
    // Tag writes revalidate BOTH surfaces: the board and the chips/pills.
    expect(holder.revalidatePath).toHaveBeenCalledWith('/tags')
    expect(holder.revalidatePath).toHaveBeenCalledWith('/people')
  })

  it('a name collision in the Assembly is a named refusal, no second row', async () => {
    holder.world = fakeWorld({
      tags: [{ name: 'Prayer chain', nameKey: 'prayer chain' }],
    })
    const result = await createTagAction(null, formWith({ name: 'PRAYER CHAIN', color: 'gold' }))
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error).toEqual({ name: tagNameTakenRefusal('PRAYER CHAIN') })
    expect(holder.world!.tags).toHaveLength(1)
    expect(holder.world!.auditRows).toHaveLength(0)
  })

  it("a soft-deleted tag's name is FREE — the same name creates cleanly", async () => {
    holder.world = fakeWorld({
      tags: [
        {
          name: 'Old Tag',
          nameKey: 'old tag',
          deletedAt: '2026-12-01T00:00:00.000Z',
        },
      ],
    })
    const result = await createTagAction(null, formWith({ name: 'Old Tag', color: 'gold' }))
    expect(result.ok).toBe(true)
    // The deleted row stays; the live row joins it (partial index's intent).
    expect(holder.world!.tags).toHaveLength(2)
    expect(holder.world!.tags.filter((tag) => tag.deletedAt === undefined)).toHaveLength(1)
  })

  it('Mongo down at the insert RESOLVES with the named non-field refusal', async () => {
    holder.world = fakeWorld({ tagInsertError: new Error('connection refused') })
    const result = await createTagAction(null, formWith({ name: 'Prayer chain', color: 'gold' }))
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect('code' in result.error).toBe(false)
    if ('code' in result.error) return
    expect(result.error.server).toBe(TAG_DB_REFUSAL)
    expect(holder.world!.tags).toHaveLength(0)
    expect(holder.world!.auditRows).toHaveLength(0)
  })
})

describe('matrix row "Rename/recolor" — the update surface', () => {
  it('renames + recolors audited tag.update; both surfaces revalidate', async () => {
    holder.world = fakeWorld({ tags: [{ name: 'Member', nameKey: 'member' }] })
    const result = await updateTagAction(
      null,
      formWith({ id: tagId(holder.world), name: 'Members', color: 'danger' }),
    )
    expect(result.ok).toBe(true)
    expect(holder.world!.tags[0]?.name).toBe('Members')
    expect(holder.world!.tags[0]?.nameKey).toBe('members')
    expect(holder.world!.tags[0]?.color).toBe('danger')
    const update = holder.world!.auditRows.find((row) => row['action'] === 'tag.update')
    expect(update).toBeDefined()
    expect((update?.['before'] as Record<string, unknown>)['color']).toBe('gold')
    expect((update?.['after'] as Record<string, unknown>)['color']).toBe('danger')
    expect(holder.revalidatePath).toHaveBeenCalledWith('/tags')
    expect(holder.revalidatePath).toHaveBeenCalledWith('/people')
  })

  it("a collision with ANOTHER live tag is a named refusal; keeping its own name is not", async () => {
    holder.world = fakeWorld({
      tags: [
        { name: 'Member', nameKey: 'member' },
        { name: 'Volunteer', nameKey: 'volunteer' },
      ],
    })
    const clash = await updateTagAction(
      null,
      formWith({ id: tagId(holder.world, 0), name: 'Volunteer', color: 'gold' }),
    )
    expect(clash.ok).toBe(false)
    if (clash.ok) return
    expect(clash.error).toEqual({ name: tagNameTakenRefusal('Volunteer') })
    // The same tag keeping its own name never collides with itself.
    const same = await updateTagAction(
      null,
      formWith({ id: tagId(holder.world, 0), name: 'Member', color: 'gold' }),
    )
    expect(same.ok).toBe(true)
  })

  it('"No folder" stores null (the $set-only factory cannot $unset)', async () => {
    const folder = '507f1f77bcf86cd799439021'
    holder.world = fakeWorld({
      folders: [{ name: 'Serving', nameKey: 'serving', id: folder }],
      tags: [{ name: 'Member', nameKey: 'member', folderId: folder }],
    })
    const result = await updateTagAction(
      null,
      formWith({ id: tagId(holder.world), name: 'Member', color: 'gold', folderId: '' }),
    )
    expect(result.ok).toBe(true)
    expect(holder.world!.tags[0]?.folderId).toBeNull()
  })
})

describe('matrix row "Delete tag" — confirm-gated soft delete', () => {
  it('without the confirm flag: named refusal, NO delete', async () => {
    holder.world = fakeWorld({ tags: [{ name: 'Member', nameKey: 'member' }] })
    const result = await deleteTagAction(null, formWith({ id: tagId(holder.world) }))
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error).toEqual({ confirm: TAG_DELETE_CONFIRM_REFUSAL })
    expect(holder.world!.tags[0]?.deletedAt).toBeUndefined()
    expect(holder.world!.auditRows).toHaveLength(0)
    expect(holder.revalidatePath).not.toHaveBeenCalled()
  })

  it('confirmed: deletedAt stamped, tag.delete audited, nameKey freed, both paths revalidated', async () => {
    holder.world = fakeWorld({ tags: [{ name: 'Member', nameKey: 'member' }] })
    const result = await deleteTagAction(
      null,
      formWith({ id: tagId(holder.world), confirm: '1' }),
    )
    expect(result.ok).toBe(true)
    expect(typeof holder.world!.tags[0]?.deletedAt).toBe('string')
    const deleteRow = holder.world!.auditRows.find((row) => row['action'] === 'tag.delete')
    expect(deleteRow).toBeDefined()
    expect((deleteRow?.['after'] as Record<string, unknown>)['deletedAt']).toBe(
      holder.world!.tags[0]?.deletedAt,
    )
    expect(holder.revalidatePath).toHaveBeenCalledWith('/tags')
    expect(holder.revalidatePath).toHaveBeenCalledWith('/people')
    // The freed name creates cleanly afterwards (the partial index's intent).
    const reuse = await createTagAction(null, formWith({ name: 'Member', color: 'gold' }))
    expect(reuse.ok).toBe(true)
  })

  it('Mongo down at the update RESOLVES with the named refusal', async () => {
    holder.world = fakeWorld({
      tags: [{ name: 'Member', nameKey: 'member' }],
      tagUpdateError: new Error('write concern failed'),
    })
    const result = await deleteTagAction(
      null,
      formWith({ id: tagId(holder.world), confirm: '1' }),
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect('code' in result.error).toBe(false)
    if ('code' in result.error) return
    expect(result.error.server).toBe(TAG_DB_REFUSAL)
  })
})

describe('folder CRUD — create / rename / refuse-while-referenced', () => {
  it('create audits tagFolder.create; a collision is a named refusal', async () => {
    const created = await createTagFolderAction(null, formWith({ name: ' Serving ' }))
    expect(created.ok).toBe(true)
    expect(holder.world!.folders[0]?.name).toBe('Serving')
    expect(
      holder.world!.auditRows.find((row) => row['action'] === 'tagFolder.create'),
    ).toBeDefined()
    const clash = await createTagFolderAction(null, formWith({ name: 'serving' }))
    expect(clash.ok).toBe(false)
    if (clash.ok) return
    expect(clash.error).toEqual({ name: tagFolderNameTakenRefusal('serving') })
    expect(holder.world!.folders).toHaveLength(1)
    // Folder writes revalidate the board only (no people surface reads them).
    expect(holder.revalidatePath).toHaveBeenCalledWith('/tags')
    expect(holder.revalidatePath).not.toHaveBeenCalledWith('/people')
  })

  it("rename audits tagFolder.rename; another live folder's name refuses", async () => {
    holder.world = fakeWorld({
      folders: [
        { name: 'Serving', nameKey: 'serving' },
        { name: 'Giving', nameKey: 'giving' },
      ],
    })
    const clash = await renameTagFolderAction(
      null,
      formWith({ id: folderId(holder.world, 0), name: 'Giving' }),
    )
    expect(clash.ok).toBe(false)
    if (clash.ok) return
    expect(clash.error).toEqual({ name: tagFolderNameTakenRefusal('Giving') })
    const renamed = await renameTagFolderAction(
      null,
      formWith({ id: folderId(holder.world, 0), name: 'Welfare' }),
    )
    expect(renamed.ok).toBe(true)
    expect(holder.world!.folders[0]?.name).toBe('Welfare')
    expect(
      holder.world!.auditRows.find((row) => row['action'] === 'tagFolder.rename'),
    ).toBeDefined()
  })

  it('delete refuses while live tags reference it — the named refusal carries the count', async () => {
    const folder = '507f1f77bcf86cd799439021'
    holder.world = fakeWorld({
      folders: [{ name: 'Serving', nameKey: 'serving', id: folder }],
      tags: [
        { name: 'Greeter', nameKey: 'greeter', folderId: folder },
        { name: 'Usher', nameKey: 'usher', folderId: folder },
        {
          name: 'Ghost',
          nameKey: 'ghost',
          folderId: folder,
          deletedAt: '2026-12-01T00:00:00.000Z',
        },
      ],
    })
    const refused = await deleteTagFolderAction(
      null,
      formWith({ id: folderId(holder.world), confirm: '1' }),
    )
    expect(refused.ok).toBe(false)
    if (refused.ok) return
    // Live references only: the soft-deleted tag does NOT block the delete.
    expect(refused.error).toEqual({ folder: tagFolderReferencedRefusal('Serving', 2) })
    expect(holder.world!.folders[0]?.deletedAt).toBeUndefined()
    expect(holder.world!.auditRows).toHaveLength(0)
  })

  it('confirmed delete of an unreferenced folder stamps deletedAt (soft, audited)', async () => {
    holder.world = fakeWorld({ folders: [{ name: 'Serving', nameKey: 'serving' }] })
    const result = await deleteTagFolderAction(
      null,
      formWith({ id: folderId(holder.world), confirm: '1' }),
    )
    expect(result.ok).toBe(true)
    expect(typeof holder.world!.folders[0]?.deletedAt).toBe('string')
    expect(
      holder.world!.auditRows.find((row) => row['action'] === 'tagFolder.delete'),
    ).toBeDefined()
  })

  it('the confirm gate guards folder deletes too', async () => {
    holder.world = fakeWorld({ folders: [{ name: 'Serving', nameKey: 'serving' }] })
    const result = await deleteTagFolderAction(null, formWith({ id: folderId(holder.world) }))
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect('confirm' in result.error).toBe(true)
    expect(holder.world!.folders[0]?.deletedAt).toBeUndefined()
  })

  it('Mongo down at a folder write RESOLVES with the named refusal', async () => {
    holder.world = fakeWorld({
      folders: [{ name: 'Serving', nameKey: 'serving' }],
      folderWriteError: new Error('connection refused'),
    })
    const result = await deleteTagFolderAction(
      null,
      formWith({ id: folderId(holder.world), confirm: '1' }),
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect('code' in result.error).toBe(false)
    if ('code' in result.error) return
    expect(result.error.server).toBe(TAG_FOLDER_DB_REFUSAL)
    expect(holder.world!.folders[0]?.deletedAt).toBeUndefined()
  })
})

describe('matrix row "Assembly unseeded" — the resolver\'s AssemblyError becomes a named refusal on EVERY action', () => {
  // The people actions.test.ts precedent, across all six: an unseeded Assembly
  // must turn tag writes into RESOLVED named refusals — err({ assembly })
  // carrying the seed command — never REJECTED actions (the module's "promise
  // RESOLVES" contract), never rows, never audit, never revalidate. The form
  // payloads pass the zod gates, so the resolver is the FIRST failure point.
  const SEED_MESSAGE =
    'ASSEMBLY_ID "X" does not match any assembly in the "assemblies" collection — seed one with `pnpm seed:assembly --name <name> --code <CODE>` (the code must match ^[A-Z0-9-]{3,20}$), or fix ASSEMBLY_ID in .env.local.'

  const ANY_TAG_ID = '507f1f77bcf86cd799439041'
  const ANY_FOLDER_ID = '507f1f77bcf86cd799439042'

  const cases: ReadonlyArray<{ label: string; invoke: () => Promise<TagActionResult> }> = [
    {
      label: 'createTagAction',
      invoke: () => createTagAction(null, formWith({ name: 'Prayer chain', color: 'gold' })),
    },
    {
      label: 'updateTagAction',
      invoke: () =>
        updateTagAction(null, formWith({ id: ANY_TAG_ID, name: 'Member', color: 'gold' })),
    },
    {
      label: 'deleteTagAction',
      invoke: () => deleteTagAction(null, formWith({ id: ANY_TAG_ID, confirm: '1' })),
    },
    {
      label: 'createTagFolderAction',
      invoke: () => createTagFolderAction(null, formWith({ name: 'Serving' })),
    },
    {
      label: 'renameTagFolderAction',
      invoke: () =>
        renameTagFolderAction(null, formWith({ id: ANY_FOLDER_ID, name: 'Welfare' })),
    },
    {
      label: 'deleteTagFolderAction',
      invoke: () => deleteTagFolderAction(null, formWith({ id: ANY_FOLDER_ID, confirm: '1' })),
    },
  ]

  for (const { label, invoke } of cases) {
    it(`${label} resolves err({ assembly }) carrying the seed command — no rows, no audit, no revalidate`, async () => {
      holder.resolveAssemblyContext.mockRejectedValue(new AssemblyError(SEED_MESSAGE))
      const result = await invoke()
      expect(result.ok).toBe(false)
      if (result.ok) return
      expect('code' in result.error).toBe(false)
      if ('code' in result.error) return
      expect(result.error.assembly).toContain('pnpm seed:assembly')
      expect(holder.world!.tags).toHaveLength(0)
      expect(holder.world!.folders).toHaveLength(0)
      expect(holder.world!.auditRows).toHaveLength(0)
      expect(holder.revalidatePath).not.toHaveBeenCalled()
    })
  }
})

describe('the liveness gate — missing-or-deleted rows refuse, never "succeed"', () => {
  // The factory's {_id, assemblyId} filter matches soft-deleted rows too:
  // without the read-first gate, a second confirmed delete re-stamps deletedAt
  // and commits a duplicate audit row, and updating a deleted tag "succeeds".
  it('a SECOND confirmed tag delete refuses: no re-stamp, no second audit row', async () => {
    holder.world = fakeWorld({ tags: [{ name: 'Member', nameKey: 'member' }] })
    const first = await deleteTagAction(null, formWith({ id: tagId(holder.world), confirm: '1' }))
    expect(first.ok).toBe(true)
    const stampedAt = holder.world!.tags[0]?.deletedAt
    expect(typeof stampedAt).toBe('string')

    const second = await deleteTagAction(null, formWith({ id: tagId(holder.world), confirm: '1' }))
    expect(second.ok).toBe(false)
    if (second.ok) return
    expect(second.error).toEqual({ server: TAG_NOT_FOUND_REFUSAL })
    // The stamp is untouched and exactly ONE tag.delete audit row exists.
    expect(holder.world!.tags[0]?.deletedAt).toBe(stampedAt)
    expect(
      holder.world!.auditRows.filter((row) => row['action'] === 'tag.delete'),
    ).toHaveLength(1)
    expect(holder.world!.auditRows).toHaveLength(1)
  })

  it('updating a DELETED tag refuses — the scoped filter would otherwise match it', async () => {
    holder.world = fakeWorld({
      tags: [{ name: 'Member', nameKey: 'member', deletedAt: '2026-12-01T00:00:00.000Z' }],
    })
    const result = await updateTagAction(
      null,
      formWith({ id: tagId(holder.world), name: 'Members', color: 'danger' }),
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error).toEqual({ server: TAG_NOT_FOUND_REFUSAL })
    expect(holder.world!.tags[0]?.name).toBe('Member')
    expect(holder.world!.auditRows).toHaveLength(0)
    expect(holder.revalidatePath).not.toHaveBeenCalled()
  })

  it('deleting a tag that never existed refuses named — no audit row', async () => {
    holder.world = fakeWorld()
    const result = await deleteTagAction(
      null,
      formWith({ id: '507f1f77bcf86cd799439049', confirm: '1' }),
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error).toEqual({ server: TAG_NOT_FOUND_REFUSAL })
    expect(holder.world!.auditRows).toHaveLength(0)
  })

  it('a SECOND confirmed folder delete refuses — named, no second audit row', async () => {
    holder.world = fakeWorld({ folders: [{ name: 'Serving', nameKey: 'serving' }] })
    const first = await deleteTagFolderAction(
      null,
      formWith({ id: folderId(holder.world), confirm: '1' }),
    )
    expect(first.ok).toBe(true)
    const stampedAt = holder.world!.folders[0]?.deletedAt

    const second = await deleteTagFolderAction(
      null,
      formWith({ id: folderId(holder.world), confirm: '1' }),
    )
    expect(second.ok).toBe(false)
    if (second.ok) return
    expect(second.error).toEqual({ server: TAG_FOLDER_NOT_FOUND_REFUSAL })
    expect(holder.world!.folders[0]?.deletedAt).toBe(stampedAt)
    expect(
      holder.world!.auditRows.filter((row) => row['action'] === 'tagFolder.delete'),
    ).toHaveLength(1)
    expect(holder.world!.auditRows).toHaveLength(1)
  })
})

describe("the edit overlay's folderId — resolved, never silent, never dangling", () => {
  const FOLDER = '507f1f77bcf86cd799439021'
  const DELETED_FOLDER = '507f1f77bcf86cd799439051'
  const MISSING_FOLDER = '507f1f77bcf86cd799439052'

  it('a LIVE folder id rides the update (the folder select\'s happy branch)', async () => {
    holder.world = fakeWorld({
      folders: [{ name: 'Serving', nameKey: 'serving', id: FOLDER }],
      tags: [{ name: 'Member', nameKey: 'member' }],
    })
    const result = await updateTagAction(
      null,
      formWith({ id: tagId(holder.world), name: 'Member', color: 'gold', folderId: FOLDER }),
    )
    expect(result.ok).toBe(true)
    // The stored document carries the folder's ObjectId (the fake's updateOne
    // applies $set) — collapsing the branch to always-null would fail HERE.
    expect(holder.world!.tags[0]?.folderId?.toHexString()).toBe(FOLDER)
  })

  it('a malformed non-empty folderId is a FIELD refusal — never a silent null', async () => {
    holder.world = fakeWorld({ tags: [{ name: 'Member', nameKey: 'member' }] })
    const result = await updateTagAction(
      null,
      formWith({ id: tagId(holder.world), name: 'Member', color: 'gold', folderId: 'nope' }),
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error).toEqual({ folderId: TAG_FOLDER_ID_INVALID_REFUSAL })
    expect(holder.world!.tags[0]?.folderId).toBeUndefined()
    expect(holder.world!.auditRows).toHaveLength(0)
    expect(holder.revalidatePath).not.toHaveBeenCalled()
  })

  it('a folderId resolving to no LIVE folder (deleted / missing / foreign) is a FIELD refusal', async () => {
    holder.world = fakeWorld({
      folders: [
        {
          name: 'Gone',
          nameKey: 'gone',
          id: DELETED_FOLDER,
          deletedAt: '2026-12-01T00:00:00.000Z',
        },
      ],
      tags: [{ name: 'Member', nameKey: 'member' }],
    })
    // The soft-deleted folder's id:
    const deleted = await updateTagAction(
      null,
      formWith({ id: tagId(holder.world), name: 'Member', color: 'gold', folderId: DELETED_FOLDER }),
    )
    expect(deleted.ok).toBe(false)
    if (deleted.ok) return
    expect(deleted.error).toEqual({ folderId: TAG_FOLDER_ID_UNRESOLVED_REFUSAL })
    // An id existing nowhere (the factory scopes by Assembly — a foreign id
    // is indistinguishable from a missing one):
    const missing = await updateTagAction(
      null,
      formWith({ id: tagId(holder.world), name: 'Member', color: 'gold', folderId: MISSING_FOLDER }),
    )
    expect(missing.ok).toBe(false)
    if (missing.ok) return
    expect(missing.error).toEqual({ folderId: TAG_FOLDER_ID_UNRESOLVED_REFUSAL })
    expect(holder.world!.tags[0]?.folderId).toBeUndefined()
    expect(holder.world!.auditRows).toHaveLength(0)
  })
})

describe('the E11000 race backstop — a raced collision resolves the SAME named refusal', () => {
  // The pre-checks (findTagByNameKey / findTagFolderByNameKey) catch the
  // common collision; the partial unique index's E11000 is the RACE's
  // backstop. The knobs throw the duplicate-key-shaped error against an EMPTY
  // store (the pre-checks pass — the race), proving the isDuplicateKeyError
  // branches are reachable: dropping them would degrade a raced collision to
  // the generic DB message with every other test green (the households twin
  // precedent: people/actions.test.ts).
  it('a raced tag INSERT resolves the named collision refusal — no row, no audit', async () => {
    holder.world = fakeWorld({ tagInsertError: duplicateKeyError() })
    const result = await createTagAction(null, formWith({ name: 'Prayer chain', color: 'gold' }))
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error).toEqual({ name: tagNameTakenRefusal('Prayer chain') })
    expect(holder.world!.tags).toHaveLength(0)
    expect(holder.world!.auditRows).toHaveLength(0)
    expect(holder.revalidatePath).not.toHaveBeenCalled()
  })

  it('a raced tag UPDATE (rename race) resolves the named collision refusal', async () => {
    holder.world = fakeWorld({
      tags: [{ name: 'Member', nameKey: 'member' }],
      tagUpdateError: duplicateKeyError(),
    })
    const result = await updateTagAction(
      null,
      formWith({ id: tagId(holder.world), name: 'Volunteer', color: 'gold' }),
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error).toEqual({ name: tagNameTakenRefusal('Volunteer') })
    // The row is untouched; the aborted transaction commits no audit row.
    expect(holder.world!.tags[0]?.nameKey).toBe('member')
    expect(holder.world!.auditRows).toHaveLength(0)
    expect(holder.revalidatePath).not.toHaveBeenCalled()
  })

  it('a raced folder INSERT resolves the named collision refusal', async () => {
    holder.world = fakeWorld({ folderWriteError: duplicateKeyError() })
    const result = await createTagFolderAction(null, formWith({ name: 'Serving' }))
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error).toEqual({ name: tagFolderNameTakenRefusal('Serving') })
    expect(holder.world!.folders).toHaveLength(0)
    expect(holder.world!.auditRows).toHaveLength(0)
    expect(holder.revalidatePath).not.toHaveBeenCalled()
  })

  it('a raced folder RENAME resolves the named collision refusal', async () => {
    holder.world = fakeWorld({
      folders: [{ name: 'Serving', nameKey: 'serving' }],
      folderWriteError: duplicateKeyError(),
    })
    const result = await renameTagFolderAction(
      null,
      formWith({ id: folderId(holder.world), name: 'Welfare' }),
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error).toEqual({ name: tagFolderNameTakenRefusal('Welfare') })
    expect(holder.world!.folders[0]?.name).toBe('Serving')
    expect(holder.world!.auditRows).toHaveLength(0)
    expect(holder.revalidatePath).not.toHaveBeenCalled()
  })
})
