// Story 2.3 — the board's read surface pinned DB-free (the people queries.test
// fakeWorld pattern): a fake client routes `tags`/`tagFolders` by name, matches
// ONLY on the filter's assemblyId (+ the declared fields), records every filter
// and every createIndexes spec, and the listing/counts/summaries are read off
// one world. The live-Atlas path is the spec's operator check.
import { ObjectId } from 'mongodb'
import { describe, expect, it } from 'vitest'
import type { AssemblyContext } from '@/core/assembly'
import type { TagColor } from './schemas'
import { TAGS_INDEXES, TAG_FOLDERS_INDEXES } from './repository'
import {
  countLiveTagsInFolder,
  findTagByNameKey,
  findTagFolderByNameKey,
  listTagFolders,
  listTagSummaries,
  listTags,
} from './queries'

const ASSEMBLY_A = '507f1f77bcf86cd799439011'
const ASSEMBLY_B = '507f1f77bcf86cd799439012'

const CTX_A: AssemblyContext = {
  assemblyId: ASSEMBLY_A,
  code: 'TAGS-A',
  name: 'Assembly A',
  level: 'assembly',
}

interface SeedTag {
  assemblyId: string
  name: string
  nameKey: string
  color: TagColor
  folderId?: string
  /** Soft-deleted seed: the row carries deletedAt and must vanish at render. */
  deletedAt?: string
  id?: string
}

interface StoredTag {
  _id: ObjectId
  assemblyId: ObjectId
  name: string
  nameKey: string
  color: TagColor
  folderId?: ObjectId
  deletedAt?: string
}

interface SeedFolder {
  assemblyId: string
  name: string
  nameKey: string
  deletedAt?: string
  id?: string
}

interface StoredFolder {
  _id: ObjectId
  assemblyId: ObjectId
  name: string
  nameKey: string
  deletedAt?: string
}

interface TagFilters {
  assemblyId?: ObjectId
  nameKey?: string
  folderId?: ObjectId
  deletedAt?: { $exists: boolean }
}

interface FakeTagWorld {
  client: import('mongodb').MongoClient
  tags: StoredTag[]
  folders: StoredFolder[]
  tagFilters: TagFilters[]
  folderFilters: TagFilters[]
  sorts: Array<Record<string, 1 | -1>>
  indexSpecs: unknown[]
}

