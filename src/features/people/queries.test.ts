// Story 2.1 matrix rows "Pagination" and "Exact duplicate" at the query
// layer, DB-free per the owner's standing decision: a fake client enforces
// the structural Assembly scope (documents match only on the filter's
// assemblyId), records every filter it receives and the createIndexes specs
// the story's ensure issued, and the page slice is read off one world. The
// live Atlas path is the spec's operator check.
import { ObjectId } from 'mongodb'
import { describe, expect, it } from 'vitest'
import type { AssemblyContext } from '@/core/assembly'
import { HOUSEHOLDS_INDEXES, NOTES_INDEXES, PEOPLE_INDEXES } from './repository'
import { canonicalHouseholdName, type PersonStatus } from './schemas'
import {
  PEOPLE_PAGE_SIZE,
  buildDirectoryHref,
  buildPeopleFilter,
  countPeople,
  directoryRangeText,
  duplicateMatchMessage,
  escapeRegExp,
  findDuplicates,
  findHouseholdByNameKey,
  formatCount,
  formatDirectoryRange,
  formatJoinedMonYear,
  formatNoteTime,
  getPersonProfile,
  hasActiveDirectoryFilters,
  joinedAtWindow,
  listNotesForPerson,
  listPeoplePage,
  parseDirectoryFilters,
  parsePageParam,
  peopleBackHref,
  personInitials,
  personSubline,
  searchRegExp,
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

/** Story 2.6: a seeded notes row (the timeline's store). */
interface SeedNote {
  assemblyId: string
  personId: string
  body: string
  authorKind?: 'staff' | 'system'
  authorName?: string
  authorId?: string
  /** Fixed hex id (defaults to a fresh ObjectId). */
  id?: string
  createdAt: string
}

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

interface NoteFilters {
  assemblyId?: ObjectId
  personId?: ObjectId
}

/**
 * The notes cursor (Story 2.6): the chained .sort() the timeline's
 * createdAt:-1 read rides — the same teach-the-fake discipline as the people
 * cursor: an untaught method would TypeError, never pass silently.
 */
interface FakeNoteCursor {
  sort: (spec: Record<string, 1 | -1>) => FakeNoteCursor
  toArray: () => Promise<StoredNote[]>
}

interface QueryFilters {
  assemblyId?: ObjectId
  email?: string
  phone?: string
  // Story 2.4's expansion (buildPeopleFilter): the search $or, status
  // equality, tagIds ANY-of $in and the joinedAt window.
  $or?: Array<Record<string, unknown>>
  status?: string
  tagIds?: { $in?: ObjectId[] }
  joinedAt?: { $gte?: string; $lt?: string }
  // Story 2.5's profile read (getPersonProfile): the factory's findById
  // filter {_id, assemblyId} and the household-mates read's householdId.
  _id?: ObjectId
  householdId?: ObjectId
}

interface HouseholdFilters {
  assemblyId?: ObjectId
  nameKey?: string
  _id?: { $in?: ObjectId[] }
  /** Story 2.4's household-name branch: the escaped case-insensitive regex. */
  name?: RegExp
}

interface FindOptions {
  sort?: Record<string, 1 | -1>
  skip?: number
  limit?: number
}

/**
 * The chained cursor the fake's find() hands back (Story 2.5): the real
 * FindCursor's .sort() chain — the mates read's deterministic chip order
 * rides it. The teach-the-fake discipline (the aggregate pin's precedent):
 * an untaught cursor method would TypeError, never pass silently.
 */
interface FakeCursor {
  sort: (spec: Record<string, 1 | -1>) => FakeCursor
  toArray: () => Promise<StoredPerson[]>
}

interface FakePeopleWorld {
  client: import('mongodb').MongoClient
  store: StoredPerson[]
  households: StoredHousehold[]
  /** Story 2.6: the notes store (the timeline's rows). */
  notes: StoredNote[]
  filters: QueryFilters[]
  householdFilters: HouseholdFilters[]
  /** Story 2.6: every notes find filter + sort the timeline read issued. */
  noteFilters: NoteFilters[]
  noteSorts: Array<Record<string, 1 | -1>>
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
  knobs: { createIndexesError?: Error; households?: SeedHousehold[]; notes?: SeedNote[] } = {},
): FakePeopleWorld {
  const householdStore: StoredHousehold[] = (knobs.households ?? []).map((seed) => ({
    _id: seed.id === undefined ? new ObjectId() : new ObjectId(seed.id),
    assemblyId: new ObjectId(seed.assemblyId),
    name: seed.name,
    nameKey: seed.nameKey,
  }))
  // Story 2.6: the notes store on the SAME client (collection routed by
  // name — the explicit `notes` branch below; the default fall-through would
  // silently hit the people fake, the exact regression the spec's house rule
  // names).
  const notesStore: StoredNote[] = (knobs.notes ?? []).map((seed) => ({
    _id: seed.id === undefined ? new ObjectId() : new ObjectId(seed.id),
    assemblyId: new ObjectId(seed.assemblyId),
    personId: new ObjectId(seed.personId),
    body: seed.body,
    authorKind: seed.authorKind ?? 'staff',
    authorName: seed.authorName ?? 'Staff user',
    authorId: seed.authorId,
    createdAt: seed.createdAt,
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
  const noteFilters: NoteFilters[] = []
  const noteSorts: Array<Record<string, 1 | -1>> = []
  const sorts: Array<Record<string, 1 | -1>> = []
  const skips: number[] = []
  const limits: Array<number | undefined> = []
  const indexSpecs: unknown[] = []
  const aggregates: unknown[][] = []

  // Review hardening (2.3's actions-fake precedent: unknown collections
  // throw): the fake THROWS on filter keys it does not handle — a typo'd key
  // in buildPeopleFilter would otherwise match every document here and keep
  // its pins green while production silently dropped the dimension.
  const HANDLED_FILTER_KEYS = new Set([
    'assemblyId',
    'email',
    'phone',
    '$or',
    'status',
    'tagIds',
    'joinedAt',
    // Story 2.5's profile read: the factory's {_id, assemblyId} findOne and
    // the household-mates read's householdId equality.
    '_id',
    'householdId',
  ])
  const HANDLED_BRANCH_KEYS = new Set(['firstName', 'lastName', 'phone', 'householdId'])

  // Story 2.4: one $or branch — a regex condition tests the string field
  // literally (absent fields never match); the householdId branch tests the
  // $in membership. Mirrors buildPeopleFilter's branch shapes.
  const branchMatches = (doc: StoredPerson, branch: Record<string, unknown>): boolean => {
    for (const [key, condition] of Object.entries(branch)) {
      if (!HANDLED_BRANCH_KEYS.has(key)) {
        throw new Error(
          `fakePeopleWorld received an unhandled $or branch key "${key}" — teach the fake or fix buildPeopleFilter.`,
        )
      }
      if (condition instanceof RegExp) {
        const value = doc[key as 'firstName' | 'lastName' | 'phone']
        if (typeof value !== 'string' || !condition.test(value)) return false
        continue
      }
      if (key === 'householdId') {
        const ids = (condition as { $in?: ObjectId[] }).$in
        if (ids === undefined) {
          throw new Error(
            'fakePeopleWorld: the householdId branch only handles {$in} — teach the fake or fix buildPeopleFilter.',
          )
        }
        if (doc.householdId === undefined) return false
        if (!ids.some((id) => id.equals(doc.householdId))) return false
      }
    }
    return true
  }

  const matches = (doc: StoredPerson, filter: QueryFilters): boolean => {
    for (const key of Object.keys(filter)) {
      if (!HANDLED_FILTER_KEYS.has(key)) {
        throw new Error(
          `fakePeopleWorld received an unhandled people filter key "${key}" — teach the fake or fix buildPeopleFilter.`,
        )
      }
    }
    if (filter.assemblyId !== undefined && !doc.assemblyId.equals(filter.assemblyId)) {
      return false
    }
    // Story 2.5's profile read: the factory's {_id, assemblyId} scope and the
    // household-mates read's householdId equality (exact, like Mongo's).
    if (filter._id !== undefined && !doc._id.equals(filter._id)) return false
    if (filter.householdId !== undefined) {
      if (doc.householdId === undefined) return false
      if (!doc.householdId.equals(filter.householdId)) return false
    }
    if (filter.email !== undefined && doc.email !== filter.email) return false
    if (filter.phone !== undefined && doc.phone !== filter.phone) return false
    if (filter.$or !== undefined && !filter.$or.some((branch) => branchMatches(doc, branch))) {
      return false
    }
    if (filter.status !== undefined && doc.status !== filter.status) return false
    if (filter.tagIds?.$in !== undefined) {
      const wanted = filter.tagIds.$in
      const carried = doc.tagIds ?? []
      if (!carried.some((id) => wanted.some((w) => w.equals(id)))) return false
    }
    if (filter.joinedAt !== undefined) {
      // joinedAt is a UTC ISO instant — string comparison is the window.
      if (filter.joinedAt.$gte !== undefined && doc.joinedAt < filter.joinedAt.$gte) return false
      if (filter.joinedAt.$lt !== undefined && doc.joinedAt >= filter.joinedAt.$lt) return false
    }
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
    find: (filter: QueryFilters, options: FindOptions = {}): FakeCursor => {
      // Story 2.5: the chained .sort() (the mates read's deterministic chip
      // order) — the spec rides to toArray, which applies it; the options
      // form (listPeoplePage's sort/skip/limit) keeps working unchanged.
      let sort = options.sort
      const cursor: FakeCursor = {
        sort: (spec) => {
          sort = spec
          return cursor
        },
        toArray: async () => {
          filters.push(filter)
          sorts.push(sort ?? {})
          skips.push(options.skip ?? 0)
          limits.push(options.limit)
          let rows = store.filter((doc) => matches(doc, filter))
          // Multi-key comparator: every sort entry in order (the mates read
          // sorts {firstName: 1, lastName: 1}); the fields compared are
          // strings (joinedAt is a UTC ISO instant — string order is the
          // window's order, as before).
          const entries = Object.entries(sort ?? {})
          if (entries.length > 0) {
            rows = [...rows].sort((a, b) => {
              for (const [key, direction] of entries) {
                const left = a[key as keyof StoredPerson] as string
                const right = b[key as keyof StoredPerson] as string
                if (left === right) continue
                const ascending = left < right ? -1 : 1
                return direction === -1 ? -ascending : ascending
              }
              return 0
            })
          }
          rows = rows.slice(options.skip ?? 0)
          if (options.limit !== undefined) rows = rows.slice(0, options.limit)
          return rows
        },
      }
      return cursor
    },
    // Story 2.5's profile read: the scoped findOne rides the SAME matches()
    // discipline (unhandled filter keys throw, the honest-throw doctrine) and
    // records its filter like every other read, so the pins read the scope.
    findOne: async (filter: QueryFilters) => {
      filters.push(filter)
      return store.find((doc) => matches(doc, filter)) ?? null
    },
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
    // Story 2.4's household-name branch: the escaped case-insensitive regex.
    if (filter.name !== undefined && !filter.name.test(doc.name)) return false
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

  // Story 2.6: the notes collection — the timeline's ONE read shape
  // ({assemblyId, personId} sorted createdAt:-1). The honest-throw discipline
  // keeps: an unhandled filter key in listNotesForPerson would otherwise
  // match every stored note here and keep its pins green while production
  // silently dropped the scope.
  const HANDLED_NOTE_FILTER_KEYS = new Set(['assemblyId', 'personId'])
  const notesMatches = (doc: StoredNote, filter: NoteFilters): boolean => {
    for (const key of Object.keys(filter)) {
      if (!HANDLED_NOTE_FILTER_KEYS.has(key)) {
        throw new Error(
          `fakePeopleWorld received an unhandled notes filter key "${key}" — teach the fake or fix listNotesForPerson.`,
        )
      }
    }
    if (filter.assemblyId !== undefined && !doc.assemblyId.equals(filter.assemblyId)) {
      return false
    }
    if (filter.personId !== undefined && !doc.personId.equals(filter.personId)) return false
    return true
  }

  const notesCollection = {
    createIndexes: async (specs: unknown) => {
      indexSpecs.push(specs)
      if (knobs.createIndexesError !== undefined) {
        throw knobs.createIndexesError
      }
    },
    find: (filter: NoteFilters, options: FindOptions = {}): FakeNoteCursor => {
      let sort = options.sort
      const cursor: FakeNoteCursor = {
        sort: (spec) => {
          sort = spec
          return cursor
        },
        toArray: async () => {
          noteFilters.push(filter)
          noteSorts.push(sort ?? {})
          let rows = notesStore.filter((doc) => notesMatches(doc, filter))
          // Multi-key comparator over string fields (createdAt is a UTC iso
          // instant — string order is the newest-first order, the joinedAt
          // doctrine).
          const entries = Object.entries(sort ?? {})
          if (entries.length > 0) {
            rows = [...rows].sort((a, b) => {
              for (const [key, direction] of entries) {
                const left = a[key as keyof StoredNote] as string
                const right = b[key as keyof StoredNote] as string
                if (left === right) continue
                const ascending = left < right ? -1 : 1
                return direction === -1 ? -ascending : ascending
              }
              return 0
            })
          }
          rows = rows.slice(options.skip ?? 0)
          if (options.limit !== undefined) rows = rows.slice(0, options.limit)
          return rows
        },
      }
      return cursor
    },
  }

  const client = {
    db: () => ({
      collection: (name: string) =>
        name === 'households'
          ? householdsCollection
          : name === 'notes'
            ? notesCollection
            : peopleCollection,
    }),
  } as unknown as import('mongodb').MongoClient

  return {
    client,
    store,
    households: householdStore,
    notes: notesStore,
    filters,
    householdFilters,
    noteFilters,
    noteSorts,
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

// Story 2.4: the joinedAt windows are computed at REQUEST time (now), so the
// window tests seed relative to the real clock — the fixed-2026 helper above
// would fall outside every window the moment the clock moves past it.
function joinedAtDaysAgoNow(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString()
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
    // The UNFILTERED directory filter is still exactly the assembly scope…
    const directoryFilter = world.filters.find(
      (filter) => filter.email === undefined && filter.phone === undefined,
    )
    expect(Object.keys(directoryFilter ?? {})).toEqual(['assemblyId'])
    // …and Story 2.4 EXPANDS it per the active filters (the flip of this
    // pin): q, status, tagIds and joined each add their key, in the pinned
    // order, on BOTH the count and the find filter.
    const filtered = fakePeopleWorld([...sixty(ASSEMBLY_A)])
    await listPeoplePage(CTX_A, {
      filters: {
        q: 'person',
        status: 'member',
        tagIds: ['507f1f77bcf86cd799439041'],
        joined: '30d',
      },
      client: filtered.client,
    })
    const expanded = filtered.filters.find(
      (filter) => filter.email === undefined && filter.phone === undefined,
    )
    expect(Object.keys(expanded ?? {})).toEqual([
      'assemblyId',
      '$or',
      'status',
      'tagIds',
      'joinedAt',
    ])
    // The count filter and the find filter are the SAME object's shape.
    expect(filtered.filters[1]).toEqual(filtered.filters[0])
  })

  it('ids leave the module stringified (AD-13)', async () => {
    const world = fakePeopleWorld([...sixty(ASSEMBLY_A)])
    const view = await listPeoplePage(CTX_A, { client: world.client })
    for (const row of view.rows) {
      expect(row.id).toMatch(/^[0-9a-f]{24}$/)
    }
  })
})

describe('matrix rows — directory filters (Story 2.4)', () => {
  const TAG_A = '507f1f77bcf86cd799439041'
  const TAG_B = '507f1f77bcf86cd799439042'
  const HH_OFORI = '507f1f77bcf86cd799439051'

  it('name search: q narrows the rows; the filter is the escaped $or over name + phone', async () => {
    const world = fakePeopleWorld([
      {
        assemblyId: ASSEMBLY_A,
        firstName: 'Osei',
        lastName: 'Boateng',
        status: 'member',
        joinedAt: joinedAtDaysAgo(1),
      },
      {
        assemblyId: ASSEMBLY_A,
        firstName: 'Kwame',
        lastName: 'Osei-Mensah',
        status: 'member',
        joinedAt: joinedAtDaysAgo(2),
      },
      {
        assemblyId: ASSEMBLY_A,
        firstName: 'Ama',
        lastName: 'Mensah',
        status: 'member',
        joinedAt: joinedAtDaysAgo(3),
      },
    ])
    const view = await listPeoplePage(CTX_A, { filters: { q: 'osei' }, client: world.client })
    // joinedAt-descending: the newest Osei leads.
    expect(view.rows.map((row) => `${row.firstName} ${row.lastName}`)).toEqual([
      'Osei Boateng',
      'Kwame Osei-Mensah',
    ])
    expect(view.total).toBe(2)
    // The shared filter: assembly scope + the three-field $or (no household
    // branch — no household name carries "osei" here).
    const filter = world.filters[0]!
    expect(Object.keys(filter)).toEqual(['assemblyId', '$or'])
    expect(filter.$or).toHaveLength(3)
    expect(filter.$or![0]).toEqual({ firstName: new RegExp('osei', 'i') })
    expect(filter.$or![1]).toEqual({ lastName: new RegExp('osei', 'i') })
    expect(filter.$or![2]).toEqual({ phone: new RegExp('osei', 'i') })
    // ONE households read resolved the name branch (and found nothing).
    expect(world.householdFilters).toHaveLength(1)
    expect(world.householdFilters[0]!.name).toEqual(new RegExp('osei', 'i'))
    // The count filter and the find filter never desync.
    expect(world.filters[1]).toEqual(world.filters[0])
  })

  it('an unfiltered read never issues the households name query (no q → no branch)', async () => {
    const world = fakePeopleWorld([
      {
        assemblyId: ASSEMBLY_A,
        firstName: 'Ama',
        lastName: 'Mensah',
        status: 'member',
        joinedAt: joinedAtDaysAgo(1),
      },
    ])
    await listPeoplePage(CTX_A, { client: world.client })
    // No q → the household-name branch never runs; the row carries no
    // householdId, so the 2.2 join reads nothing either — the households
    // store stays untouched (listPeoplePage's "no q → no households read",
    // pinned: an unfiltered read leaves world.householdFilters empty).
    expect(world.householdFilters).toEqual([])
  })

  it('phone substring search: q=0244 rides the phone branch of the $or', async () => {
    const world = fakePeopleWorld([
      {
        assemblyId: ASSEMBLY_A,
        firstName: 'Ama',
        lastName: 'Boateng',
        // The canonical digits carry the searched substring "0244".
        phone: '0244123456',
        status: 'member',
        joinedAt: joinedAtDaysAgo(1),
      },
      {
        assemblyId: ASSEMBLY_A,
        firstName: 'Kofi',
        lastName: 'Asare',
        phone: '0551234567',
        status: 'member',
        joinedAt: joinedAtDaysAgo(2),
      },
    ])
    const view = await listPeoplePage(CTX_A, { filters: { q: '0244' }, client: world.client })
    expect(view.rows.map((row) => row.firstName)).toEqual(['Ama'])
  })

  it('household-name matches pull their members via the householdId $in branch', async () => {
    const world = fakePeopleWorld(
      [
        {
          assemblyId: ASSEMBLY_A,
          firstName: 'Kofi',
          lastName: 'Mensah',
          status: 'member',
          joinedAt: joinedAtDaysAgo(1),
          householdId: HH_OFORI,
        },
        {
          assemblyId: ASSEMBLY_A,
          firstName: 'Ama',
          lastName: 'Mensah',
          status: 'member',
          joinedAt: joinedAtDaysAgo(2),
        },
      ],
      {
        households: [
          { assemblyId: ASSEMBLY_A, name: 'Ofori Family', nameKey: 'ofori family', id: HH_OFORI },
        ],
      },
    )
    const view = await listPeoplePage(CTX_A, { filters: { q: 'ofor' }, client: world.client })
    // The member's own name does NOT carry "ofor" — only the household does.
    expect(view.rows.map((row) => row.firstName)).toEqual(['Kofi'])
    const filter = world.filters[0]!
    expect(filter.$or).toHaveLength(4)
    expect(filter.$or![3]).toEqual({ householdId: { $in: [new ObjectId(HH_OFORI)] } })
    // The 2.2 join still resolves the display name for the matched row.
    expect(view.rows[0]!.householdName).toBe('Ofori Family')
  })

  it('stacked filters intersect across dimensions; tags are ANY-of within theirs', async () => {
    const world = fakePeopleWorld([
      {
        assemblyId: ASSEMBLY_A,
        firstName: 'Osa',
        lastName: 'Mensah',
        status: 'member',
        joinedAt: joinedAtDaysAgoNow(10),
        tagIds: [TAG_A],
      },
      {
        assemblyId: ASSEMBLY_A,
        firstName: 'Osa',
        lastName: 'Boateng',
        status: 'member',
        joinedAt: joinedAtDaysAgoNow(10),
        tagIds: [TAG_B],
      },
      {
        // Fails the joined window (200d > 30d).
        assemblyId: ASSEMBLY_A,
        firstName: 'Osa',
        lastName: 'Asare',
        status: 'member',
        joinedAt: joinedAtDaysAgoNow(200),
        tagIds: [TAG_A],
      },
      {
        // Fails the status equality (visitor).
        assemblyId: ASSEMBLY_A,
        firstName: 'Osa',
        lastName: 'Dubois',
        status: 'visitor',
        joinedAt: joinedAtDaysAgoNow(10),
        tagIds: [TAG_A],
      },
    ])
    const filters = parseDirectoryFilters({
      status: 'member',
      tag: [TAG_A, TAG_B],
      joined: '30d',
      q: 'osa',
    })
    expect(filters).toEqual({ q: 'osa', status: 'member', tagIds: [TAG_A, TAG_B], joined: '30d' })
    const view = await listPeoplePage(CTX_A, { filters, client: world.client })
    // Mensah (tag A) AND Boateng (tag B) — ANY-of within Tags, AND across.
    expect(view.rows.map((row) => row.lastName)).toEqual(['Mensah', 'Boateng'])
    expect(view.total).toBe(2)
    const filter = world.filters[0]!
    expect(filter.status).toBe('member')
    expect(filter.tagIds?.$in).toHaveLength(2)
    expect(filter.joinedAt?.$gte).toBeDefined()
  })

  it('the joined window narrows the register (year opens Jan 1 this year)', async () => {
    const world = fakePeopleWorld([
      {
        assemblyId: ASSEMBLY_A,
        firstName: 'Fresh',
        lastName: 'Entrant',
        status: 'member',
        joinedAt: new Date().toISOString(),
      },
      {
        assemblyId: ASSEMBLY_A,
        firstName: 'Old',
        lastName: 'Register',
        status: 'member',
        joinedAt: '2000-01-01T00:00:00.000Z',
      },
    ])
    const view = await listPeoplePage(CTX_A, { filters: { joined: 'year' }, client: world.client })
    expect(view.rows.map((row) => row.firstName)).toEqual(['Fresh'])
  })

  it('garbage params default silently — unknown status/joined and invalid tags are ignored', () => {
    const filters = parseDirectoryFilters({
      status: 'zzz',
      joined: 'nonsense',
      tag: 'notanid',
      q: '\\',
    })
    // Only the literal escaped q survives; the rest fall to defaults.
    expect(filters).toEqual({ q: '\\' })
    expect(hasActiveDirectoryFilters(filters)).toBe(true)
    expect(hasActiveDirectoryFilters({})).toBe(false)
  })

  it('a crafted q=\\ renders as a literal escaped substring — no crash, no match', async () => {
    const world = fakePeopleWorld([
      {
        assemblyId: ASSEMBLY_A,
        firstName: 'Ann',
        lastName: 'Mensah',
        status: 'member',
        joinedAt: joinedAtDaysAgo(1),
      },
    ])
    const view = await listPeoplePage(CTX_A, { filters: { q: '\\' }, client: world.client })
    expect(view.total).toBe(0)
    expect(view.rows).toEqual([])
    // The regex source is escaped: a lone backslash is literal, not a fault.
    expect(searchRegExp('\\').source).toBe('\\\\')
  })

  it('regex metacharacters match literally — no wildcard semantics, no 500', async () => {
    const world = fakePeopleWorld([
      {
        assemblyId: ASSEMBLY_A,
        firstName: 'Ann',
        lastName: 'Mensah',
        status: 'member',
        joinedAt: joinedAtDaysAgo(1),
      },
      {
        assemblyId: ASSEMBLY_A,
        firstName: 'Bob',
        lastName: 'Asare',
        status: 'member',
        joinedAt: joinedAtDaysAgo(2),
      },
    ])
    // A wildcard pattern would match Ann; a literal substring matches nobody.
    const view = await listPeoplePage(CTX_A, { filters: { q: '.*(' }, client: world.client })
    expect(view.total).toBe(0)
    expect(escapeRegExp('.*(')).toBe('\\.\\*\\(')
    expect(searchRegExp('a|b')).toEqual(/a\|b/i)
  })

  it('the joined windows are UTC at request time — last-year is bounded both ends', () => {
    const now = new Date('2026-06-15T12:00:00.000Z')
    expect(joinedAtWindow('30d', now)).toEqual({
      $gte: new Date(now.getTime() - 30 * 86_400_000).toISOString(),
    })
    expect(joinedAtWindow('90d', now)).toEqual({
      $gte: new Date(now.getTime() - 90 * 86_400_000).toISOString(),
    })
    expect(joinedAtWindow('year', now)).toEqual({ $gte: '2026-01-01T00:00:00.000Z' })
    // "Last year" is the PREVIOUS calendar year: $gte its Jan 1 AND $lt this
    // year's Jan 1 — it never swallows this year's entrants.
    expect(joinedAtWindow('last-year', now)).toEqual({
      $gte: '2025-01-01T00:00:00.000Z',
      $lt: '2026-01-01T00:00:00.000Z',
    })
  })

  it('parseDirectoryFilters: q trims, repeated tag stacks canonical+deduped, arrays take first', () => {
    expect(parseDirectoryFilters({ q: '  osa  ' })).toEqual({ q: 'osa' })
    // Empty / whitespace-only q is absence, not a filter.
    expect(parseDirectoryFilters({ q: '' })).toEqual({})
    expect(parseDirectoryFilters({ q: '   ' })).toEqual({})
    expect(parseDirectoryFilters({ q: ['a', 'b'] })).toEqual({ q: 'a' })
    expect(parseDirectoryFilters({ status: ['member'] })).toEqual({ status: 'member' })
    // Unknown values are ignored, not coerced.
    expect(parseDirectoryFilters({ status: 'MEMBER' })).toEqual({})
    expect(parseDirectoryFilters({ joined: 'YEAR' })).toEqual({})
    // Repeated tag: garbage dropped, upper+lowercase of ONE id deduped,
    // survivors canonicalized in first-seen order.
    expect(
      parseDirectoryFilters({ tag: [TAG_A, 'bad', TAG_A.toUpperCase(), TAG_B] }),
    ).toEqual({ tagIds: [TAG_A, TAG_B] })
    expect(parseDirectoryFilters({ joined: 'last-year' })).toEqual({ joined: 'last-year' })
  })

  it('buildDirectoryHref: carries every active param, swaps only page, Clear is /people', () => {
    expect(buildDirectoryHref({})).toBe('/people')
    expect(buildDirectoryHref({ q: 'osa' })).toBe('/people?q=osa')
    expect(buildDirectoryHref({ q: 'osa', status: 'member' }, { page: 3 })).toBe(
      '/people?q=osa&status=member&page=3',
    )
    // Page 1 is the default — never in an href.
    expect(buildDirectoryHref({ q: 'osa' }, { page: 1 })).toBe('/people?q=osa')
    // Repeated tag params stack in order.
    expect(buildDirectoryHref({ tagIds: [TAG_A, TAG_B] })).toBe(
      `/people?tag=${TAG_A}&tag=${TAG_B}`,
    )
    // A patch value of undefined REMOVES the param (the toggles' clear arm).
    expect(buildDirectoryHref({ q: 'osa', status: 'member' }, { status: undefined })).toBe(
      '/people?q=osa',
    )
    // Values are encoded: q with spaces or & stays one param.
    expect(buildDirectoryHref({ q: 'a b&c' })).toBe('/people?q=a%20b%26c')
    // joined rides after the tags, page last.
    expect(buildDirectoryHref({ joined: '30d' }, { page: 2 })).toBe('/people?joined=30d&page=2')
  })

  it('buildPeopleFilter is pure — empty filters stay the assembly scope, garbage tags drop', () => {
    const assemblyId = new ObjectId(ASSEMBLY_A)
    expect(buildPeopleFilter(assemblyId, {})).toEqual({ assemblyId })
    expect(buildPeopleFilter(assemblyId, { tagIds: ['notanid'] })).toEqual({ assemblyId })
    const withHouseholds = buildPeopleFilter(assemblyId, { q: 'x' }, [new ObjectId(HH_OFORI)])
    expect(withHouseholds.$or).toHaveLength(4)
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

describe('person 360 — getPersonProfile (Story 2.5)', () => {
  const FAMILY = '507f1f77bcf86cd799439021'

  it('the scoped read is the factory\'s {_id, assemblyId} findOne; foreign and malformed ids are null', async () => {
    const world = fakePeopleWorld([
      {
        assemblyId: ASSEMBLY_A,
        firstName: 'Ama',
        lastName: 'Mensah',
        status: 'member',
        joinedAt: joinedAtDaysAgo(1),
      },
      {
        assemblyId: ASSEMBLY_B,
        firstName: 'Esi',
        lastName: 'Asare',
        status: 'member',
        joinedAt: joinedAtDaysAgo(1),
      },
    ])
    const ama = world.store[0]!
    const profile = await getPersonProfile(CTX_A, ama._id.toHexString(), { client: world.client })
    expect(profile?.person.id).toBe(ama._id.toHexString())
    expect(profile?.person.firstName).toBe('Ama')
    expect(profile?.householdMates).toEqual([])
    // The read's filter is EXACTLY the factory's shape — scope included.
    const filter = world.filters[world.filters.length - 1]!
    expect(Object.keys(filter)).toEqual(['_id', 'assemblyId'])
    // Another Assembly's id: the scope is in the query, so a plain not-found.
    expect(
      await getPersonProfile(CTX_B, ama._id.toHexString(), { client: world.client }),
    ).toBeNull()
    // Malformed / empty ids never reach the driver at all (no read recorded).
    const before = world.filters.length
    expect(await getPersonProfile(CTX_A, 'notanid', { client: world.client })).toBeNull()
    expect(await getPersonProfile(CTX_A, '', { client: world.client })).toBeNull()
    expect(world.filters).toHaveLength(before)
  })

  it('mates exclude self AND other Assemblies\' sharers, sort deterministically and stay name-only; a sole member falls back to the household chip', async () => {
    const world = fakePeopleWorld(
      [
        {
          assemblyId: ASSEMBLY_A,
          firstName: 'Kofi',
          lastName: 'Mensah',
          status: 'member',
          joinedAt: joinedAtDaysAgo(3),
          householdId: FAMILY,
        },
        // Seed order is NON-alphabetical (Samuel BEFORE Akosua): the
        // insertion-order result would lead with Samuel — the sorted pin
        // below proves the read's .sort({firstName, lastName}) applied (the
        // fake's natural order is insertion order; Mongo's is no contract).
        {
          assemblyId: ASSEMBLY_A,
          firstName: 'Samuel',
          lastName: 'Osei-Mensah',
          status: 'member',
          joinedAt: joinedAtDaysAgo(1),
          householdId: FAMILY,
        },
        {
          assemblyId: ASSEMBLY_A,
          firstName: 'Akosua',
          lastName: 'Mensah',
          status: 'member',
          joinedAt: joinedAtDaysAgo(2),
          householdId: FAMILY,
        },
        // A DIFFERENT Assembly's person carrying FAMILY's householdId: the
        // mates read's assemblyId scoping must keep them out of the chips
        // (a cross-Assembly doc sharing a householdId would otherwise
        // render as a household chip).
        {
          assemblyId: ASSEMBLY_B,
          firstName: 'Efua',
          lastName: 'Asare',
          status: 'member',
          joinedAt: joinedAtDaysAgo(1),
          householdId: FAMILY,
        },
      ],
      {
        households: [
          { assemblyId: ASSEMBLY_A, name: 'Mensah Family', nameKey: 'mensah family', id: FAMILY },
        ],
      },
    )
    const kofi = world.store[0]!
    const profile = await getPersonProfile(CTX_A, kofi._id.toHexString(), { client: world.client })
    expect(profile?.person.householdName).toBe('Mensah Family')
    // Mates EXCLUDE self, and the chips are name-only (the Recorded Decision:
    // the PNG's relationship/age suffixes would need data that exists
    // nowhere). Sorted firstName→lastName: Akosua leads despite Samuel's
    // earlier seed position — the sort's proof.
    expect(profile?.householdMates).toEqual([
      { id: world.store[2]!._id.toHexString(), name: 'Akosua Mensah' },
      { id: world.store[1]!._id.toHexString(), name: 'Samuel Osei-Mensah' },
    ])
    // The ASSEMBLY_B sharer's exclusion, asserted via the RESULT (the
    // Object.keys(filter) shape pin above holds only for a household-less
    // person: with a household, the mates find records LAST).
    expect(profile?.householdMates.map((mate) => mate.name)).not.toContain('Efua Asare')
    // A household with no OTHER member: the single household-name chip.
    const sole = fakePeopleWorld(
      [
        {
          assemblyId: ASSEMBLY_A,
          firstName: 'Solo',
          lastName: 'Mensah',
          status: 'member',
          joinedAt: joinedAtDaysAgo(1),
          householdId: FAMILY,
        },
      ],
      {
        households: [
          { assemblyId: ASSEMBLY_A, name: 'Mensah Family', nameKey: 'mensah family', id: FAMILY },
        ],
      },
    )
    const soleProfile = await getPersonProfile(
      CTX_A,
      sole.store[0]!._id.toHexString(),
      { client: sole.client },
    )
    expect(soleProfile?.householdMates).toEqual([{ id: FAMILY, name: 'Mensah Family' }])
    // No household at all → no chips, no household segment.
    const alone = fakePeopleWorld([
      {
        assemblyId: ASSEMBLY_A,
        firstName: 'Alone',
        lastName: 'Register',
        status: 'visitor',
        joinedAt: joinedAtDaysAgo(1),
      },
    ])
    const aloneProfile = await getPersonProfile(
      CTX_A,
      alone.store[0]!._id.toHexString(),
      { client: alone.client },
    )
    expect(aloneProfile?.householdMates).toEqual([])
    expect(aloneProfile?.person.householdName).toBeUndefined()
    // A household-less profile reads no households and no mates.
    expect(alone.householdFilters).toEqual([])
  })
})

describe('the back-href guard — peopleBackHref (Story 2.5 FR-8)', () => {
  it('a /people-prefixed relative href rides verbatim (filters + page intact)', () => {
    expect(peopleBackHref('/people')).toBe('/people')
    expect(peopleBackHref('/people?q=osa&page=2')).toBe('/people?q=osa&page=2')
    expect(peopleBackHref('/people?tag=507f1f77bcf86cd799439041')).toBe(
      '/people?tag=507f1f77bcf86cd799439041',
    )
  })

  it('crafted or foreign shapes fall back to /people (the open-redirect guard)', () => {
    expect(peopleBackHref('https://evil.example')).toBe('/people')
    expect(peopleBackHref('http://evil.example/people')).toBe('/people')
    expect(peopleBackHref('//evil.example')).toBe('/people')
    expect(peopleBackHref('/tags')).toBe('/people')
    expect(peopleBackHref('people')).toBe('/people')
    expect(peopleBackHref('')).toBe('/people')
    expect(peopleBackHref(undefined)).toBe('/people')
    // Arrays take the first value (the searchParams shape).
    expect(peopleBackHref(['/people?q=osa', '/people?q=other'])).toBe('/people?q=osa')
  })
})

describe('the notes timeline read — listNotesForPerson (Story 2.6)', () => {
  const PERSON = '507f1f77bcf86cd799439044'
  const OTHER_PERSON = '507f1f77bcf86cd799439045'

  it('newest-first: createdAt desc, and the sort spec is the pinned {createdAt: -1}', async () => {
    // Seed order is NON-chronological (the newest seeded LAST): the
    // insertion-order result would lead with "oldest" — the sorted pin below
    // proves the read's .sort({createdAt: -1}) applied (the fake's natural
    // order is insertion order; Mongo's is no contract).
    const world = fakePeopleWorld([], {
      notes: [
        { assemblyId: ASSEMBLY_A, personId: PERSON, body: 'oldest', createdAt: '2026-11-03T09:00:00.000Z' },
        { assemblyId: ASSEMBLY_A, personId: PERSON, body: 'newest', createdAt: '2026-11-12T09:00:00.000Z' },
        { assemblyId: ASSEMBLY_A, personId: PERSON, body: 'middle', createdAt: '2026-11-08T09:00:00.000Z' },
      ],
    })
    const notes = await listNotesForPerson(CTX_A, PERSON, { client: world.client })
    expect(notes.map((note) => note.body)).toEqual(['newest', 'middle', 'oldest'])
    expect(world.noteSorts).toEqual([{ createdAt: -1 }])
  })

  it('the scoped filter is assemblyId-first {assemblyId, personId}; foreign-Assembly and other-person notes never appear', async () => {
    const world = fakePeopleWorld([], {
      notes: [
        { assemblyId: ASSEMBLY_A, personId: PERSON, body: 'mine', createdAt: '2026-11-12T09:00:00.000Z' },
        { assemblyId: ASSEMBLY_B, personId: PERSON, body: 'foreign assembly', createdAt: '2026-11-13T09:00:00.000Z' },
        { assemblyId: ASSEMBLY_A, personId: OTHER_PERSON, body: 'other person', createdAt: '2026-11-14T09:00:00.000Z' },
      ],
    })
    const notes = await listNotesForPerson(CTX_A, PERSON, { client: world.client })
    expect(notes.map((note) => note.body)).toEqual(['mine'])
    // The scope is in the query itself: the filter's keys are exactly the
    // pinned pair, assemblyId first.
    const filter = world.noteFilters[0]!
    expect(Object.keys(filter)).toEqual(['assemblyId', 'personId'])
    expect(filter.assemblyId?.toHexString()).toBe(ASSEMBLY_A)
    expect(filter.personId?.toHexString()).toBe(PERSON)
  })

  it('a malformed personId yields an EMPTY timeline — no read, no throw (the honest-empty row)', async () => {
    const world = fakePeopleWorld([], {
      notes: [
        { assemblyId: ASSEMBLY_A, personId: PERSON, body: 'x', createdAt: '2026-11-12T09:00:00.000Z' },
      ],
    })
    expect(await listNotesForPerson(CTX_A, 'notanid', { client: world.client })).toEqual([])
    expect(await listNotesForPerson(CTX_A, '', { client: world.client })).toEqual([])
    // The malformed ids never reach the driver at all (no find recorded).
    expect(world.noteFilters).toEqual([])
  })

  it('zero notes → []; ids leave the module stringified (AD-13); the author rides denormalized', async () => {
    const world = fakePeopleWorld([], {
      notes: [
        {
          assemblyId: ASSEMBLY_A,
          personId: PERSON,
          body: 'Met re: baptism interest.',
          authorKind: 'staff',
          authorName: 'Pastor Awuah',
          authorId: '507f1f77bcf86cd799439033',
          createdAt: '2026-11-12T09:00:00.000Z',
        },
        {
          assemblyId: ASSEMBLY_A,
          personId: PERSON,
          body: 'system row',
          authorKind: 'system',
          createdAt: '2026-11-10T09:00:00.000Z',
        },
      ],
    })
    const notes = await listNotesForPerson(CTX_A, PERSON, { client: world.client })
    expect(notes).toHaveLength(2)
    for (const note of notes) {
      expect(note.id).toMatch(/^[0-9a-f]{24}$/)
      expect(note.personId).toBe(PERSON)
    }
    // The denormalized author rides the view (storage shape + render branch
    // pinned now; the write path arrives 7.8).
    expect(notes[0]).toMatchObject({ authorKind: 'staff', authorName: 'Pastor Awuah' })
    expect(notes[1]).toMatchObject({ authorKind: 'system', authorName: 'Staff user' })
    // A person with no notes reads an empty timeline.
    const empty = fakePeopleWorld([], {
      notes: [
        { assemblyId: ASSEMBLY_A, personId: PERSON, body: 'x', createdAt: '2026-11-12T09:00:00.000Z' },
      ],
    })
    expect(await listNotesForPerson(CTX_A, OTHER_PERSON, { client: empty.client })).toEqual([])
  })

  it('the story owns its ensure: NOTES_INDEXES, assemblyId first, literal shape', async () => {
    const world = fakePeopleWorld([], {
      notes: [
        { assemblyId: ASSEMBLY_A, personId: PERSON, body: 'x', createdAt: '2026-11-12T09:00:00.000Z' },
      ],
    })
    await listNotesForPerson(CTX_A, PERSON, { client: world.client })
    // The factory ensures nothing — the notes once-wrapper ran the DDL
    // exactly once, with exactly the declared specs.
    expect(world.indexSpecs).toEqual([NOTES_INDEXES])
    for (const spec of NOTES_INDEXES) {
      expect(Object.keys(spec.key)[0]).toBe('assemblyId')
    }
    // The literal pin (the wiring pins prove identity, not the flag/keys):
    // the {assemblyId, personId, createdAt:-1} compound, named.
    expect(NOTES_INDEXES).toEqual([
      { key: { assemblyId: 1, personId: 1, createdAt: -1 }, name: 'assembly_personId_createdAt_desc' },
    ])
  })

  it('the notes ensure runs once per client across timeline reads (M0 ops budget)', async () => {
    // Deleting the notes WeakMap memo would re-issue the DDL on EVERY profile
    // read (per-read createIndexes churn) and keep every pin green — this is
    // the notes twin of the households churn twin: two reads on ONE world,
    // exactly ONE ensure in the recorded specs.
    const world = fakePeopleWorld([], {
      notes: [
        { assemblyId: ASSEMBLY_A, personId: PERSON, body: 'x', createdAt: '2026-11-12T09:00:00.000Z' },
      ],
    })
    await listNotesForPerson(CTX_A, PERSON, { client: world.client })
    await listNotesForPerson(CTX_A, PERSON, { client: world.client })
    expect(world.indexSpecs).toEqual([NOTES_INDEXES])
  })
})

describe('formatNoteTime — the feature-local UTC formatter (Story 2.6)', () => {
  const NOW = new Date('2026-11-20T12:00:00.000Z')

  it('under 24h → "Xm/Xh ago"; at/over 24h → "Mon D" (no year)', () => {
    expect(formatNoteTime('2026-11-20T12:00:00.000Z', NOW)).toBe('0m ago')
    expect(formatNoteTime('2026-11-20T11:59:00.000Z', NOW)).toBe('1m ago')
    expect(formatNoteTime('2026-11-20T11:30:00.000Z', NOW)).toBe('30m ago')
    expect(formatNoteTime('2026-11-20T11:00:00.000Z', NOW)).toBe('1h ago')
    // 90 minutes floors to hours, never "1h30m".
    expect(formatNoteTime('2026-11-20T10:30:00.000Z', NOW)).toBe('1h ago')
    expect(formatNoteTime('2026-11-19T12:00:01.000Z', NOW)).toBe('23h ago')
    // The 24h boundary: exactly one day old is already "Mon D".
    expect(formatNoteTime('2026-11-19T12:00:00.000Z', NOW)).toBe('Nov 19')
    expect(formatNoteTime('2026-11-12T09:00:00.000Z', NOW)).toBe('Nov 12')
    // No leading zero on the day, no year (the PNG shows neither).
    expect(formatNoteTime('2026-11-03T09:00:00.000Z', NOW)).toBe('Nov 3')
  })

  it('a future instant (clock skew) clamps to "0m ago"; an unparseable instant renders "—"', () => {
    expect(formatNoteTime('2026-11-20T13:00:00.000Z', NOW)).toBe('0m ago')
    expect(formatNoteTime('not-a-date', NOW)).toBe('—')
  })
})
