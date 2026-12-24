// Story 2.1 matrix rows "Pagination" and "Exact duplicate" at the query
// layer, DB-free per the owner's standing decision: a fake client enforces
// the structural Assembly scope (documents match only on the filter's
// assemblyId), records every filter it receives and the createIndexes specs
// the story's ensure issued, and the page slice is read off one world. The
// live Atlas path is the spec's operator check.
import { ObjectId } from 'mongodb'
import { describe, expect, it } from 'vitest'
import type { AssemblyContext } from '@/core/assembly'
import { HOUSEHOLDS_INDEXES, PEOPLE_INDEXES } from './repository'
import { canonicalHouseholdName, type PersonStatus } from './schemas'
import {
  PEOPLE_PAGE_SIZE,
  countPeople,
  duplicateMatchMessage,
  directoryRangeText,
  findDuplicates,
  findHouseholdByNameKey,
  formatCount,
  formatDirectoryRange,
  formatJoinedMonYear,
  listPeoplePage,
  parsePageParam,
  personInitials,
  personSubline,
  tagMemberCounts,
} from './queries'

const ASSEMBLY_A = '507f1f77bcf86cd799439011'
const ASSEMBLY_B = '507f1f77bcf86cd799439012'

const CTX_A: AssemblyContext = {
  assemblyId: ASSEMBLY_A,
  code: 'QUERIES-A',
  name: 'Assembly A',
  level: 'assembly',
}
const CTX_B: AssemblyContext = {
  assemblyId: ASSEMBLY_B,
  code: 'QUERIES-B',
  name: 'Assembly B',
  level: 'assembly',
}

interface SeedPerson {
  assemblyId: string
  firstName: string
  lastName: string
  email?: string
  phone?: string
  status?: PersonStatus
  joinedAt: string
  /** Hex of the household this row belongs to (Story 2.2 join seeds). */
  householdId?: string
  /** Hexes of the tags this row carries (Story 2.3 counts seeds). */
  tagIds?: string[]
}

interface StoredPerson {
  _id: ObjectId
  assemblyId: ObjectId
  firstName: string
  lastName: string
  email?: string
  phone?: string
  status: PersonStatus
  joinedAt: string
  householdId?: ObjectId
  tagIds?: ObjectId[]
}

interface SeedHousehold {
  assemblyId: string
  name: string
  nameKey: string
  /** Fixed hex id (defaults to a fresh ObjectId) — lets person seeds point at it. */
  id?: string
}

interface StoredHousehold {
  _id: ObjectId
  assemblyId: ObjectId
  name: string
  nameKey: string
}

interface QueryFilters {
  assemblyId?: ObjectId
  email?: string
  phone?: string
}

interface HouseholdFilters {
  assemblyId?: ObjectId
  nameKey?: string
  _id?: { $in?: ObjectId[] }
}

interface FindOptions {
  sort?: Record<string, 1 | -1>
  skip?: number
  limit?: number
}

interface FakePeopleWorld {
  client: import('mongodb').MongoClient
  store: StoredPerson[]
  households: StoredHousehold[]
  filters: QueryFilters[]
  householdFilters: HouseholdFilters[]
  sorts: Array<Record<string, 1 | -1>>
  skips: number[]
  limits: Array<number | undefined>
  indexSpecs: unknown[]
  /** Every aggregate pipeline the story issued, in order (Story 2.3). */
  aggregates: unknown[][]
}

/**
 * The fake: `people` serves a per-world store; reads match ONLY on the
 * filter's assemblyId (+ the canonical contact fields when present) — the
 * structural scope the directory promises, proven at the query level. The
 * cursor records the sort/skip/limit it was handed and applies them on
 * toArray, the shape listPeoplePage rides. Story 2.2 adds the `households`
 * store on the same client (collection routed by name): the page join's
 * `{assemblyId, _id: {$in}}` lookup and the nameKey resolution both match on
 * the filter's assemblyId first, and every createIndexes spec (both stories'
 * ensures) is recorded in order.
 */
