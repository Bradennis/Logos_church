// Story 1.6 — the driver-import ban (AD-4), proven with the REAL flat config
// via the 1.5/1.7 lintTextProbe pattern (same EPERM-retry discipline as
// src/core/env.test.ts): runtime `mongodb`/`mongoose` imports fail in
// feature/app/migration files; the sanctioned core files (db.ts, assembly.ts)
// and test files pass; type-only imports — `import type` and all-type-
// specifier forms — pass everywhere, because they are erased; a mixed import
// still fails (its value half IS a runtime import); and every runtime form
// lint can see fails — literal dynamic imports, require() calls, SUBPATH
// imports, and even non-literal dynamic imports (computed specifiers cannot
// be statically checked, so they are refused) — a bypass has to be
// structurally impossible, not a discipline.
import { ESLint } from 'eslint'
import { beforeAll, describe, expect, it } from 'vitest'

// Uses the real flat config; probe paths are virtual but inside linted roots.
const eslint = new ESLint()

// On this Windows dev box, Defender file contention intermittently throws
// EPERM/EBUSY inside ESLint's config/plugin loading (observed ~1 in 9 runs;
// the same retry as src/core/env.test.ts). One retry settles environmental
// races without weakening the assertions: a genuinely broken rule or config
// still fails every test, loudly, on both attempts.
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

const DRIVER_IMPORT = "import { MongoClient } from 'mongodb'\nexport const c = MongoClient\n"
const DRIVER_TYPE_IMPORT =
  "import type { Collection } from 'mongodb'\nexport type C = Collection\n"

describe('driver-import ban — matrix row "Driver import": runtime imports fail outside the sanctioned files', () => {
  it('a feature file importing the driver errors with the named rule', async () => {
    const ruleIds = await ruleIdsFor('src/features/people/driver-probe.ts', DRIVER_IMPORT)
    expect(ruleIds).toContain('no-restricted-imports')
  })

  it('an app file importing the driver errors', async () => {
    const ruleIds = await ruleIdsFor('app/(shell)/dashboard/driver-probe.ts', DRIVER_IMPORT)
    expect(ruleIds).toContain('no-restricted-imports')
  })

  it('a migration file importing the driver errors', async () => {
    const ruleIds = await ruleIdsFor('src/migration/driver-probe.ts', DRIVER_IMPORT)
    expect(ruleIds).toContain('no-restricted-imports')
  })

  it('mongoose is banned with the same rule', async () => {
    const ruleIds = await ruleIdsFor(
      'src/features/people/mongoose-probe.ts',
      "import mongoose from 'mongoose'\nexport const m = mongoose\n",
    )
    expect(ruleIds).toContain('no-restricted-imports')
  })

  it('a dynamic import (import(\'mongodb\')) errors — the bypass is structural, not a discipline', async () => {
    const ruleIds = await ruleIdsFor(
      'src/features/people/dynamic-probe.ts',
      'export const load = () => import(\'mongodb\')\n',
    )
    expect(ruleIds).toContain('no-restricted-syntax')
  })

  it('a mixed import (value + type specifier) in a feature file errors — the value half is runtime', async () => {
    const ruleIds = await ruleIdsFor(
      'src/features/people/mixed-probe.ts',
      "import { ObjectId, type Collection } from 'mongodb'\nexport type C = Collection\n",
    )
    expect(ruleIds).toContain('no-restricted-imports')
  })
})

