// Assembly seeding CLI (AD-18 pattern; spec 1.8) — mirrors seed-staff's gate
// order exactly: Zod arg gate → env gate → DB-ping guard → create. Run with:
//
//   pnpm seed:assembly --name <name> --code <CODE> [--parent-code <PARENT_CODE>]
//
// v1 seeds the single real Assembly (level `assembly`; a root with a null
// parent). Env ASSEMBLY_ID carries the --code value — the CLI prints exactly
// what to paste into .env.local; core/assembly resolves it lazily at first
// use. Re-runs with the same --code are refused by the unique index (E11000)
// and reported as "already seeded" — never duplicated.
//
// Audit stamping (Story 1.6): the create runs inside core/audit's mutate() —
// the domain insert and its `system:bootstrap` audit row commit in ONE
// transaction; the row's entity is stamped with the new Assembly's id once
// insertAssembly mints it. The already-seeded report probes the unique code
// first, so a re-run never opens a transaction and never writes an audit row.
//
// This module is import-safe (no side effects until runSeedAssemblyCli is
// called); the main guard below only fires when invoked as the script. Core
// modules are imported dynamically AFTER the gates, exactly like seed-staff —
// a static import would parse env before the arg gate runs.
import { realpathSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import type { MongoClient } from 'mongodb'
import { z } from 'zod'

export const USAGE =
  'Usage: pnpm seed:assembly --name <name> --code <CODE> [--parent-code <PARENT_CODE>]'

// Fail fast on an unreachable DB instead of the driver's 30s default.
const CONNECT_TIMEOUT_MS = 8000

/**
 * The lost-seed-race failure (Story 1.6): the probe passed, but the unique
 * code index refused the insert INSIDE the seed transaction — another seed
 * won the race. Named per the repo's every-throw-is-a-named-XError doctrine
 * (mirroring AssemblyError/AuditError); not exported — the CLI's catch names
 * it by message, and nothing outside this module constructs it.
 */
class SeedRaceError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SeedRaceError'
  }
}

// Flags are kebab-case on the command line; the Zod schema uses camelCase.
// The mappings are declared once so the parser and the error naming agree.
const FIELD_BY_FLAG: Record<string, 'name' | 'code' | 'parentCode'> = {
  name: 'name',
  code: 'code',
  'parent-code': 'parentCode',
}

const FLAG_BY_FIELD: Record<string, string> = {
  name: 'name',
  code: 'code',
  parentCode: 'parent-code',
}

// Mirrors ASSEMBLY_CODE_PATTERN in src/core/assembly.ts (the authority).
// Duplicated here so the arg gate can run BEFORE any core/env import — the
// seed-staff gate-order contract. The unit tests pin both behaviors to the
// same contract (a drifted pattern fails the suites), and insertAssembly
// re-validates through the core schema before any write.
const CODE_PATTERN = /^[A-Z0-9-]{3,20}$/

const seedArgsSchema = z.object({
  name: z
    .string({ error: 'is required (the assembly\u2019s name)' })
    .trim()
    .min(1, 'is required (the assembly\u2019s name)'),
  code: z
    .string({ error: 'is required (a unique code, e.g. ACCRA-001)' })
    .trim()
    .regex(CODE_PATTERN, 'must be 3-20 characters of uppercase letters, digits or hyphens'),
  parentCode: z
    .string()
    .trim()
    .regex(CODE_PATTERN, 'must be 3-20 characters of uppercase letters, digits or hyphens')
    .optional(),
})

export type SeedArgs = z.infer<typeof seedArgsSchema>

export interface CliIo {
  log(line: string): void
  error(line: string): void
}

const consoleIo: CliIo = {
  log: (line) => console.log(line),
  error: (line) => console.error(line),
}

/**
 * Parses `--flag value` / `--flag=value` pairs and validates them with Zod.
 * Errors always name the offending flag. No database or env access here —
 * bad args must fail before anything else runs.
 */
export function parseSeedAssemblyArgs(argv: string[]): { ok: true; data: SeedArgs } | { ok: false; errors: string[] } {
  const flags: Record<string, string> = {}
  const errors: string[] = []

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? ''
    if (!arg.startsWith('--')) {
      errors.push(`unexpected argument '${arg}'`)
      continue
    }
    const eq = arg.indexOf('=')
    let key: string
    let value: string | undefined
    if (eq >= 0) {
      key = arg.slice(2, eq)
      value = arg.slice(eq + 1)
    } else {
      key = arg.slice(2)
      value = argv[i + 1]
      if (value === undefined || value.startsWith('--')) {
        // The next token (if any) is not ours to consume — leave it for the
        // next iteration by not advancing past it here.
        errors.push(`--${key} requires a value`)
        continue
      }
      i++
    }
    const field = FIELD_BY_FLAG[key]
    if (field === undefined) {
      errors.push(`unknown flag --${key}`)
      continue
    }
    if (flags[field] !== undefined) {
      errors.push(`--${key} was given more than once`)
      continue
    }
    flags[field] = value
  }

  const parsed = seedArgsSchema.safeParse(flags)
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0] ?? 'argument')
      errors.push(`--${FLAG_BY_FIELD[field] ?? field} ${issue.message}`)
    }
  }
  if (errors.length > 0) return { ok: false, errors }
  return { ok: true, data: parsed.data as SeedArgs }
}

/**
 * Runs the CLI. Returns the process exit code; writes through `io` so tests
 * capture the exact output. Never throws.
 */