function fakePeopleWorld(
  seeds: SeedPerson[],
  knobs: { createIndexesError?: Error; households?: SeedHousehold[] } = {},
): FakePeopleWorld {
  const householdStore: StoredHousehold[] = (knobs.households ?? []).map((seed) => ({
    _id: seed.id === undefined ? new ObjectId() : new ObjectId(seed.id),
    assemblyId: new ObjectId(seed.assemblyId),
    name: seed.name,
    nameKey: seed.nameKey,
  }))
  const store: StoredPerson[] = seeds.map((seed) => ({
    _id: new ObjectId(),
    assemblyId: new ObjectId(seed.assemblyId),
    firstName: seed.firstName,
    lastName: seed.lastName,
    email: seed.email,
    phone: seed.phone,
    status: seed.status ?? 'visitor',
    joinedAt: seed.joinedAt,
    householdId: seed.householdId === undefined ? undefined : new ObjectId(seed.householdId),
    tagIds:
      seed.tagIds === undefined ? undefined : seed.tagIds.map((hex) => new ObjectId(hex)),
  }))
  const filters: QueryFilters[] = []
  const householdFilters: HouseholdFilters[] = []
  const sorts: Array<Record<string, 1 | -1>> = []
  const skips: number[] = []
  const limits: Array<number | undefined> = []
  const indexSpecs: unknown[] = []
  const aggregates: unknown[][] = []

  const matches = (doc: StoredPerson, filter: QueryFilters): boolean => {
    if (filter.assemblyId !== undefined && !doc.assemblyId.equals(filter.assemblyId)) {
      return false
    }
    if (filter.email !== undefined && doc.email !== filter.email) return false
    if (filter.phone !== undefined && doc.phone !== filter.phone) return false
    return true
  }

  const peopleCollection = {
    createIndexes: async (specs: unknown) => {
      indexSpecs.push(specs)
      // The ensure-failure knob (the audit.test.ts fakeMongo precedent): the
      // attempt is recorded, then the DDL refuses.
      if (knobs.createIndexesError !== undefined) {
        throw knobs.createIndexesError
      }
    },
    countDocuments: async (filter: QueryFilters) => {
      filters.push(filter)
      return store.filter((doc) => matches(doc, filter)).length
    },
    find: (filter: QueryFilters, options: FindOptions = {}) => ({
      toArray: async () => {
        filters.push(filter)
        sorts.push(options.sort ?? {})
        skips.push(options.skip ?? 0)
        limits.push(options.limit)
        let rows = store.filter((doc) => matches(doc, filter))
        const sortEntry = Object.entries(options.sort ?? {})[0]
        if (sortEntry !== undefined) {
          const [key, direction] = sortEntry
          rows = [...rows].sort((a, b) => {
            const left = a[key as keyof StoredPerson] as string
            const right = b[key as keyof StoredPerson] as string
            if (left === right) return 0
            const ascending = left < right ? -1 : 1
            return direction === -1 ? -ascending : ascending
          })
        }
        rows = rows.slice(options.skip ?? 0)
        if (options.limit !== undefined) rows = rows.slice(0, options.limit)
        return rows
      },
    }),
    // The Story 2.3 counts aggregation: emulates the pinned pipeline
    // ($match assemblyId → $unwind tagIds → $group _id:tagIds) over the
    // store, so tagMemberCounts reads a real shape off one world.
    aggregate: (pipeline: unknown[]) => {
      aggregates.push(pipeline)
      const match = (pipeline[0] as { $match?: { assemblyId?: ObjectId } } | undefined)?.$match
      return {
        toArray: async () => {
          const counts = new Map<string, number>()
          for (const doc of store) {
            if (match?.assemblyId !== undefined && !doc.assemblyId.equals(match.assemblyId)) {
              continue
            }
            for (const tagId of doc.tagIds ?? []) {
              const hex = tagId.toHexString()
              counts.set(hex, (counts.get(hex) ?? 0) + 1)
            }
          }
          return [...counts.entries()].map(([id, count]) => ({
            _id: new ObjectId(id),
            count,
          }))
        },
      }
    },
  }

  const householdsMatches = (doc: StoredHousehold, filter: HouseholdFilters): boolean => {
    if (filter.assemblyId !== undefined && !doc.assemblyId.equals(filter.assemblyId)) {
      return false
    }
    if (filter.nameKey !== undefined && doc.nameKey !== filter.nameKey) return false
    if (filter._id?.$in !== undefined && !filter._id.$in.some((id) => id.equals(doc._id))) {
      return false
    }
    return true
  }

  const householdsCollection = {
    createIndexes: async (specs: unknown) => {
      indexSpecs.push(specs)
      if (knobs.createIndexesError !== undefined) {
        throw knobs.createIndexesError
      }
    },
    find: (filter: HouseholdFilters) => ({
      toArray: async () => {
        householdFilters.push(filter)
        return householdStore.filter((doc) => householdsMatches(doc, filter))
      },
    }),
    findOne: async (filter: HouseholdFilters) =>
      householdStore.find((doc) => householdsMatches(doc, filter)) ?? null,
  }

  const client = {
    db: () => ({
      collection: (name: string) =>
        name === 'households' ? householdsCollection : peopleCollection,
    }),
  } as unknown as import('mongodb').MongoClient

  return {
    client,
    store,
    households: householdStore,
    filters,
    householdFilters,
    sorts,
    skips,
    limits,
    indexSpecs,
    aggregates,
  }
}