describe('driver-import ban — the sanctioned surface passes', () => {
  it('src/core/db.ts (the client/db singleton home) passes', async () => {
    const ruleIds = await ruleIdsFor('src/core/db.ts', DRIVER_IMPORT)
    expect(ruleIds).not.toContain('no-restricted-imports')
  })

  it('src/core/assembly.ts (the AD-13 ObjectId boundary) passes', async () => {
    const ruleIds = await ruleIdsFor('src/core/assembly.ts', DRIVER_IMPORT)
    expect(ruleIds).not.toContain('no-restricted-imports')
  })

  it('test files pass — they embed the driver deliberately', async () => {
    const ruleIds = await ruleIdsFor('src/core/some-thing.test.ts', DRIVER_IMPORT)
    expect(ruleIds).not.toContain('no-restricted-imports')
  })

  it('type-only imports pass ANYWHERE — erased at runtime', async () => {
    // `import type` form …
    expect(await ruleIdsFor('src/features/people/type-probe.ts', DRIVER_TYPE_IMPORT)).toEqual([])
    // … and the all-type-specifier inline form.
    expect(
      await ruleIdsFor(
        'src/features/people/inline-type-probe.ts',
        "import { type Collection } from 'mongodb'\nexport type C = Collection\n",
      ),
    ).toEqual([])
  })

  it('a clean file under the same rules passes (no false positives)', async () => {
    const ruleIds = await ruleIdsFor(
      'src/features/people/clean-probe.ts',
      [
        "import { createRepository } from '../../core/repositories'",
        "import { mutate } from '../../core/audit'",
        'export const repo = createRepository("people")',
        'export const write = () => mutate({ actor: "x", action: "y", entity: { collection: "people", assemblyId: null }, before: null, after: {} }, async () => undefined)',
      ].join('\n'),
    )
    expect(ruleIds).toEqual([])
  })
})

// The review-round widening: the ban covers every runtime form lint can see.
// Bare-name imports stay in the no-restricted-imports paths rule (which
// carries the sanctioned-file ignores and allowTypeImports), so these probes
// pin the syntax-side selectors: require() calls, subpath imports, and
// non-literal dynamic imports.
describe('driver-import ban — the widened syntax selectors', () => {
  it("require('mongodb') errors", async () => {
    const ruleIds = await ruleIdsFor(
      'src/features/people/require-probe.ts',
      "const { MongoClient } = require('mongodb')\nexport const c = MongoClient\n",
    )
    expect(ruleIds).toContain('no-restricted-syntax')
  })

  it("require('mongoose') errors", async () => {
    const ruleIds = await ruleIdsFor(
      'src/features/people/require-mongoose-probe.ts',
      "const m = require('mongoose')\nexport const x = m\n",
    )
    expect(ruleIds).toContain('no-restricted-syntax')
  })

  it("a require() of some other package does NOT error (the regex is driver-scoped)", async () => {
    const ruleIds = await ruleIdsFor(
      'src/features/people/require-other-probe.ts',
      "const { readFileSync } = require('node:fs')\nexport const r = readFileSync\n",
    )
    expect(ruleIds).not.toContain('no-restricted-syntax')
  })

  it("a subpath import ('mongodb/…') errors", async () => {
    const ruleIds = await ruleIdsFor(
      'src/features/people/subpath-probe.ts',
      "import * as driver from 'mongodb/bson'\nexport const d = driver\n",
    )
    expect(ruleIds).toContain('no-restricted-syntax')
  })

  it("a subpath mongoose import ('mongoose/…') errors", async () => {
    const ruleIds = await ruleIdsFor(
      'src/features/people/subpath-mongoose-probe.ts',
      "import * as m from 'mongoose/types'\nexport const x = m\n",
    )
    expect(ruleIds).toContain('no-restricted-syntax')
  })

  it('a type-only SUBPATH import passes — erased, same as bare type imports', async () => {
    const ruleIds = await ruleIdsFor(
      'src/features/people/subpath-type-probe.ts',
      "import type { Collection } from 'mongodb/bson'\nexport type C = Collection\n",
    )
    expect(ruleIds).not.toContain('no-restricted-syntax')
  })

  it('a non-literal dynamic import errors — computed specifiers cannot be checked', async () => {
    const ruleIds = await ruleIdsFor(
      'src/features/people/computed-dynamic-probe.ts',
      'export const load = (specifier: string) => import(specifier)\n',
    )
    expect(ruleIds).toContain('no-restricted-syntax')
  })

  it('a dynamic driver import under src/core errors too — the syntax ban has no core carve-out', async () => {
    const ruleIds = await ruleIdsFor(
      'src/core/dynamic-probe.ts',
      'export const load = () => import(\'mongodb\')\n',
    )
    expect(ruleIds).toContain('no-restricted-syntax')
  })

  it("a dynamic mongoose import errors — the literal selectors cover both drivers", async () => {
    const ruleIds = await ruleIdsFor(
      'src/features/people/dynamic-mongoose-probe.ts',
      'export const load = () => import(\'mongoose\')\n',
    )
    expect(ruleIds).toContain('no-restricted-syntax')
  })
})
