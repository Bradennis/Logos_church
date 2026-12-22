// Seed CLI tests (spec 1.2 matrix rows "Seed CLI bad args" and "Seed CLI no
// DB"). The CLI runs as a real child process through the same entry point as
// `pnpm seed:staff` (plain Node + type-stripping), so exit codes and output
// are proven exactly as the operator sees them — and the mongodb driver never
// enters the vitest worker. No live database anywhere: the "no DB" case
// points MONGODB_URI at a definitely-closed loopback port.
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseSeedArgs } from './seed-staff.ts'

const APP_ENV_KEYS = ['ASSEMBLY_ID', 'MONGODB_URI', 'BETTER_AUTH_SECRET', 'AUTH_URL'] as const

function cliEnv(overrides: Partial<Record<(typeof APP_ENV_KEYS)[number], string>>): NodeJS.ProcessEnv {
  // Start from a scrubbed base so no ambient shell value leaks in, then set
  // the app vars explicitly. (Real env takes precedence over .env.local via
  // --env-file-if-exists, so the run is deterministic either way.)
  const base: Record<string, string> = {}
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined && !APP_ENV_KEYS.includes(key as (typeof APP_ENV_KEYS)[number])) {
      base[key] = value
    }
  }
  // Cast: ProcessEnv's NODE_ENV requirement is a type-level quirk (same
  // pattern as src/core/boot-env.test.ts); the child gets the app vars set
  // explicitly below.
  const merged: Record<string, string> = {
    ...base,
    ASSEMBLY_ID: 'assembly-test',
    MONGODB_URI: 'mongodb://127.0.0.1:27017/logos-chm-test',
    BETTER_AUTH_SECRET: 'test-secret-value-not-a-real-one-32+',
    AUTH_URL: 'http://localhost:3000',
    ...overrides,
  }
  return merged as NodeJS.ProcessEnv
}

function runCli(argv: string[], env: NodeJS.ProcessEnv) {
  // Node 22 needs the flag for TS type-stripping; Node 23+ enables it by
  // default but still accepts it. Same script entry as `pnpm seed:staff`.
  const nodeMajor = Number(process.versions.node.split('.')[0])
  const result = spawnSync(
    process.execPath,
    [
      '--env-file-if-exists=.env.local',
      ...(nodeMajor < 23 ? ['--experimental-strip-types'] : []),
      'src/migration/seed-staff.ts',
      ...argv,
    ],
    { cwd: process.cwd(), env, encoding: 'utf8', timeout: 60_000 },
  )
  return {
    status: result.status,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  }
}

describe('Seed CLI bad args — non-zero exit naming the invalid arg, no DB call', () => {
  it('rejects a malformed email and names --email', () => {
    // MONGODB_URI is deliberately broken too: reaching the env/DB stage would
    // fail with a different message — proving arg validation runs first, with
    // no database call.
    const { status, stdout, stderr } = runCli(
      ['--email', 'not-an-email', '--name', 'Ama Mensah'],
      cliEnv({ MONGODB_URI: '' }),
    )
    expect(status, stderr).not.toBe(0)
    expect(stderr).toContain('--email')
    expect(stdout).not.toMatch(/Created/)
  })

  it('rejects missing required flags and names each one', () => {
    const { status, stderr } = runCli([], cliEnv({ MONGODB_URI: '' }))
    expect(status, stderr).not.toBe(0)
    expect(stderr).toContain('--email')
    expect(stderr).toContain('--name')
  })

  it('rejects a flag without a value', () => {
    const { status, stderr } = runCli(
      ['--email', '--name', 'Ama', 'ama@logo.church'],
      cliEnv({ MONGODB_URI: '' }),
    )
    expect(status, stderr).not.toBe(0)
    expect(stderr).toContain('--email requires a value')
  })

  it('rejects a too-short --password by name', () => {
    const { status, stderr } = runCli(
      ['--email', 'ama@logo.church', '--name', 'Ama', '--password', 'short7'],
      cliEnv({ MONGODB_URI: '' }),
    )
    expect(status, stderr).not.toBe(0)
    expect(stderr).toContain('--password')
  })
})

describe('Seed CLI with no reachable DB — fail fast before creating', () => {
  it('unset MONGODB_URI → non-zero naming the var, with connection guidance', () => {
    const { status, stdout, stderr } = runCli(
      ['--email', 'ama@logo.church', '--name', 'Ama Mensah'],
      cliEnv({ MONGODB_URI: '' }),
    )
    expect(status, stderr).not.toBe(0)
    expect(stderr).toContain('MONGODB_URI')
    expect(stderr).toContain('.env.local')
    expect(stdout).not.toMatch(/Created/)
  })

  it('valid args + unreachable MONGODB_URI → non-zero, clear message, nothing claimed', () => {
    // Port 1 on loopback: nothing can listen there, so the real driver fails
    // with a genuine connection error — a true "no DB" environment.
    const { status, stdout, stderr } = runCli(
      ['--email', 'ama@logo.church', '--name', 'Ama Mensah'],
      cliEnv({ MONGODB_URI: 'mongodb://127.0.0.1:1/logos-chm-seed-test' }),
    )
    expect(status, stderr).not.toBe(0)
    expect(stderr).toContain('Cannot reach MongoDB')
    expect(stdout).not.toMatch(/Created/)
  }, 90_000)
})