function joinedAtDaysAgo(days: number): string {
  return new Date(Date.UTC(2026, 0, 28) - days * 86_400_000).toISOString()
}

describe('pure math — formatCount (the locale-ban-safe thousands separator)', () => {
  it('groups by three from the right, no locale methods', () => {
    expect(formatCount(0)).toBe('0')
    expect(formatCount(7)).toBe('7')
    expect(formatCount(25)).toBe('25')
    expect(formatCount(999)).toBe('999')
    expect(formatCount(1000)).toBe('1,000')
    expect(formatCount(2384)).toBe('2,384')
    expect(formatCount(5000)).toBe('5,000')
    expect(formatCount(12384)).toBe('12,384')
    expect(formatCount(1000000)).toBe('1,000,000')
  })
})

describe('pure math — the range pattern (en dash, "1–N of T")', () => {
  it('joins the slice positions with U+2013 and the total', () => {
    const text = formatDirectoryRange({ from: 1, to: 25 }, 2384)
    expect(text).toBe('1–25 of 2,384')
    // The separator is the en dash, pinned by codepoint — a hyphen drift is
    // the exact failure the handoff's pattern forbids.
    expect([...text][1]?.codePointAt(0)).toBe(0x2013)
  })

  it('directoryRangeText is honest in all three shapes', () => {
    expect(directoryRangeText({ total: 2384, page: 1, pageCount: 96, range: { from: 1, to: 25 } })).toBe(
      '1–25 of 2,384',
    )
    expect(directoryRangeText({ total: 0, page: 1, pageCount: 1, range: null })).toBe('0 of 0')
    expect(directoryRangeText({ total: 50, page: 4, pageCount: 2, range: null })).toBe('Page 4 of 2')
  })
})

describe('pure math — parsePageParam', () => {
  it('normalizes garbage to page 1 and keeps valid integers', () => {
    expect(parsePageParam(undefined)).toBe(1)
    expect(parsePageParam('')).toBe(1)
    expect(parsePageParam('3')).toBe(3)
    expect(parsePageParam('0')).toBe(1)
    expect(parsePageParam('-2')).toBe(1)
    expect(parsePageParam('abc')).toBe(1)
    expect(parsePageParam('2.5')).toBe(1)
    expect(parsePageParam(['2'])).toBe(2)
  })
})

