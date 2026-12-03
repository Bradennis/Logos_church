import { ESLint } from 'eslint'
import { beforeAll, describe, expect, it } from 'vitest'
import { env, loadEnv, type Env } from './env'

// Spec 1.1 I/O matrix, one test per row.

const VALID_RAW: Record<string, string> = {
  ASSEMBLY_ID: 'assembly-acra-001',
  MONGODB_URI: 'mongodb+srv://user:pass@cluster.mongodb.net/logos?replicaSet=rs0',
  BETTER_AUTH_SECRET: 'a-sufficiently-long-dev-secret-value',
  AUTH_URL: 'https://app.example.org',
}

describe('env schema — row 1: boot with valid env', () => {
  it('parses a complete environment into typed values', () => {
    const parsed: Env = loadEnv(VALID_RAW)
    expect(parsed.ASSEMBLY_ID).toBe('assembly-acra-001')
    expect(parsed.AUTH_URL).toBe('https://app.example.org')
  })

  it('the process env seen under test parses at module import', () => {
    expect(env.MONGODB_URI).toMatch(/^mongodb/)
  })
})

describe('env schema — row 2: boot with a missing var fails fast, naming the key', () => {
  for (const key of Object.keys(VALID_RAW)) {
    it(`missing ${key} throws naming ${key}`, () => {
      const raw = { ...VALID_RAW }
      delete raw[key]
      expect(() => loadEnv(raw)).toThrowError(new RegExp(key))
    })
  }

  it('empty string counts as missing (no silent default)', () => {
    expect(() => loadEnv({ ...VALID_RAW, ASSEMBLY_ID: '' })).toThrowError(/ASSEMBLY_ID/)
  })
})

describe('env schema — MONGODB_URI must name a database', () => {
  it('rejects a bare-host URI, naming MONGODB_URI', () => {
    expect(() =>
      loadEnv({ ...VALID_RAW, MONGODB_URI: 'mongodb://localhost:27017' }),
    ).toThrowError(/MONGODB_URI/)
  })

  it('rejects an empty database segment', () => {
    expect(() =>
      loadEnv({ ...VALID_RAW, MONGODB_URI: 'mongodb://localhost:27017/' }),
    ).toThrowError(/MONGODB_URI/)
  })

  it('accepts a normal Atlas-style URI with query options', () => {
    expect(() =>
      loadEnv({
        ...VALID_RAW,
        MONGODB_URI:
          'mongodb+srv://user:pass@cluster0.abc.mongodb.net/logos_chm?retryWrites=true&w=majority',
      }),
    ).not.toThrow()
  })
})

describe('lint rules — rows 3 & 4: hex drift and boundary breach fail lint', () => {
  // Uses the real flat config; probe paths are virtual but inside linted roots.
  const eslint = new ESLint()

  // On this Windows dev box, Defender file contention intermittently throws
  // EPERM/EBUSY inside ESLint's config/plugin loading (observed ~1 in 9 runs;
  // spec 1.1 notes the same class of rename races on pnpm installs). One retry
  // settles environmental races without weakening the assertions: a genuinely
  // broken rule or config still fails every test, loudly, on both attempts.
  async function lintTextProbe(filePath: string, code: string) {
    try {
      return await eslint.lintText(code, { filePath })
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 500))
      return eslint.lintText(code, { filePath })
    }
  }

  beforeAll(async () => {
    // Warm-up: load flat config/plugins once so no single test pays cold start.
    // A broken config must not die silently here — swallow the error and let the
    // real assertions below surface it as explicit test failures, not skips.
    await lintTextProbe('src/core/warmup-probe.ts', 'export {}\n').catch(() => {})
  }, 120_000)

  async function ruleIdsFor(filePath: string, code: string): Promise<(string | null)[]> {
    const [result] = await lintTextProbe(filePath, code)
    return result.messages.map((m) => m.ruleId)
  }

  it('a hex literal in an app component file errors with the named rule', async () => {
    const ruleIds = await ruleIdsFor(
      'app/(shell)/dashboard/hex-probe.tsx',
      "export const DRIFT = '#D9A22B'\n",
    )
    expect(ruleIds).toContain('no-restricted-syntax')
  })

  it('a hex embedded in a longer string (Tailwind arbitrary value) errors', async () => {
    const ruleIds = await ruleIdsFor(
      'src/features/dashboard/hex-class-probe.tsx',
      "export const cls = 'text-[#D9A22B]'\n",
    )
    expect(ruleIds).toContain('no-restricted-syntax')
  })

  it('a hex inside a template literal errors', async () => {
    const ruleIds = await ruleIdsFor(
      'src/features/dashboard/hex-template-probe.tsx',
      'export const css = `linear-gradient(#C6FF3D, black)`\n',
    )
    expect(ruleIds).toContain('no-restricted-syntax')
  })

  it('core importing a feature errors with the named zone rule', async () => {
    const ruleIds = await ruleIdsFor(
      'src/core/boundary-probe.ts',
      "import '../features/dashboard'\n",
    )
    expect(ruleIds).toContain('import-x/no-restricted-paths')
  })

  it('feature importing a sibling feature errors with the named zone rule', async () => {
    const ruleIds = await ruleIdsFor(
      'src/features/dashboard/sibling-probe.ts',
      "import '../ops'\n",
    )
    expect(ruleIds).toContain('import-x/no-restricted-paths')
  })

  it('clean files under the same rules pass (no false positives)', async () => {
    const ruleIds = await ruleIdsFor(
      'src/features/dashboard/clean-probe.ts',
      [
        "import { env } from '../../core/env'",
        'export const assembly = env.ASSEMBLY_ID',
        // # followed by non-hex text must not match the widened hex rule.
        'export const svg = \'<use href="url(#icon-star)" /><path mask="url(#grad1)" />\'',
        'export const anchor = "See section #members and query ?ref=posts#notes-2024"',
      ].join('\n'),
    )
    expect(ruleIds).toEqual([])
  })
})
