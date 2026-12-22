// Story 1.8 — the Assembly hierarchy model (AD-4 / FR-42/43): the `assemblies`
// document model (five-level national→region→district→zone→assembly parent
// chain), the pure chain builder, the collection accessor with its unique
// `code` index (the AD-7 idempotency anchor and the structural prerequisite
// for ERROR_CODES.CONFLICT_DUPLICATE), and the lazy cached resolver turning
// env `ASSEMBLY_ID` — which carries the Assembly's unique `code` slug, not an
// ObjectId (owner decision 2026-12-22) — into an `AssemblyContext`.
//
// Doctrine inherited from core/db (1.1's frozen dead-URI build posture):
// importing this module NEVER connects — every DB touch lives inside a
// function, and the resolver's client is only built on the first call.
// ObjectId never leaves this module: the only boundary-facing shape is the
// stringified `AssemblyContext` (AD-13's first boundary — Story 1.6's
// repositories consume it as their mandatory first arg).
//
// Explicit .ts import specifiers: the seed CLI loads this module through plain
// Node type-stripping, which requires full specifiers.
import {
  ObjectId,
  type ClientSession,
  type Collection,
  type IndexDescription,
  type MongoClient,
} from 'mongodb'
import { z } from 'zod'
import { getDb } from './db.ts'
import { env } from './env.ts'

// ── Level enum ─────────────────────────────────────────────────────────────
// Canonical PRD/epics terminology (the brief's "regional/zonal" and the
// addendum's "HQ" are superseded). The array order IS the chain order — the
// builder's contiguity check and chain traversal both read it.
export const ASSEMBLY_LEVELS = ['national', 'region', 'district', 'zone', 'assembly'] as const

export type AssemblyLevel = (typeof ASSEMBLY_LEVELS)[number]

// ── Code format ────────────────────────────────────────────────────────────
// `code` is the human-readable slug env ASSEMBLY_ID carries and the unique
// index's subject. Uppercase-only keeps codes disjoint from 24-char ObjectId
// hex, so a dual-mode resolver stays unambiguous if ever needed (spec 1.8
// Design Notes).
export const ASSEMBLY_CODE_PATTERN = /^[A-Z0-9-]{3,20}$/

// ── Errors ─────────────────────────────────────────────────────────────────

/**
 * The module's loud, named failure (spec 1.8: "fails loudly with a named
 * error"). Every throw from this module is an AssemblyError, and every
 * message names the offending flag, code or variable.
 */
export class AssemblyError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'AssemblyError'
  }
}

// ── Document model ─────────────────────────────────────────────────────────

/**
 * A stored `assemblies` document. The ObjectId lives only in documents built
 * or read inside this module — it never crosses the public surface.
 */
export interface AssemblyDocument {
  _id: ObjectId
  code: string
  name: string
  level: AssemblyLevel
  parentId: ObjectId | null
}

/**
 * The document schema — the model-level pin (spec 1.8 Boundaries). A second
 * Assembly with a full national→region→district→zone→assembly chain validates
 * through this same schema with ZERO schema change (pinned DB-free by the
 * unit test; the live insert is the documented manual check). `level` is the
 * closed enum, `parentId` is nullable (a root Assembly), `code` must match
 * ASSEMBLY_CODE_PATTERN.
 */
export const assemblyDocumentSchema = z.object({
  _id: z.instanceof(ObjectId),
  code: z
    .string()
    .regex(ASSEMBLY_CODE_PATTERN, 'must be 3-20 characters of uppercase letters, digits or hyphens'),
  name: z.string().trim().min(1, 'is required'),
  level: z.enum(ASSEMBLY_LEVELS),
  parentId: z.instanceof(ObjectId).nullable(),
})

/**
 * The AD-13 boundary shape: every id stringified. This is what Story 1.6's
 * repositories take as their mandatory first arg and what every scoped query
 * filters by — no ObjectId crosses this module's public surface.
 */
export interface AssemblyContext {
  assemblyId: string
  code: string
  name: string
  level: AssemblyLevel
}

/** Stringifies a stored document into the boundary shape — the only way an
 * Assembly leaves this module. The context is frozen at construction: the
 * resolver caches and re-serves the same reference, so one consumer writing
 * `name`/`level` can never poison a later resolve (flat shape — a shallow
 * freeze suffices). */
export function toAssemblyContext(document: AssemblyDocument): AssemblyContext {
  return Object.freeze({
    assemblyId: document._id.toHexString(),
    code: document.code,
    name: document.name,
    level: document.level,
  })
}

// ── Chain builder ──────────────────────────────────────────────────────────

export interface AssemblyChainEntry {
  level: AssemblyLevel
  code: string
  name: string
}