describe('pure helpers — the row subline and the avatar initials', () => {
  it('the subline formula is "<Status label> · Joined <Mon YYYY>" (+ household appended)', () => {
    expect(personSubline('member', '2019-03-14T00:00:00.000Z')).toBe('Member · Joined Mar 2019')
    expect(personSubline('visitor', '2026-12-01T00:00:00.000Z')).toBe(
      'New Visitor · Joined Dec 2026',
    )
    expect(personSubline('inactive', '2026-06-14T00:00:00.000Z')).toBe('Inactive · Joined Jun 2026')
    // Story 2.2: the household APPENDS after the frozen status-first copy
    // (UJ-1's disambiguation); prepending would break the handoff's visible
    // "Member · Joined …" line.
    expect(personSubline('member', '2019-03-14T00:00:00.000Z', 'Mensah Family')).toBe(
      'Member · Joined Mar 2019 · Mensah Family',
    )
    // Absence (undefined AND empty string) keeps 2.1's formula untouched.
    expect(personSubline('member', '2019-03-14T00:00:00.000Z', '')).toBe(
      'Member · Joined Mar 2019',
    )
    expect(personSubline('visitor', '2026-12-01T00:00:00.000Z', undefined)).toBe(
      'New Visitor · Joined Dec 2026',
    )
  })

  it('an unparseable joinedAt renders "—" rather than a wrong month', () => {
    expect(formatJoinedMonYear('not-a-date')).toBe('—')
  })

  it('initials reuse the shell avatar helper (first + last token)', () => {
    expect(personInitials('Akosua', 'Mensah')).toBe('AM')
    expect(personInitials('Grace', 'Osei-Mensah')).toBe('GO')
    expect(personInitials('Ama', '')).toBe('A')
  })
})

describe('matrix row "Pagination" — listPeoplePage', () => {
  const sixty = (assemblyId: string): SeedPerson[] =>
    Array.from({ length: 60 }, (_, index) => ({
      assemblyId,
      firstName: `Person${index}`,
      lastName: 'Register',
      status: 'member',
      joinedAt: joinedAtDaysAgo(index),
    }))

  it('page 1: 25 rows newest-first, total + pageCount + range honest', async () => {
    const world = fakePeopleWorld([...sixty(ASSEMBLY_A)])
    const view = await listPeoplePage(CTX_A, { client: world.client })
    expect(view.total).toBe(60)
    expect(view.page).toBe(1)
    expect(view.pageCount).toBe(3)
    expect(view.rows).toHaveLength(PEOPLE_PAGE_SIZE)
    expect(view.range).toEqual({ from: 1, to: 25 })
    // joinedAt-descending: the newest entrant leads the register.
    expect(view.rows[0]!.joinedAt).toBe(joinedAtDaysAgo(0))
    expect(view.rows[0]!.firstName).toBe('Person0')
    expect(view.rows[24]!.firstName).toBe('Person24')
    // The page query's sort/skip/limit are the pinned shape.
    expect(world.sorts).toEqual([{ joinedAt: -1 }])
    expect(world.skips).toEqual([0])
    expect(world.limits).toEqual([25])
  })

  it('the last page shows the remainder with its true range', async () => {
    const world = fakePeopleWorld([...sixty(ASSEMBLY_A)])
    const view = await listPeoplePage(CTX_A, { page: 3, client: world.client })
    expect(view.rows).toHaveLength(10)
    expect(view.range).toEqual({ from: 51, to: 60 })
    expect(world.skips).toEqual([50])
  })

  it('an out-of-range page is an empty slice with a null range — no crash', async () => {
    const world = fakePeopleWorld([...sixty(ASSEMBLY_A)])
    const view = await listPeoplePage(CTX_A, { page: 4, client: world.client })
    expect(view.rows).toEqual([])
    expect(view.range).toBeNull()
    expect(view.total).toBe(60)
    expect(view.pageCount).toBe(3)
  })

  it('an empty directory is one honest page', async () => {
    const world = fakePeopleWorld([])
    const view = await listPeoplePage(CTX_A, { client: world.client })
    expect(view).toEqual({ rows: [], total: 0, page: 1, pageCount: 1, range: null })
  })

  it('a page below 1 normalizes to page 1', async () => {
    const world = fakePeopleWorld([...sixty(ASSEMBLY_A)])
    const view = await listPeoplePage(CTX_A, { page: 0, client: world.client })
    expect(view.page).toBe(1)
    expect(view.range).toEqual({ from: 1, to: 25 })
  })

  it("the scope is in the query: another Assembly's people never appear", async () => {
    const world = fakePeopleWorld([...sixty(ASSEMBLY_A), ...sixty(ASSEMBLY_B)])
    const view = await listPeoplePage(CTX_A, { client: world.client })
    expect(view.total).toBe(60)
    // Every captured read filter carried A's scope — B's records were never
    // candidates, so the total counts A alone.
    expect(world.filters.length).toBeGreaterThan(0)
    for (const filter of world.filters) {
      expect(filter.assemblyId?.toHexString()).toBe(ASSEMBLY_A)
    }
  })

  it('the story owns its ensure: PEOPLE_INDEXES, assemblyId first everywhere', async () => {
    const world = fakePeopleWorld([...sixty(ASSEMBLY_A)])
    await listPeoplePage(CTX_A, { client: world.client })
    // The factory ensures nothing — the story's once-wrapper ran the DDL
    // exactly once, with exactly the declared specs.
    expect(world.indexSpecs).toEqual([PEOPLE_INDEXES])
    for (const spec of PEOPLE_INDEXES) {
      expect(Object.keys(spec.key)[0]).toBe('assemblyId')
    }
    // The directory filter is exactly the assembly scope; the sort is the
    // pinned default (2.4 owns sort/filter expansion).
    const directoryFilter = world.filters.find(
      (filter) => filter.email === undefined && filter.phone === undefined,
    )
    expect(Object.keys(directoryFilter ?? {})).toEqual(['assemblyId'])
  })

  it('ids leave the module stringified (AD-13)', async () => {
    const world = fakePeopleWorld([...sixty(ASSEMBLY_A)])
    const view = await listPeoplePage(CTX_A, { client: world.client })
    for (const row of view.rows) {
      expect(row.id).toMatch(/^[0-9a-f]{24}$/)
    }
  })
})

