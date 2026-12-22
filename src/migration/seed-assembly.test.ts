// Seed CLI tests (spec 1.8 matrix rows "Seed a root Assembly" bad-arg/env/DB
// columns and "Code format"). The CLI runs as a real child process through the
// same entry point as `pnpm seed:assembly` (plain Node + type-stripping), so
// exit codes and output are proven exactly as the operator sees them — and
// the mongodb driver never enters the vitest worker. No live database
// anywhere: the "no DB" case points MONGODB_URI at a definitely-closed
// loopback port. The E11000 idempotency and parent-linking paths are pinned
// DB-free in src/core/assembly.test.ts (insertAssembly fake-collection tests);
// their live proof is the spec's documented manual check.
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseSeedAssemblyArgs } from './seed-assembly.ts'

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
  // Mirrors the production `seed:assembly` runner flags exactly (package.json
  // has no "type" field, so the MODULE_TYPELESS_PACKAGE_JSON warning lands in
  // the child's stderr without the suppression). Node 22 needs the
  // type-stripping flag; Node 23+ enables it by default but still accepts it.
  const nodeMajor = Number(process.versions.node.split('.')[0])
  const result = spawnSync(
    process.execPath,
    [
      '--disable-warning=MODULE_TYPELESS_PACKAGE_JSON',
      '--env-file-if-exists=.env.local',
      ...(nodeMajor < 23 ? ['--experimental-strip-types'] : []),
      'src/migration/seed-assembly.ts',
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
  it('rejects a lowercase --code and names --code (matrix row "Code format")', () => {
    // MONGODB_URI is deliberately broken too: reaching the env/DB stage would
    // fail with a different message — proving arg validation runs first, with
    // no database call.
    const { status, stdout, stderr } = runCli(
      ['--name', 'Osu Assembly', '--code', 'accra'],
      cliEnv({ MONGODB_URI: '' }),
    )
    expect(status, stderr).not.toBe(0)
    expect(stderr).toContain('--code')
    expect(stdout).not.toMatch(/Created|already seeded/)
  })

  it('rejects a >20-char --code by name', () => {
    const { status, stderr } = runCli(
      ['--name', 'Osu Assembly', '--code', 'A'.repeat(21)],
      cliEnv({ MONGODB_URI: '' }),
    )
    expect(status, stderr).not.toBe(0)
    expect(stderr).toContain('--code')
  })

  it('rejects a bad --parent-code format, naming --parent-code', () => {
    const { status, stderr } = runCli(
      ['--name', 'Osu Assembly', '--code', 'OSO-001', '--parent-code', 'ghost'],
      cliEnv({ MONGODB_URI: '' }),
    )
    expect(status, stderr).not.toBe(0)
    expect(stderr).toContain('--parent-code')
  })

  it('rejects missing required flags and names each one', () => {
    const { status, stderr } = runCli([], cliEnv({ MONGODB_URI: '' }))
    expect(status, stderr).not.toBe(0)
    expect(stderr).toContain('--name')
    expect(stderr).toContain('--code')
  })

  it('rejects a --parent-code flag without a value', () => {
    const { status, stderr } = runCli(
      ['--name', 'Osu Assembly', '--code', 'OSO-001', '--parent-code'],
      cliEnv({ MONGODB_URI: '' }),
    )
    expect(status, stderr).not.toBe(0)
    expect(stderr).toContain('--parent-code requires a value')
  })

  it('rejects an unknown flag, naming it', () => {
    const { status, stderr } = runCli(
      ['--bogus', 'x', '--name', 'Osu', '--code', 'OSO-001'],
      cliEnv({ MONGODB_URI: '' }),
    )
    expect(status, stderr).not.toBe(0)
    expect(stderr).toContain('unknown flag --bogus')
  })

  it('rejects a duplicated --code', () => {
    const { status, stderr } = runCli(
      ['--name', 'Osu', '--code', 'OSO-001', '--code', 'KMA-001'],
      cliEnv({ MONGODB_URI: '' }),
    )
    expect(status, stderr).not.toBe(0)
    expect(stderr).toContain('--code was given more than once')
  })
})

