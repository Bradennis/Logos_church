// Staff seeding CLI (AD-18 pattern; spec 1.2) — the only way accounts come to
// exist: v1 has zero public registration. Run with:
//
//   pnpm seed:staff --email <email> --name <Full Name> [--password <password>]
//
// Behavior: validates args with Zod BEFORE touching the environment or the
// database; refuses (non-zero) without a usable MONGODB_URI or when the
// database is unreachable — always before creating, never claiming partial
// output. Creates through the server-only better-auth API, so hashing, the
// `role: 'staff'` default, and collection shapes match the app exactly.
//
// Audit stamping (Story 1.6): better-auth's adapter owns the user+account
// write (its internal atomicity is untouched), so the CLI stamps the creation
// afterwards through core/audit's mutate() with actor `system:bootstrap` and
// a sanitized summary — never the password hash. The stamp is its own
// transaction; a stamp failure exits 1 naming the created user id — "user
// exists, audit missing" is loud, never silent.
//
// This module is import-safe (no side effects until runSeedStaffCli is
// called); the main guard below only fires when invoked as the script.
import { randomBytes } from 'node:crypto'
import { realpathSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import type { MongoClient } from 'mongodb'
import { z } from 'zod'

export const USAGE = 'Usage: pnpm seed:staff --email <email> --name <name> [--password <password>]'

// Fail fast on an unreachable DB instead of the driver's 30s default.
const CONNECT_TIMEOUT_MS = 8000

const KNOWN_FLAGS = ['email', 'name', 'password'] as const

const seedArgsSchema = z.object({
  email: z
    .string({ error: 'is required (a valid email address)' })
    .trim()
    .min(1, 'is required (a valid email address)')
    .pipe(z.email('must be a valid email address')),
  name: z
    .string({ error: 'is required (the staff member\u2019s full name)' })
    .trim()
    .min(1, 'is required (the staff member\u2019s full name)'),
  password: z
    .string()
    .min(8, 'must be at least 8 characters')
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
export function parseSeedArgs(argv: string[]): { ok: true; data: SeedArgs } | { ok: false; errors: string[] } {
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
    if (!(KNOWN_FLAGS as readonly string[]).includes(key)) {
      errors.push(`unknown flag --${key}`)
      continue
    }
    if (flags[key] !== undefined) {
      errors.push(`--${key} was given more than once`)
      continue
    }
    flags[key] = value
  }

  const parsed = seedArgsSchema.safeParse(flags)
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const field = issue.path[0] ?? 'argument'
      errors.push(`--${String(field)} ${issue.message}`)
    }
  }
  if (errors.length > 0) return { ok: false, errors }
  const data = parsed.data as SeedArgs
  return { ok: true, data: { ...data, password: data.password || undefined } }
}

/** Random URL-safe password (16 chars) for staff who don't pass --password. */
function generatePassword(): string {
  return randomBytes(12).toString('base64url')
}

/**
 * Runs the CLI. Returns the process exit code; writes through `io` so tests
 * capture the exact output. Never throws.
 */
export async function runSeedStaffCli(argv: string[], io: CliIo = consoleIo): Promise<number> {
  const parsed = parseSeedArgs(argv)
  if (!parsed.ok) {
    for (const line of parsed.errors) io.error(`Invalid argument: ${line}`)
    io.error(USAGE)
    return 1
  }
  const { email, name, password } = parsed.data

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
          'shell before rerunning. No staff user was created.',
        ].join('\n'),
      )
    } else {
      io.error('Fix the named variable (see .env.example) and rerun. No staff user was created.')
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
    io.error('Cannot reach MongoDB at MONGODB_URI — no staff user was created.')
    io.error(error instanceof Error ? error.message : String(error))
    if (client !== undefined) await client.close(true).catch(() => undefined)
    return 1
  }

  let generated: string | undefined
  if (password === undefined) generated = generatePassword()

  try {
    const { auth, STAFF_ROLE } = await import('../core/auth/index.ts')
    const created = await auth.api.signUpEmail({
      body: { name, email, password: (password ?? generated) as string },
    })
    io.log(`Created staff user: ${created.user.id}`)
    io.log(`  name: ${created.user.name}`)
    io.log(`  email: ${created.user.email}`)
    if (generated !== undefined) {
      io.log(
        `  temporary password (shown once — share over a secure channel; self-service change arrives in a later story): ${generated}`,
      )
    }

    // Post-creation audit stamp (Story 1.6): a separate mutate() transaction —
    // better-auth's adapter owns the user write, so this is the only stamp
    // point. Sanitized summary only: id, name, email, role — never the hash.
    // A failure is loud: exit 1 naming the created user id.
    try {
      const { mutate } = await import('../core/audit.ts')
      await mutate(
        {
          actor: 'system:bootstrap',
          action: 'user.create',
          entity: { collection: 'users', assemblyId: null, docId: created.user.id },
          before: null,
          after: {
            id: created.user.id,
            name: created.user.name,
            email: created.user.email,
            role: STAFF_ROLE,
          },
          meta: { source: 'seed:staff' },
        },
        async () => undefined,
        { client },
      )
    } catch (error) {
      io.error(
        `The staff user was created, but the audit stamp failed — user exists, audit missing. Created user id: ${created.user.id}`,
      )
      io.error(error instanceof Error ? error.message : String(error))
      return 1
    }
    io.log('  origin: system:bootstrap (audit stamp written)')
    return 0
  } catch (error) {
    io.error('Failed to create the staff user — nothing was reported as created.')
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
  runSeedStaffCli(process.argv.slice(2))
    .then((code) => {
      process.exitCode = code
    })
    .catch((error: unknown) => {
      console.error(error instanceof Error ? (error.stack ?? error.message) : String(error))
      process.exitCode = 1
    })
}