describe('index ensure — once per client, failures dropped and re-issued (the audit.test.ts precedent)', () => {
  it('a second listPeoplePage on the same client does not re-ensure (M0 ops budget)', async () => {
    // Deleting the WeakMap would re-issue the DDL per read — this is the pin.
    const world = fakePeopleWorld([])
    await listPeoplePage(CTX_A, { client: world.client })
    await listPeoplePage(CTX_A, { client: world.client })
    expect(world.indexSpecs).toEqual([PEOPLE_INDEXES])
  })

  it('a failed ensure rejects the caller and the next call re-issues the DDL', async () => {
    const world = fakePeopleWorld([], {
      createIndexesError: new Error('index build refused'),
    })
    await expect(listPeoplePage(CTX_A, { client: world.client })).rejects.toThrowError(
      'index build refused',
    )
    // Nothing past the ensure ran — no directory read.
    expect(world.filters).toEqual([])
    // The memo dropped the failure: the fake's own error is permanent, so a
    // second call on the SAME client fails again — proving the retry path
    // re-issues the DDL rather than caching the rejection (deleting the
    // pending.catch drop would ship a permanently poisoned memo).
    await expect(listPeoplePage(CTX_A, { client: world.client })).rejects.toThrowError(
      'index build refused',
    )
    expect(world.indexSpecs).toHaveLength(2)
  })
})