describe('Seed CLI with no reachable DB — fail fast before creating', () => {
  it('unset MONGODB_URI → non-zero naming the var, with connection guidance', () => {
    const { status, stdout, stderr } = runCli(
      ['--name', 'Osu Assembly', '--code', 'OSO-001'],
      cliEnv({ MONGODB_URI: '' }),
    )
    expect(status, stderr).not.toBe(0)
    expect(stderr).toContain('MONGODB_URI')
    expect(stderr).toContain('.env.local')
    expect(stderr).toContain('No assembly was created')
    expect(stdout).not.toMatch(/Created|already seeded/)
  })

  it('valid args + unreachable MONGODB_URI → non-zero, clear message, nothing claimed', () => {
    // Port 1 on loopback: nothing can listen there, so the real driver fails
    // with a genuine connection error — a true "no DB" environment.
    const { status, stdout, stderr } = runCli(
      ['--name', 'Osu Assembly', '--code', 'OSO-001'],
      cliEnv({ MONGODB_URI: 'mongodb://127.0.0.1:1/logos-chm-seed-test' }),
    )
    expect(status, stderr).not.toBe(0)
    expect(stderr).toContain('Cannot reach MongoDB')
    expect(stderr).toContain('no assembly was created')
    expect(stdout).not.toMatch(/Created|already seeded/)
  }, 90_000)
})

describe('Seed CLI env guidance is specific to the failing key', () => {
  it('a bad AUTH_URL names AUTH_URL without printing Mongo connection advice', () => {
    const { status, stderr } = runCli(
      ['--name', 'Osu Assembly', '--code', 'OSO-001'],
      cliEnv({ AUTH_URL: 'not-a-url' }),
    )
    expect(status, stderr).not.toBe(0)
    expect(stderr).toContain('AUTH_URL')
    // The MONGODB_URI/.env.local connection guidance is for Mongo failures
    // only — printing it for an unrelated bad key just misdirects the operator.
    expect(stderr).not.toContain('.env.local')
    expect(stderr).toContain('No assembly was created')
  })
})