function fakeTagWorld(
  seeds: { tags?: SeedTag[]; folders?: SeedFolder[] } = {},
): FakeTagWorld {
  const tags: StoredTag[] = (seeds.tags ?? []).map((seed) => ({
    _id: seed.id === undefined ? new ObjectId() : new ObjectId(seed.id),
    assemblyId: new ObjectId(seed.assemblyId),
    name: seed.name,
    nameKey: seed.nameKey,
    color: seed.color,
    folderId: seed.folderId === undefined ? undefined : new ObjectId(seed.folderId),
    deletedAt: seed.deletedAt,
  }))
  const folders: StoredFolder[] = (seeds.folders ?? []).map((seed) => ({
    _id: seed.id === undefined ? new ObjectId() : new ObjectId(seed.id),
    assemblyId: new ObjectId(seed.assemblyId),
    name: seed.name,
    nameKey: seed.nameKey,
    deletedAt: seed.deletedAt,
  }))
  const tagFilters: TagFilters[] = []
  const folderFilters: TagFilters[] = []
  const sorts: Array<Record<string, 1 | -1>> = []
  const indexSpecs: unknown[] = []

  const matchesTag = (doc: StoredTag, filter: TagFilters): boolean => {
    if (filter.assemblyId !== undefined && !doc.assemblyId.equals(filter.assemblyId)) return false
    if (filter.nameKey !== undefined && doc.nameKey !== filter.nameKey) return false
    if (filter.folderId !== undefined && !doc.folderId?.equals(filter.folderId)) return false
    if (filter.deletedAt?.$exists === false && doc.deletedAt !== undefined) return false
    return true
  }

  const matchesFolder = (doc: StoredFolder, filter: TagFilters): boolean => {
    if (filter.assemblyId !== undefined && !doc.assemblyId.equals(filter.assemblyId)) return false
    if (filter.nameKey !== undefined && doc.nameKey !== filter.nameKey) return false
    if (filter.deletedAt?.$exists === false && doc.deletedAt !== undefined) return false
    return true
  }

  // Both collections sort by nameKey (the pinned board order); the sort is
  // applied off a Record view so the two stores share one implementation.
  const applySort = <T>(rows: T[], sort?: Record<string, 1 | -1>): T[] => {
    const entry = Object.entries(sort ?? {})[0]
    if (entry === undefined) return rows
    const [key, direction] = entry
    return [...rows].sort((left, right) => {
      const a = String((left as Record<string, unknown>)[key])
      const b = String((right as Record<string, unknown>)[key])
      if (a === b) return 0
      const ascending = a < b ? -1 : 1
      return direction === -1 ? -ascending : ascending
    })
  }

  const tagsCollection = {
    createIndexes: async (specs: unknown) => {
      indexSpecs.push(specs)
    },
    find: (filter: TagFilters, options: { sort?: Record<string, 1 | -1> } = {}) => ({
      toArray: async () => {
        tagFilters.push(filter)
        sorts.push(options.sort ?? {})
        return applySort(tags.filter((doc) => matchesTag(doc, filter)), options.sort)
      },
    }),
    findOne: async (filter: TagFilters) =>
      tags.find((doc) => matchesTag(doc, filter)) ?? null,
    countDocuments: async (filter: TagFilters) =>
      tags.filter((doc) => matchesTag(doc, filter)).length,
  }

  const foldersCollection = {
    createIndexes: async (specs: unknown) => {
      indexSpecs.push(specs)
    },
    find: (filter: TagFilters, options: { sort?: Record<string, 1 | -1> } = {}) => ({
      toArray: async () => {
        folderFilters.push(filter)
        sorts.push(options.sort ?? {})
        return applySort(folders.filter((doc) => matchesFolder(doc, filter)), options.sort)
      },
    }),
    findOne: async (filter: TagFilters) =>
      folders.find((doc) => matchesFolder(doc, filter)) ?? null,
  }

  const client = {
    db: () => ({
      // A typo'd collection name in production code must FAIL here, never
      // silently read the wrong store (the actions-test fake's posture).
      collection: (name: string) => {
        if (name === 'tags') return tagsCollection
        if (name === 'tagFolders') return foldersCollection
        throw new Error(`unexpected collection "${name}"`)
      },
    }),
  } as unknown as import('mongodb').MongoClient

  return { client, tags, folders, tagFilters, folderFilters, sorts, indexSpecs }
}

const FOLDER = '507f1f77bcf86cd799439021'

const WORLD_SEEDS = {
  folders: [
    { assemblyId: ASSEMBLY_A, name: 'Attendance', nameKey: 'attendance', id: FOLDER },
    { assemblyId: ASSEMBLY_A, name: 'Serving', nameKey: 'serving' },
    // A soft-deleted folder vanishes from the sidebar at render.
    {
      assemblyId: ASSEMBLY_A,
      name: 'Old Fold',
      nameKey: 'old fold',
      deletedAt: '2026-12-01T00:00:00.000Z',
    },
  ],
  tags: [
    {
      assemblyId: ASSEMBLY_A,
      name: 'Member',
      nameKey: 'member',
      color: 'indigo-700' as TagColor,
      folderId: FOLDER,
    },
    {
      assemblyId: ASSEMBLY_A,
      name: 'Volunteer',
      nameKey: 'volunteer',
      color: 'indigo-700' as TagColor,
      folderId: FOLDER,
    },
    {
      assemblyId: ASSEMBLY_A,
      name: 'Greeter',
      nameKey: 'greeter',
      color: 'gold' as TagColor,
    },
    {
      // Soft-deleted: absent from every live read, nameKey freed.
      assemblyId: ASSEMBLY_A,
      name: 'Old Tag',
      nameKey: 'old tag',
      color: 'danger' as TagColor,
      deletedAt: '2026-12-02T00:00:00.000Z',
    },
    {
      // Another Assembly's tag is never a candidate (scope in the query).
      assemblyId: ASSEMBLY_B,
      name: 'B Member',
      nameKey: 'b member',
      color: 'amber' as TagColor,
    },
  ],
}