describe('matrix row "Exact duplicate" — findDuplicates', () => {
  const AMA: SeedPerson = {
    assemblyId: ASSEMBLY_A,
    firstName: 'Ama',
    lastName: 'Mensah',
    email: 'ama@x.com',
    phone: '233240001122',
    status: 'member',
    joinedAt: joinedAtDaysAgo(10),
  }

  it('matches email case-insensitively (canonical equality)', async () => {
    const world = fakePeopleWorld([AMA])
    const matches = await findDuplicates(CTX_A, { email: '  AMA@X.COM ' }, { client: world.client })
    expect(matches).toHaveLength(1)
    expect(matches[0]!.matchedOn).toBe('email')
    expect(matches[0]!.person.firstName).toBe('Ama')
    expect(matches[0]!.person.id).toMatch(/^[0-9a-f]{24}$/)
  })

  it('matches phone normalized to digits (Ghana spellings collapse alike)', async () => {
    const world = fakePeopleWorld([AMA])
    const matches = await findDuplicates(
      CTX_A,
      { phone: '+233 24 000 1122' },
      { client: world.client },
    )
    expect(matches).toHaveLength(1)
    expect(matches[0]!.matchedOn).toBe('phone')
  })

  it('a record matching both contacts is reported once (email wins)', async () => {
    const world = fakePeopleWorld([AMA])
    const matches = await findDuplicates(
      CTX_A,
      { email: 'ama@x.com', phone: '233240001122' },
      { client: world.client },
    )
    expect(matches).toHaveLength(1)
    expect(matches[0]!.matchedOn).toBe('email')
  })

  it('absent contacts match nothing', async () => {
    const world = fakePeopleWorld([AMA])
    expect(await findDuplicates(CTX_A, {}, { client: world.client })).toEqual([])
  })

  it("the match is scoped: another Assembly's identical contact is not a duplicate", async () => {
    const world = fakePeopleWorld([{ ...AMA, assemblyId: ASSEMBLY_B }])
    expect(await findDuplicates(CTX_A, { email: 'ama@x.com' }, { client: world.client })).toEqual([])
  })

  it('the lookup filters are assemblyId-first exact-equality filters', async () => {
    const world = fakePeopleWorld([AMA])
    await findDuplicates(CTX_A, { email: 'ama@x.com' }, { client: world.client })
    const filter = world.filters[world.filters.length - 1]!
    expect(Object.keys(filter)).toEqual(['assemblyId', 'email'])
    expect(filter.assemblyId?.toHexString()).toBe(ASSEMBLY_A)
    expect(filter.email).toBe('ama@x.com')
  })
})

describe('matrix row "Directory join" — listPeoplePage household names (Story 2.2)', () => {
  const FAMILY = '507f1f77bcf86cd799439021'

  it('one indexed lookup maps the page\'s distinct householdIds; household-less rows keep no segment', async () => {
    const world = fakePeopleWorld(
      [
        {
          assemblyId: ASSEMBLY_A,
          firstName: 'Akosua',
          lastName: 'Mensah',
          status: 'member',
          joinedAt: joinedAtDaysAgo(10),
          householdId: FAMILY,
        },
        {
          assemblyId: ASSEMBLY_A,
          firstName: 'Kofi',
          lastName: 'Mensah',
          status: 'member',
          joinedAt: joinedAtDaysAgo(5),
          householdId: FAMILY,
        },
        {
          assemblyId: ASSEMBLY_A,
          firstName: 'Ama',
          lastName: 'Boateng',
          status: 'visitor',
          joinedAt: joinedAtDaysAgo(1),
        },
      ],
      {
        households: [
          { assemblyId: ASSEMBLY_A, name: 'Mensah Family', nameKey: 'mensah family', id: FAMILY },
        ],
      },
    )
    const view = await listPeoplePage(CTX_A, { client: world.client })
    const akosua = view.rows.find((row) => row.firstName === 'Akosua')
    const ama = view.rows.find((row) => row.firstName === 'Ama')
    expect(akosua?.householdName).toBe('Mensah Family')
    expect(view.rows.find((row) => row.firstName === 'Kofi')?.householdName).toBe('Mensah Family')
    // Household-less rows get no subline segment — the field stays absent.
    expect(ama?.householdName).toBeUndefined()
    // ONE households read for the page's DISTINCT ids (two rows, one family).
    expect(world.householdFilters).toHaveLength(1)
    expect(world.householdFilters[0]!._id?.$in).toHaveLength(1)
    expect(world.householdFilters[0]!.assemblyId?.toHexString()).toBe(ASSEMBLY_A)
    // The join reads through the households ensure (DDL outside transactions).
    expect(world.indexSpecs).toEqual([PEOPLE_INDEXES, HOUSEHOLDS_INDEXES])
  })

  it('a page with no households reads nothing — no households DDL, no find', async () => {
    const world = fakePeopleWorld([
      {
        assemblyId: ASSEMBLY_A,
        firstName: 'Ama',
        lastName: 'Mensah',
        status: 'member',
        joinedAt: joinedAtDaysAgo(10),
      },
    ])
    const view = await listPeoplePage(CTX_A, { client: world.client })
    expect(view.rows[0]!.householdName).toBeUndefined()
    expect(world.householdFilters).toEqual([])
    expect(world.indexSpecs).toEqual([PEOPLE_INDEXES])
  })

  it('the households ensure runs once per client across household-seeded pages (M0 ops budget)', async () => {
    // Deleting the households WeakMap would re-issue the households DDL on
    // EVERY read (per-read createIndexes churn), and a poisoned memo would
    // cache a failure — this pin is the households twin of the people one
    // above, with a household-seeded world so the join's ensure actually runs.
    const world = fakePeopleWorld(
      [
        {
          assemblyId: ASSEMBLY_A,
          firstName: 'Akosua',
          lastName: 'Mensah',
          status: 'member',
          joinedAt: joinedAtDaysAgo(10),
          householdId: FAMILY,
        },
      ],
      {
        households: [
          { assemblyId: ASSEMBLY_A, name: 'Mensah Family', nameKey: 'mensah family', id: FAMILY },
        ],
      },
    )
    await listPeoplePage(CTX_A, { client: world.client })
    await listPeoplePage(CTX_A, { client: world.client })
    // One people entry + exactly ONE households entry across two reads.
    expect(world.indexSpecs).toEqual([PEOPLE_INDEXES, HOUSEHOLDS_INDEXES])
  })
})

