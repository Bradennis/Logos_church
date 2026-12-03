// Lazy MongoClient singleton (spec 1.2; AD-4/AD-13 foundation).
// Constructing a MongoClient only parses the URI — the driver opens sockets on
// the first operation — so importing this module (or building the app) NEVER
// connects. That is what keeps the 1.1 build gate green with no DB reachable.
// Explicit .ts import: the seed CLI loads this module through plain Node
// type-stripping, which requires full specifiers.
import { MongoClient, type Db, type MongoClientOptions } from 'mongodb'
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