describe('Seed CLI env guidance is specific to the failing key', () => {
  it('a bad AUTH_URL names AUTH_URL without printing Mongo connection advice', () => {
    const { status, stderr } = runCli(
      ['--email', 'ama@logo.church', '--name', 'Ama Mensah'],
      cliEnv({ AUTH_URL: 'not-a-url' }),
    )
    expect(status, stderr).not.toBe(0)
    expect(stderr).toContain('AUTH_URL')
    // The MONGODB_URI/.env.local connection guidance is for Mongo failures
    // only — printing it for an unrelated bad key just misdirects the operator.
    expect(stderr).not.toContain('.env.local')
    expect(stderr).toContain('No staff user was created')
  })
})

// The child-process tests above prove the wiring end-to-end; these unit-test
// the pure pieces directly (parseSeedArgs is env/DB-free by design, and the
// seed-staff module is import-safe under vitest via its main-module guard).
describe('seed:staff wiring and parseSeedArgs unit', () => {
  it('package.json exposes a seed:staff script bound to the CLI entry point', () => {
    const pkg = JSON.parse(
      readFileSync(new URL('../../package.json', import.meta.url), 'utf8'),
    ) as { scripts?: Record<string, string> }
    expect(pkg.scripts?.['seed:staff']).toBeDefined()
    expect(pkg.scripts?.['seed:staff']).toContain('src/migration/seed-staff.ts')
  })

  it('parses --flag=value pairs', () => {
    const parsed = parseSeedArgs(['--email=ama@logo.church', '--name=Ama Mensah'])
    expect(parsed.ok).toBe(true)
    if (parsed.ok) {
      expect(parsed.data.email).toBe('ama@logo.church')
      expect(parsed.data.name).toBe('Ama Mensah')
      expect(parsed.data.password).toBeUndefined()
    }
  })

  it('rejects an unknown flag, naming it', () => {
    const parsed = parseSeedArgs([
      '--bogus',
      'x',
      '--email',
      'ama@logo.church',
      '--name',
      'Ama Mensah',
    ])
    expect(parsed.ok).toBe(false)
    if (!parsed.ok) expect(parsed.errors.join(' ')).toContain('unknown flag --bogus')
  })

  it('rejects a duplicated flag', () => {
    const parsed = parseSeedArgs([
      '--email',
      'ama@logo.church',
      '--email',
      'other@logo.church',
      '--name',
      'Ama Mensah',
    ])
    expect(parsed.ok).toBe(false)
    if (!parsed.ok) expect(parsed.errors.join(' ')).toContain('--email was given more than once')
  })
})

// Story 1.6 retrofit pins. The live stamp path needs a real replica set (the
// spec's documented manual check), so these pin the retrofit CONTRACT at the
// source level — the same wiring-pin pattern as the package.json test above:
// the CLI must stamp the creation through core/audit's mutate() with the
// system:bootstrap actor and a sanitized summary (never the hash), and a stamp
// failure must exit 1 naming the created user id. A revert to the pre-1.6
// origin-only note fails these.
describe('seed:staff audit retrofit (Story 1.6) — source wiring pin', () => {
  const source = readFileSync(new URL('./seed-staff.ts', import.meta.url), 'utf8')

  it('stamps the creation through core/audit mutate() with the system:bootstrap actor', () => {
    expect(source).toContain("await import('../core/audit.ts')")
    expect(source).toContain('await mutate(')
    expect(source).toContain("actor: 'system:bootstrap'")
    expect(source).toContain("action: 'user.create'")
    expect(source).toContain("collection: 'users'")
  })

  it('the stamped summary is sanitized — role from the constant, no password field', () => {
    expect(source).toContain('role: STAFF_ROLE')
    // The payload must never carry the password: the signUpEmail body is the
    // only place it appears, and the audit summary is built from the created
    // user's id/name/email + the role constant.
    const stampBlock = source.slice(
      source.indexOf('await mutate('),
      source.indexOf("io.log('  origin: system:bootstrap (audit stamp written)')"),
    )
    expect(stampBlock).not.toContain('password')
    expect(stampBlock).not.toContain('generated')
  })

  it('a stamp failure exits 1 naming the created user id — loud, never silent', () => {
    expect(source).toContain('audit stamp failed')
    expect(source).toContain('Created user id: ${created.user.id}')
    expect(source).toContain('user exists, audit missing')
  })

  it('the origin line reports the written stamp, not a future promise', () => {
    expect(source).toContain('audit stamp written')
    expect(source).not.toContain('audit stamping lands with Story 1.6')
  })
})