describe('households index shape — the unique backstop is literal (Story 2.2)', () => {
  it('HOUSEHOLDS_INDEXES pins the unique {assemblyId, nameKey} shape exactly', () => {
    // The wiring pins (.toBe(HOUSEHOLDS_INDEXES), toEqual([PEOPLE_INDEXES,
    // HOUSEHOLDS_INDEXES])) prove identity, not the flag: dropping
    // `unique: true` would fail nothing while the race invariant became
    // fiction. The literal shape is the pin.
    expect(HOUSEHOLDS_INDEXES).toEqual([
      { key: { assemblyId: 1, nameKey: 1 }, name: 'assembly_nameKey_unique', unique: true },
    ])
  })
})

describe('household resolution — findHouseholdByNameKey (Story 2.2)', () => {
  it('canonical key resolves the Assembly\'s household, case-insensitively', async () => {
    const world = fakePeopleWorld([], {
      households: [
        { assemblyId: ASSEMBLY_A, name: 'Mensah Family', nameKey: 'mensah family' },
      ],
    })
    const found = await findHouseholdByNameKey(
      CTX_A,
      canonicalHouseholdName('  MENSAH FAMILY '),
      { client: world.client },
    )
    expect(found?.name).toBe('Mensah Family')
    expect(found?.assemblyId.toHexString()).toBe(ASSEMBLY_A)
  })

  it("the lookup is scoped: another Assembly's household is not found, and a missing name is null", async () => {
    const world = fakePeopleWorld([], {
      households: [
        { assemblyId: ASSEMBLY_B, name: 'Asare Family', nameKey: 'asare family' },
      ],
    })
    expect(await findHouseholdByNameKey(CTX_A, 'asare family', { client: world.client })).toBeNull()
    expect(
      await findHouseholdByNameKey(CTX_B, canonicalHouseholdName('ASARE FAMILY'), {
        client: world.client,
      }),
    ).not.toBeNull()
  })
})