// The child-process tests above prove the wiring end-to-end; these unit-test
// the pure pieces directly (parseSeedAssemblyArgs is env/DB-free by design,
// and the seed-assembly module is import-safe under vitest via its
// main-module guard).
describe('seed:assembly wiring and parseSeedAssemblyArgs unit', () => {
  it('package.json exposes a seed:assembly script bound to the CLI entry point', () => {
    const pkg = JSON.parse(
      readFileSync(new URL('../../package.json', import.meta.url), 'utf8'),
    ) as { scripts?: Record<string, string> }
    expect(pkg.scripts?.['seed:assembly']).toBeDefined()
    expect(pkg.scripts?.['seed:assembly']).toContain('src/migration/seed-assembly.ts')
    // The runner flags are part of the contract: type-stripping (the entry is
    // a .ts file) and the .env.local loader.
    expect(pkg.scripts?.['seed:assembly']).toContain('--experimental-strip-types')
    expect(pkg.scripts?.['seed:assembly']).toContain('--env-file-if-exists=.env.local')
  })

  it('parses --flag=value pairs, camel-casing --parent-code', () => {
    const parsed = parseSeedAssemblyArgs([
      '--name=Osu Assembly',
      '--code=OSO-001',
      '--parent-code=GA-REGION',
    ])
    expect(parsed.ok).toBe(true)
    if (parsed.ok) {
      expect(parsed.data.name).toBe('Osu Assembly')
      expect(parsed.data.code).toBe('OSO-001')
      expect(parsed.data.parentCode).toBe('GA-REGION')
    }
  })

  it('parentCode is undefined when --parent-code is absent', () => {
    const parsed = parseSeedAssemblyArgs(['--name', 'Osu Assembly', '--code', 'OSO-001'])
    expect(parsed.ok).toBe(true)
    if (parsed.ok) expect(parsed.data.parentCode).toBeUndefined()
  })

  it('rejects an unknown flag, naming it', () => {
    const parsed = parseSeedAssemblyArgs(['--bogus', 'x', '--name', 'Osu', '--code', 'OSO-001'])
    expect(parsed.ok).toBe(false)
    if (!parsed.ok) expect(parsed.errors.join(' ')).toContain('unknown flag --bogus')
  })

  it('rejects a duplicated flag by its command-line name', () => {
    const parsed = parseSeedAssemblyArgs([
      '--name',
      'Osu',
      '--code',
      'OSO-001',
      '--parent-code',
      'A-001',
      '--parent-code',
      'B-002',
    ])
    expect(parsed.ok).toBe(false)
    if (!parsed.ok)
      expect(parsed.errors.join(' ')).toContain('--parent-code was given more than once')
  })

  it('rejects a malformed --code through the schema, naming --code', () => {
    const parsed = parseSeedAssemblyArgs(['--name', 'Osu', '--code', 'accra'])
    expect(parsed.ok).toBe(false)
    if (!parsed.ok) expect(parsed.errors.join(' ')).toContain('--code')
  })

  it('rejects a 2-char --code at the gate, naming --code (lower-bound pin)', () => {
    // Pins the CODE_PATTERN lower bound at the gate: a {2,20} drift fails here.
    const parsed = parseSeedAssemblyArgs(['--name', 'Osu', '--code', 'AB'])
    expect(parsed.ok).toBe(false)
    if (!parsed.ok) expect(parsed.errors.join(' ')).toContain('--code')
  })

  it('accepts a 20-char --code (upper-bound pin)', () => {
    // Pins the CODE_PATTERN upper bound at the gate: a {3,19} drift fails here.
    const parsed = parseSeedAssemblyArgs(['--name', 'Osu', '--code', 'A'.repeat(20)])
    expect(parsed.ok).toBe(true)
    if (parsed.ok) expect(parsed.data.code).toBe('A'.repeat(20))
  })
})

// Story 1.6 retrofit pins. The live create path needs a real replica set (the
// spec's documented manual check), so these pin the retrofit CONTRACT at the
// source level — the same wiring-pin pattern as the package.json test above:
// the create must route through core/audit's mutate() with the system:bootstrap
// actor, join the session into insertAssembly, and stamp the new Assembly's id
// onto the audit row. A revert to the pre-1.6 direct insert fails these.
describe('seed:assembly audit retrofit (Story 1.6) — source wiring pin', () => {
  const source = readFileSync(new URL('./seed-assembly.ts', import.meta.url), 'utf8')

  it('routes the create through core/audit mutate() with the system:bootstrap actor', () => {
    expect(source).toContain("await import('../core/audit.ts')")
    expect(source).toContain('await mutate(')
    expect(source).toContain("actor: 'system:bootstrap'")
    expect(source).toContain("action: 'assembly.create'")
  })

  it('joins the transaction session into insertAssembly and stamps the new Assembly id', () => {
    expect(source).toContain('{ session: tx.session }')
    expect(source).toContain('tx.stamp(')
    expect(source).toContain('assemblyId: inserted.assembly.assemblyId')
  })

  it('probes the unique code before mutating, so a re-run never opens a transaction', () => {
    // The already-seeded report must short-circuit before mutate() runs.
    const probeIndex = source.indexOf('const existing = await collection.findOne({ code })')
    const mutateIndex = source.indexOf('await mutate(')
    expect(probeIndex).toBeGreaterThan(-1)
    expect(mutateIndex).toBeGreaterThan(probeIndex)
  })

  it('the origin line reports the committed audit row, not a future promise', () => {
    expect(source).toContain('audit row committed in the same transaction')
    expect(source).not.toContain('audit stamping lands with Story 1.6')
  })
})