describe('listTagFolders — sidebar rows with derived counts', () => {
  it('live folders nameKey-ascending with counts grouped from ONE live-tags read', async () => {
    const world = fakeTagWorld(WORLD_SEEDS)
    const rows = await listTagFolders(CTX_A, { client: world.client })
    expect(rows.map((row) => row.name)).toEqual(['Attendance', 'Serving'])
    expect(rows[0]?.tagCount).toBe(2)
    // A folder no live tag references reads 0, never a missing row.
    expect(rows[1]?.tagCount).toBe(0)
    // ONE tags read for the whole sidebar (the grouping rides it).
    expect(world.tagFilters).toHaveLength(1)
    expect(world.tagFilters[0]?.assemblyId?.toHexString()).toBe(ASSEMBLY_A)
    expect(world.tagFilters[0]?.deletedAt).toEqual({ $exists: false })
  })

  it('soft-deleted folders vanish; ids leave stringified (AD-13)', async () => {
    const world = fakeTagWorld(WORLD_SEEDS)
    const rows = await listTagFolders(CTX_A, { client: world.client })
    for (const row of rows) expect(row.id).toMatch(/^[0-9a-f]{24}$/)
    expect(rows.some((row) => row.name === 'Old Fold')).toBe(false)
  })
})

describe('listTags + listTagSummaries — the board cards and the chips/pills join', () => {
  it('live tags only, nameKey-ascending, folderId stringified or null', async () => {
    const world = fakeTagWorld(WORLD_SEEDS)
    const rows = await listTags(CTX_A, { client: world.client })
    expect(rows.map((row) => row.name)).toEqual(['Greeter', 'Member', 'Volunteer'])
    expect(rows.find((row) => row.name === 'Greeter')?.folderId).toBeNull()
    expect(rows.find((row) => row.name === 'Member')?.folderId).toBe(FOLDER)
    expect(rows.some((row) => row.name === 'Old Tag')).toBe(false)
    expect(rows.some((row) => row.name === 'B Member')).toBe(false)
    for (const row of rows) expect(row.id).toMatch(/^[0-9a-f]{24}$/)
  })

  it('the summaries carry exactly id + name + color for the chips/pills join', async () => {
    const world = fakeTagWorld(WORLD_SEEDS)
    const summaries = await listTagSummaries(CTX_A, { client: world.client })
    expect(summaries).toEqual([
      { id: expect.stringMatching(/^[0-9a-f]{24}$/), name: 'Greeter', color: 'gold' },
      {
        id: expect.stringMatching(/^[0-9a-f]{24}$/),
        name: 'Member',
        color: 'indigo-700',
      },
      {
        id: expect.stringMatching(/^[0-9a-f]{24}$/),
        name: 'Volunteer',
        color: 'indigo-700',
      },
    ])
  })

  it('an empty vocabulary lists nothing — the board\'s honest empty state', async () => {
    const world = fakeTagWorld()
    expect(await listTags(CTX_A, { client: world.client })).toEqual([])
    expect(await listTagSummaries(CTX_A, { client: world.client })).toEqual([])
    expect(await listTagFolders(CTX_A, { client: world.client })).toEqual([])
  })
})

