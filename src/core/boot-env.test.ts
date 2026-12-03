import { spawnSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'

const APP_ENV_KEYS = ['ASSEMBLY_ID', 'MONGODB_URI', 'BETTER_AUTH_SECRET', 'AUTH_URL']

// Boot fail-fast wiring (spec 1.1 matrix row 2): next.config.ts must call
// loadEnv() at evaluation, so a child Node process that evaluates it with the
// app env scrubbed dies non-zero naming every missing key — the exact gate
// `next build`/`dev`/`start` inherit. Regression guard: deleting the loadEnv()
// call from next.config.ts makes this fail.
describe('boot env gate — next.config.ts refuses to load without env', () => {
  it('exits non-zero naming every missing app var', () => {
    // Plain string map: Next's NodeJS.ProcessEnv augmentation requires NODE_ENV,
    // which a scrubbed environment deliberately does not have.
    const scrubbed: Record<string, string> = {}
    for (const [key, value] of Object.entries(process.env)) {
      if (value !== undefined && !APP_ENV_KEYS.includes(key)) scrubbed[key] = value
    }
    // Node 22 needs the flag for TS type-stripping; Node 23+ enables it by default.
    const nodeMajor = Number(process.versions.node.split('.')[0])
    const args = [
      ...(nodeMajor < 23 ? ['--experimental-strip-types'] : []),
      'next.config.ts',
    ]
    const result = spawnSync(process.execPath, args, {
      cwd: process.cwd(),
      // Cast: ProcessEnv's NODE_ENV requirement is a type-level quirk; the whole
      // point is handing the child an environment without the app keys.
      env: scrubbed as NodeJS.ProcessEnv,
      encoding: 'utf8',
    })
    const output = `${result.stdout ?? ''}${result.stderr ?? ''}`
    expect(result.status, output).not.toBe(0)
    expect(output).toMatch(/Invalid environment/)
    for (const key of APP_ENV_KEYS) {
      expect(output, output).toContain(key)
    }
  })
})