/**
 * Builds a parent-chained list of Assembly documents from an ordered chain
 * spec. Pure: no DB, no env — ids come from `newId` (injectable for
 * deterministic tests).
 *
 * Entries must ascend the canonical levels one step at a time (national →
 * region → district → zone → assembly), without skips or repeats; the first
 * entry may start at any level (a root may sit at any level — the seeded
 * single Assembly is level `assembly` with a null parent). Codes must be
 * valid and unique within the chain, names non-empty. Every built document
 * is schema-validated before it is returned, so a built chain always
 * validates — the "second Assembly with zero schema change" AC.
 *
 * `parentId` only, no materialized ancestor path: depth is bounded (≤4 hops)
 * and roll-ups are a v1 non-goal — the chain alone satisfies "never forces a
 * rebuild" (spec 1.8 Design Notes).
 */
export function buildAssemblyChain(
  entries: readonly AssemblyChainEntry[],
  newId: () => ObjectId = () => new ObjectId(),
): AssemblyDocument[] {
  if (entries.length === 0) {
    throw new AssemblyError('buildAssemblyChain requires at least one chain entry.')
  }
  const seenCodes = new Map<string, number>()
  const documents: AssemblyDocument[] = []
  let parentId: ObjectId | null = null
  let previousLevel: AssemblyLevel | undefined

  for (const [index, entry] of entries.entries()) {
    const position = index + 1
    if (previousLevel !== undefined) {
      const expectedDepth = ASSEMBLY_LEVELS.indexOf(previousLevel) + 1
      if (
        expectedDepth >= ASSEMBLY_LEVELS.length ||
        ASSEMBLY_LEVELS.indexOf(entry.level) !== expectedDepth
      ) {
        throw new AssemblyError(
          `assembly chain entry ${position} must continue the canonical levels (national → region → district → zone → assembly) one step at a time — entry ${position - 1} is "${previousLevel}", entry ${position} is "${entry.level}".`,
        )
      }
    }
    if (!ASSEMBLY_CODE_PATTERN.test(entry.code)) {
      throw new AssemblyError(
        `assembly code "${entry.code}" (entry ${position}) does not match ${ASSEMBLY_CODE_PATTERN.source} — 3-20 characters, uppercase letters, digits and hyphens only.`,
      )
    }
    const firstSeen = seenCodes.get(entry.code)
    if (firstSeen !== undefined) {
      throw new AssemblyError(
        `duplicate assembly code "${entry.code}" (entries ${firstSeen} and ${position}) — codes are unique within a chain.`,
      )
    }
    seenCodes.set(entry.code, position)
    if (entry.name.trim().length === 0) {
      throw new AssemblyError(`assembly name (entry ${position}) must not be empty.`)
    }

    const document: AssemblyDocument = {
      _id: newId(),
      code: entry.code,
      name: entry.name,
      level: entry.level,
      parentId,
    }
    documents.push(document)
    parentId = document._id
    previousLevel = entry.level
  }

  return documents.map((document) => assemblyDocumentSchema.parse(document))
}

// ── Collection accessor + index anchor ─────────────────────────────────────

export const ASSEMBLIES_COLLECTION = 'assemblies'

/**
 * The unique `code` index — the AD-7 idempotency anchor (the seed CLI's
 * "already seeded" re-run contract rests on it) and the structural
 * prerequisite for ERROR_CODES.CONFLICT_DUPLICATE (spec 1.8 Code Map).
 */
export const ASSEMBLY_INDEXES: IndexDescription[] = [
  { key: { code: 1 }, unique: true, name: 'code_unique' },
]

/**
 * The `assemblies` collection. With no `client`, the process singleton from
 * core/db (constructed on THIS first call — importing never connects). The
 * `client` parameter is the DB-free test seam; the seed CLI passes the client
 * it already pinged.
 */
export function assemblyCollection(client?: MongoClient): Collection<AssemblyDocument> {
  const db = client ? client.db() : getDb()
  return db.collection<AssemblyDocument>(ASSEMBLIES_COLLECTION)
}

/** Creates the unique-index anchor. Idempotent — safe on every seed run. */
export async function ensureAssemblyIndexes(
  collection: Collection<AssemblyDocument>,
): Promise<void> {
  await collection.createIndexes(ASSEMBLY_INDEXES)
}

// ── Insert (the seed's only write surface) ─────────────────────────────────

export interface AssemblyInsertInput {
  code: string
  name: string
  level: AssemblyLevel
  /** An existing Assembly's unique code; the new document's `parentId` is
   * wired to its `_id` (inside this module — the ObjectId never leaves). */
  parentCode?: string
}

export interface AssemblyInsertResult {
  /** `created` — a new document. `already-seeded` — the unique code index
   * refused a duplicate (E11000) and the existing Assembly is reported. */
  status: 'created' | 'already-seeded'
  assembly: AssemblyContext
}

/** True exactly for the driver's duplicate-key error (code 11000). Shape-
 * based on purpose: MongoServerError's constructor is internal-only, while
 * the numeric code is the stable duplicate-key contract across the driver. */
function isDuplicateKeyError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 11000
}