describe('matrix row "Live counts" — tagMemberCounts (Story 2.3)', () => {
  const TAG_A = '507f1f77bcf86cd799439041'
  const TAG_B = '507f1f77bcf86cd799439042'

  const world = (): FakePeopleWorld =>
    fakePeopleWorld([
      {
        assemblyId: ASSEMBLY_A,
        firstName: 'Ama',
        lastName: 'Mensah',
        status: 'member',
        joinedAt: '2026-01-10T00:00:00.000Z',
        tagIds: [TAG_A, TAG_B],
      },
      {
        assemblyId: ASSEMBLY_A,
        firstName: 'Kofi',
        lastName: 'Mensah',
        status: 'member',
        joinedAt: '2026-02-10T00:00:00.000Z',
        tagIds: [TAG_A],
      },
      {
        // Another Assembly's carry must never ride A's counts (scope in the
        // $match itself).
        assemblyId: ASSEMBLY_B,
        firstName: 'Esi',
        lastName: 'Asare',
        status: 'member',
        joinedAt: '2026-03-10T00:00:00.000Z',
        tagIds: [TAG_B],
      },
    ])

  it('ONE indexed aggregation maps tagId→count for the whole grid', async () => {
    const fake = world()
    const counts = await tagMemberCounts(CTX_A, { client: fake.client })
    expect(counts.get(TAG_A)).toBe(2)
    expect(counts.get(TAG_B)).toBe(1)
    expect(counts.size).toBe(2)
    // Exactly one aggregation, with the pinned pipeline shape — the
    // {assemblyId, tagIds} multikey index is what makes it roll-ready.
    expect(fake.aggregates).toHaveLength(1)
    expect(fake.aggregates[0]).toEqual([
      { $match: { assemblyId: new ObjectId(ASSEMBLY_A) } },
      { $unwind: '$tagIds' },
      { $group: { _id: '$tagIds', count: { $sum: 1 } } },
    ])
  })

  it('rows carry their tagIds stringified at the boundary (AD-13)', async () => {
    const fake = world()
    const view = await listPeoplePage(CTX_A, { client: fake.client })
    const ama = view.rows.find((row) => row.firstName === 'Ama')
    expect(ama?.tagIds).toEqual([TAG_A, TAG_B])
    for (const row of view.rows) {
      for (const tagId of row.tagIds) expect(tagId).toMatch(/^[0-9a-f]{24}$/)
    }
  })

  it('a tag-less directory aggregates to an empty map — no crash', async () => {
    const fake = fakePeopleWorld([
      {
        assemblyId: ASSEMBLY_A,
        firstName: 'Solo',
        lastName: 'Register',
        status: 'visitor',
        joinedAt: '2026-01-10T00:00:00.000Z',
      },
    ])
    const counts = await tagMemberCounts(CTX_A, { client: fake.client })
    expect(counts.size).toBe(0)
  })
})

describe('countPeople — the register size is Assembly-scoped (Story 2.3)', () => {
  // The /tags header subtitle's "M people": the fake's countDocuments
  // enforces the filter's assemblyId (structural scope, AD-4), so dropping
  // the filter in production would leak a cross-Assembly count here — the
  // tags page stubs the module, so this is the ONLY execution of countPeople
  // in the suite.
  it("counts ONLY the context Assembly's people", async () => {
    const fake = fakePeopleWorld([
      {
        assemblyId: ASSEMBLY_A,
        firstName: 'Ama',
        lastName: 'Mensah',
        status: 'member',
        joinedAt: '2026-01-10T00:00:00.000Z',
      },
      {
        assemblyId: ASSEMBLY_A,
        firstName: 'Kofi',
        lastName: 'Mensah',
        status: 'member',
        joinedAt: '2026-02-10T00:00:00.000Z',
      },
      {
        // Another Assembly's register must never ride A's count.
        assemblyId: ASSEMBLY_B,
        firstName: 'Esi',
        lastName: 'Asare',
        status: 'member',
        joinedAt: '2026-03-10T00:00:00.000Z',
      },
    ])
    expect(await countPeople(CTX_A, { client: fake.client })).toBe(2)
    expect(await countPeople(CTX_B, { client: fake.client })).toBe(1)
  })
})

describe('Story 2.3 index shape — the roll-ready tagIds grouping is literal', () => {
  it('PEOPLE_INDEXES carries {assemblyId, tagIds} assemblyId-first', () => {
    expect(PEOPLE_INDEXES).toContainEqual({
      key: { assemblyId: 1, tagIds: 1 },
      name: 'assembly_tagIds',
    })
  })
})

describe('the warn-not-block copy — duplicateMatchMessage', () => {
  it('names the matched record(s): name, status and the matched contact', async () => {
    const world = fakePeopleWorld([
      {
        assemblyId: ASSEMBLY_A,
        firstName: 'Ama',
        lastName: 'Mensah',
        email: 'ama@x.com',
        status: 'member',
        joinedAt: joinedAtDaysAgo(10),
      },
    ])
    const matches = await findDuplicates(CTX_A, { email: 'AMA@X.COM' }, { client: world.client })
    const message = duplicateMatchMessage(matches)
    expect(message).toContain('Ama Mensah')
    expect(message).toContain('Member')
    expect(message).toContain('ama@x.com')
    expect(message).toContain('Possible duplicate')
  })
})