export async function runSeedAssemblyCli(argv: string[], io: CliIo = consoleIo): Promise<number> {
  const parsed = parseSeedAssemblyArgs(argv)
  if (!parsed.ok) {
    for (const line of parsed.errors) io.error(`Invalid argument: ${line}`)
    io.error(USAGE)
    return 1
  }
  const { name, code, parentCode } = parsed.data

  // Env gate — refuse to run without a valid environment, with guidance.
  try {
    const { loadEnv } = await import('../core/env.ts')
    loadEnv()
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    io.error(message)
    // The Mongo-specific guidance only helps when MONGODB_URI is the failing
    // key; any other bad key (AUTH_URL, …) is already named by the error and
    // would only be confused by connection-string advice.
    if (message.includes('MONGODB_URI')) {
      io.error(
        [
          'The seeding CLI needs a reachable MongoDB. Copy .env.example to .env.local and set',
          'MONGODB_URI to your Atlas connection string (mongodb+srv://...), or export it in the',
          'shell before rerunning. No assembly was created.',
        ].join('\n'),
      )
    } else {
      io.error('Fix the named variable (see .env.example) and rerun. No assembly was created.')
    }
    return 1
  }

  // DB-reachability guard: a real ping before anything is created, so a
  // down/unreachable database — or an unparseable URI — fails fast and claims
  // nothing. getMongoClient is INSIDE the try so a URI parse failure takes
  // this same guided path.
  let client: MongoClient | undefined
  try {
    const { getMongoClient } = await import('../core/db.ts')
    client = getMongoClient({ serverSelectionTimeoutMS: CONNECT_TIMEOUT_MS })
    await client.connect()
    await client.db().command({ ping: 1 })
  } catch (error) {
    io.error('Cannot reach MongoDB at MONGODB_URI — no assembly was created.')
    io.error(error instanceof Error ? error.message : String(error))
    if (client !== undefined) await client.close(true).catch(() => undefined)
    return 1
  }

  try {
    // Core is imported only after every gate passed — same discipline as
    // seed-staff (a static import would parse env before the arg gate).
    const { assemblyCollection, ensureAssemblyIndexes, insertAssembly } = await import(
      '../core/assembly.ts'
    )
    const { mutate } = await import('../core/audit.ts')
    const collection = assemblyCollection(client)
    await ensureAssemblyIndexes(collection)

    // Re-run contract (AD-7 idempotency anchor): probe the unique code first,
    // so the already-seeded report never opens a transaction and never writes
    // an audit row — the unique index remains the structural refusal, and the
    // probe is this CLI's fail-before-write read gate.
    const existing = await collection.findOne({ code })
    if (existing !== null) {
      io.log(`Assembly already seeded: ${existing.name}`)
      io.log(`  code: ${existing.code}`)
      io.log(`  level: ${existing.level}`)
      io.log(
        '  An Assembly with this code already exists — nothing was created (probe short-circuit; no transaction opened).',
      )
      return 0
    }

    // The create (Story 1.6): domain insert + audit row in ONE transaction —
    // actor `system:bootstrap`; the row's entity is stamped with the new
    // Assembly's id once insertAssembly mints it (the payload cannot know it
    // upfront). A lost seed race (the probe passed, the unique index refused)
    // aborts loudly and nothing commits; a re-run reports the existing
    // Assembly.
    const result = await mutate(
      {
        actor: 'system:bootstrap',
        action: 'assembly.create',
        entity: { collection: 'assemblies', assemblyId: null },
        before: null,
        after: { code, name, level: 'assembly', parentCode: parentCode ?? null },
        meta: { source: 'seed:assembly' },
      },
      async (tx) => {
        const inserted = await insertAssembly(
          collection,
          { name, code, level: 'assembly', parentCode },
          { session: tx.session },
        )
        if (inserted.status !== 'created') {
          throw new SeedRaceError(
            `the unique code index refused "${code}" inside the seed transaction — another seed won the race; nothing was committed. Re-run to report the existing Assembly.`,
          )
        }
        tx.stamp({
          entity: {
            assemblyId: inserted.assembly.assemblyId,
            docId: inserted.assembly.assemblyId,
          },
        })
        return inserted
      },
      { client },
    )
    io.log(`Created assembly: ${result.assembly.name}`)
    io.log(`  code: ${result.assembly.code}`)
    io.log(`  level: ${result.assembly.level}`)
    io.log(`  parent: ${parentCode ?? 'none (root)'}`)
    io.log(`  paste into .env.local: ASSEMBLY_ID=${code}`)
    io.log('  origin: system:bootstrap (audit row committed in the same transaction)')
    return 0
  } catch (error) {
    io.error('Failed to create the assembly — nothing was reported as created.')
    io.error(error instanceof Error ? error.message : String(error))
    return 1
  } finally {
    await client?.close(true).catch(() => undefined)
  }
}

function isMainModule(): boolean {
  const entry = process.argv[1]
  if (entry === undefined) return false
  const self = import.meta.url
  const other = pathToFileURL(entry).href
  if (self === other) return true
  try {
    return realpathSync(new URL(self)) === realpathSync(entry)
  } catch {
    return false
  }
}

if (isMainModule()) {
  runSeedAssemblyCli(process.argv.slice(2))
    .then((code) => {
      process.exitCode = code
    })
    .catch((error: unknown) => {
      console.error(error instanceof Error ? (error.stack ?? error.message) : String(error))
      process.exitCode = 1
    })
}