export interface AssemblyInsertOptions {
  /**
   * Join the caller's transaction (Story 1.6): every read and write of this
   * insert then runs on the session, so the domain write and its audit row
   * commit together inside `mutate()`. Omitted — the standalone behavior,
   * unchanged from 1.8 (the existing ACs and tests are untouched).
   */
  session?: ClientSession
}

/**
 * Inserts one Assembly document — the seed CLI's only write path ("the seed
 * writes only through the core/assembly collection accessor", spec 1.8).
 * Validates code/name, resolves `parentCode` to a parent `_id` (loud named
 * error, nothing created, when the parent is missing), schema-validates the
 * document, and treats E11000 on the unique code index as "already seeded":
 * the existing document is reported, never duplicated.
 */
export async function insertAssembly(
  collection: Collection<AssemblyDocument>,
  input: AssemblyInsertInput,
  options: AssemblyInsertOptions = {},
): Promise<AssemblyInsertResult> {
  const { session } = options
  if (!ASSEMBLY_CODE_PATTERN.test(input.code)) {
    throw new AssemblyError(
      `assembly code "${input.code}" does not match ${ASSEMBLY_CODE_PATTERN.source} — 3-20 characters, uppercase letters, digits and hyphens only.`,
    )
  }
  if (input.name.trim().length === 0) {
    throw new AssemblyError('assembly name must not be empty.')
  }

  let parentId: ObjectId | null = null
  if (input.parentCode !== undefined) {
    const parent = await collection.findOne({ code: input.parentCode }, { session })
    if (parent === null) {
      throw new AssemblyError(
        `parent assembly with code "${input.parentCode}" not found in the "${ASSEMBLIES_COLLECTION}" collection — seed the parent first (or omit --parent-code); nothing was created.`,
      )
    }
    parentId = parent._id
  }

  const document = assemblyDocumentSchema.parse({
    _id: new ObjectId(),
    code: input.code,
    name: input.name,
    level: input.level,
    parentId,
  })

  try {
    await collection.insertOne(document, { session })
    return { status: 'created', assembly: toAssemblyContext(document) }
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      const existing = await collection.findOne({ code: input.code }, { session })
      if (existing !== null) {
        return { status: 'already-seeded', assembly: toAssemblyContext(existing) }
      }
    }
    throw error
  }
}

// ── Lazy cached resolver ───────────────────────────────────────────────────

/**
 * Successfully resolved contexts, keyed by code. Resolution is lazy —
 * nothing DB-touching happens until the first call, so the dead-URI build
 * posture holds (1.1's frozen gate) — and cached, because the single
 * Assembly is immutable in v1 (spec 1.8 Design Notes). Failures are never
 * cached: an unknown id that gets seeded later resolves on the next call.
 * Module scope rather than db.ts's globalThis slot: a re-evaluated module
 * only re-reads one small document, no resource is orphaned.
 */
const contextCache = new Map<string, AssemblyContext>()

export interface ResolveAssemblyContextOptions {
  /** The Assembly code to resolve; defaults to env.ASSEMBLY_ID — the
   * resolver consumes the Zod-parsed boot env (spec 1.8 Code Map).
   * Injectable for DB-free tests. */
  assemblyId?: string
  /** Resolve through this client instead of the process singleton. The
   * DB-free test seam; importing this module never connects either way. */
  client?: MongoClient
}

/**
 * Resolves an Assembly code (env `ASSEMBLY_ID` by default) into the
 * stringified `AssemblyContext`, cached after the first success. An unknown
 * id fails loudly with a named error on FIRST USE — never at import, never
 * silently.
 */
export async function resolveAssemblyContext(
  options: ResolveAssemblyContextOptions = {},
): Promise<AssemblyContext> {
  const code = options.assemblyId ?? env.ASSEMBLY_ID
  const cached = contextCache.get(code)
  if (cached !== undefined) return cached

  const collection = assemblyCollection(options.client)
  const raw = await collection.findOne({ code })
  if (raw === null) {
    // The suggested seed command uses a <CODE> placeholder plus the format
    // mention — never the raw id: a malformed ASSEMBLY_ID is exactly the case
    // that triggers this error, and the CLI's arg gate would refuse it.
    throw new AssemblyError(
      `ASSEMBLY_ID "${code}" does not match any assembly in the "${ASSEMBLIES_COLLECTION}" collection — seed one with \`pnpm seed:assembly --name <name> --code <CODE>\` (the code must match ${ASSEMBLY_CODE_PATTERN.source}), or fix ASSEMBLY_ID in .env.local.`,
    )
  }
  // Validate before caching: an out-of-band or hand-edited document must
  // never be served or cached process-wide, and the module doctrine holds —
  // every throw is a named AssemblyError, never a raw ZodError/TypeError.
  let document: AssemblyDocument
  try {
    document = assemblyDocumentSchema.parse(raw)
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    throw new AssemblyError(
      `the assembly document with code "${code}" in the "${ASSEMBLIES_COLLECTION}" collection failed schema validation — refusing to cache or serve it. ${reason}`,
    )
  }
  const context = toAssemblyContext(document)
  contextCache.set(code, context)
  return context
}