describe('resolution reads — the actions\' collision + referenced gates', () => {
  it('findTagByNameKey resolves live tags by canonical key, scoped', async () => {
    // Exact equality on the canonical key — the action canonicalizes first
    // (canonicalTagName); the read itself never fuzzy-matches.
    const world = fakeTagWorld(WORLD_SEEDS)
    const found = await findTagByNameKey(CTX_A, 'member', { client: world.client })
    expect(found?.name).toBe('Member')
    expect(await findTagByNameKey(CTX_A, 'b member', { client: world.client })).toBeNull()
  })

  it('a soft-deleted tag\'s nameKey is FREE — the lookup never collides with it', async () => {
    const world = fakeTagWorld(WORLD_SEEDS)
    // "old tag" is soft-deleted in the seed: the live lookup misses it, so the
    // name is reusable (the partial unique index's intent, read-side proven).
    expect(await findTagByNameKey(CTX_A, 'old tag', { client: world.client })).toBeNull()
  })

  it('findTagFolderByNameKey resolves live folders only', async () => {
    const world = fakeTagWorld(WORLD_SEEDS)
    expect((await findTagFolderByNameKey(CTX_A, 'attendance', { client: world.client }))?.name).toBe(
      'Attendance',
    )
    expect(await findTagFolderByNameKey(CTX_A, 'old fold', { client: world.client })).toBeNull()
  })

  it('countLiveTagsInFolder counts live tags only — deleted references free the folder', async () => {
    const world = fakeTagWorld(WORLD_SEEDS)
    expect(await countLiveTagsInFolder(CTX_A, FOLDER, { client: world.client })).toBe(2)
    const empty = fakeTagWorld({
      tags: [
        {
          assemblyId: ASSEMBLY_A,
          name: 'Ghost',
          nameKey: 'ghost',
          color: 'gold',
          folderId: FOLDER,
          deletedAt: '2026-12-02T00:00:00.000Z',
        },
      ],
    })
    expect(await countLiveTagsInFolder(CTX_A, FOLDER, { client: empty.client })).toBe(0)
  })

  it('a malformed folder id raises the named RepositoryError, never a silent 0', async () => {
    const world = fakeTagWorld(WORLD_SEEDS)
    await expect(countLiveTagsInFolder(CTX_A, 'nope', { client: world.client })).rejects.toThrowError(
      /not a valid 24-hex ObjectId/,
    )
  })
})

describe('index shapes — the partial unique backstops are literal (Story 2.3)', () => {
  it('TAGS_INDEXES pins the partial unique {assemblyId, nameKey} + {assemblyId, folderId}', () => {
    // Identity/wiring pins prove identity, not the flags: dropping `unique` or
    // the partial filter would fail nothing while the name-freeing intent
    // became fiction. The literal shape is the pin.
    expect(TAGS_INDEXES).toEqual([
      {
        key: { assemblyId: 1, nameKey: 1 },
        name: 'assembly_nameKey_unique',
        unique: true,
        partialFilterExpression: { deletedAt: { $exists: false } },
      },
      { key: { assemblyId: 1, folderId: 1 }, name: 'assembly_folderId' },
    ])
  })

  it('TAG_FOLDERS_INDEXES pins the partial unique {assemblyId, nameKey}', () => {
    expect(TAG_FOLDERS_INDEXES).toEqual([
      {
        key: { assemblyId: 1, nameKey: 1 },
        name: 'assembly_nameKey_unique',
        unique: true,
        partialFilterExpression: { deletedAt: { $exists: false } },
      },
    ])
  })

  it('the story owns its ensures: both DDL specs, assemblyId first everywhere', async () => {
    const world = fakeTagWorld(WORLD_SEEDS)
    await listTagFolders(CTX_A, { client: world.client })
    expect(world.indexSpecs).toEqual([TAGS_INDEXES, TAG_FOLDERS_INDEXES])
    for (const spec of [...TAGS_INDEXES, ...TAG_FOLDERS_INDEXES]) {
      expect(Object.keys(spec.key)[0]).toBe('assemblyId')
    }
  })

  it('the ensure is once per client across reads (M0 ops budget)', async () => {
    const world = fakeTagWorld(WORLD_SEEDS)
    await listTags(CTX_A, { client: world.client })
    await listTagSummaries(CTX_A, { client: world.client })
    // Two live-tags reads on one client → the tags DDL exactly once.
    expect(world.indexSpecs).toEqual([TAGS_INDEXES])
  })
})
