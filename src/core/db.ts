// Lazy MongoClient singleton (spec 1.2; AD-4/AD-13 foundation).
// Constructing a MongoClient only parses the URI — the driver opens sockets on
// the first operation — so importing this module (or building the app) NEVER
// connects. That is what keeps the 1.1 build gate green with no DB reachable.
// Explicit .ts import: the seed CLI loads this module through plain Node
// type-stripping, which requires full specifiers.
import { MongoClient, ObjectId, type Db, type MongoClientOptions } from 'mongodb'
import { env } from './env.ts'

// Cached on globalThis, not just module scope: Next dev re-evaluates modules
// on hot reload, and a module-scoped singleton would orphan a live connection
// pool per re-evaluation — Atlas M0 caps ~50 connections, so one dev session
// would hit the ceiling. The global slot survives re-evaluation; production
// evaluates this module once, so behavior there is identical.
const globalStore = globalThis as typeof globalThis & {
  __logosChmMongoClient?: MongoClient
}

function createMongoClient(options?: MongoClientOptions): MongoClient {
  try {
    return new MongoClient(env.MONGODB_URI, options)
  } catch (error) {
    // The driver throws on an unparseable URI. Name the variable the operator
    // can actually fix, keeping the driver's reason appended.
    const reason = error instanceof Error ? error.message : String(error)
    throw new Error(`MONGODB_URI is not a valid MongoDB connection string: ${reason}`)
  }
}

/**
 * Returns the process-wide MongoClient, built from `env.MONGODB_URI` on first
 * call. `options` apply only at that first creation (singleton semantics) —
 * the seeding CLI uses this to fail fast with a short server-selection
 * timeout instead of the driver default.
 */
export function getMongoClient(options?: MongoClientOptions): MongoClient {
  globalStore.__logosChmMongoClient ??= createMongoClient(options)
  return globalStore.__logosChmMongoClient
}

/**
 * The app database — the name embedded in MONGODB_URI (env validation
 * requires that database path segment). Every repository in later stories
 * reaches Mongo through here.
 */
export function getDb(): Db {
  return getMongoClient().db()
}

// ── ObjectId surface (Story 1.6; AD-13) ────────────────────────────────────
// The kernel's only runtime ObjectId source outside core/assembly's own
// boundary use. Story 1.6's lint rule confines runtime driver imports to
// core/db, core/assembly and test files — so core/repositories.ts (and any
// later core module that mints or parses ids) comes through here instead of
// importing the driver itself. Type-only driver imports are erased and stay
// allowed anywhere; these helpers are the runtime counterpart.

/**
 * AD-13's boundary shape: a 24-hex ObjectId string. THE single source of
 * truth — db.ts's own parse (`objectIdFromHexString`) and audit.ts's entity
 * guard both test against this pattern, so the two can never diverge.
 */
export const OBJECT_ID_PATTERN = /^[0-9a-fA-F]{24}$/

/** A fresh ObjectId — the domain documents' `_id` generator. */
export function newObjectId(): ObjectId {
  return new ObjectId()
}

/**
 * Parses a 24-hex string (AD-13's boundary shape — what `AssemblyContext`
 * and repository callers carry) into an ObjectId, or `null` when malformed.
 * Never throws on bad input: the caller names the failure (repositories
 * raise their named `RepositoryError`).
 */
export function objectIdFromHexString(hex: string): ObjectId | null {
  if (typeof hex !== 'string' || !OBJECT_ID_PATTERN.test(hex)) return null
  return ObjectId.createFromHexString(hex)
}

/**
 * True exactly for driver ObjectId instances — the id detector for
 * repositories' deep audit-snapshot walk (AD-13: no ObjectId ever rides raw
 * into a row). The instanceof check lives here because only this module may
 * import the driver at runtime.
 */
export function isObjectId(value: unknown): value is ObjectId {
  return value instanceof ObjectId
}
