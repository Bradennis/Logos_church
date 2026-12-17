// Story 1.5 — per-route theming pins (FR-3: /ops dark "Electric Ink", every
// other route light "Midnight Frost", always). Owner decision 2026-12-17:
// epic-1's computed-token-diff e2e obligation is satisfied by anonymous
// spirit-level pins — source-scan + lint probe + computed-token flip; the
// literal route-vs-route diff defers to the owner's test-infra decision
// (deferred-work entry). Anonymous and DB-free like the 1.3 crawl: /login is
// the public page, and nothing here touches Mongo or credentials.
import { execFile } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { promisify } from 'node:util'
import { expect, test } from '@playwright/test'

const execFileAsync = promisify(execFile)

const BASE = 'http://localhost:3000'
const APP_DIR = join(process.cwd(), 'app')
const THEME_ATTR = 'data-theme'
const LAYOUT_FILE = /^layout\.(ts|tsx|js|jsx|mjs)$/

// Frozen expected values are PARSED from the frozen token file itself (the
// hex ban keeps this spec hex-free, AD-12) — so the pin asserts the served
// CSS computes to exactly what app/globals.css declares, in both blocks.
// The font assertion matches the family name inside the resolved --font-ui
// stack (Sora light / Space Grotesk dark), whether the computed custom
// property reports the substituted stack or the var() reference.
const globalsCss = readFileSync(join(process.cwd(), 'app', 'globals.css'), 'utf8')
// Anchor on the block opener: the bare selector also appears inside the
// @custom-variant line, so splitting on it alone would cut before @theme.
const darkBlockStart = globalsCss.search(/\[data-theme="dark"\]\s*\{/)
if (darkBlockStart < 0) throw new Error('globals.css must carry the frozen dark block')
const lightCss = globalsCss.slice(0, darkBlockStart)
const darkCss = globalsCss.slice(darkBlockStart)

function frozenToken(source: string, name: string): string {
  const match = source.match(new RegExp(`--${name}:\\s*(#[0-9A-Fa-f]{6})`))
  if (!match) throw new Error(`the frozen ${name} token must exist in globals.css`)
  return match[1]
}

const LIGHT = {
  page: frozenToken(lightCss, 'color-page'),
  card: frozenToken(lightCss, 'color-card'),
  font: /sora/i,
}
const DARK = {
  page: frozenToken(darkCss, 'color-page'),
  card: frozenToken(darkCss, 'color-card'),
  font: /grotesk/i,
}

// Probe snippets for the lint rule, deliberately carrying the attribute (the
// hex ban does not apply outside app/**, and this file is not under app/).
const JSX_PROBE =
  'export default function Probe() {\n  return <div data-theme="dark">probe</div>\n}\n'
const LITERAL_PROBE = "export const SHAPE = 'data-theme'\n"

// Shapes that SET the attribute, mirroring the lint rule's two selectors: a
// JSX attribute assignment, or the attribute name as a string literal
// (setAttribute / object key). Prose mentions are not the invariant —
// (shell)/layout.tsx documents in a comment that it sets no theme.
const SETS_ATTR_JSX = /data-theme\s*=/
const SETS_ATTR_LITERAL = /["'`]data-theme["'`]/

// Runs the REAL flat config's ESLint in a child Node process: inside the
// Playwright worker, eslint-plugin-react's `require('eslint/package.json')`
// interop resolves undefined and config loading dies — the CLI and the
// vitest suite prove the same config is healthy outside the worker.
const PROBE_MODULE = [
  "import { ESLint } from 'eslint';",
  'const eslint = new ESLint();',
  'const [filePath, code] = process.argv.slice(1);',
  'const [result] = await eslint.lintText(code, { filePath });',
  'process.stdout.write(JSON.stringify(result.messages.map((m) => [m.ruleId, m.severity])));',
].join('\n')

/** Every layout file under app/, as slash-relative paths from app/. */
function appLayouts(dir = APP_DIR): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...appLayouts(full))
    else if (LAYOUT_FILE.test(entry.name)) {
      out.push(relative(APP_DIR, full).split(sep).join('/'))
    }
  }
  return out
}

test.describe('FR-3 theming scope — dark is /ops-only', () => {
  test('(a) source-scan: among app/**/layout.tsx only (ops) carries data-theme', () => {
    const layouts = appLayouts()
    // Staleness guard: the scan must actually see the route-group layouts.
    expect(layouts).toContain('(shell)/layout.tsx')
    expect(layouts).toContain('(ops)/layout.tsx')
    const themed = layouts.filter((file) => {
      const source = readFileSync(join(APP_DIR, file), 'utf8')
      return SETS_ATTR_JSX.test(source) || SETS_ATTR_LITERAL.test(source)
    })
    expect(themed).toEqual(['(ops)/layout.tsx'])
    // The sanctioned file sets the dark value specifically (FR-3 wording).
    expect(readFileSync(join(APP_DIR, themed[0]), 'utf8')).toContain(`${THEME_ATTR}="dark"`)
  })

  test('(b) lint probe: the attribute errors outside (ops), not inside it', async () => {
    // src/core/env.test.ts precedent: the REAL flat config via ESLint.lintText
    // with virtual in-root paths; the single retry mirrors the unit probe's
    // Windows Defender race handling (config/plugin loading, ~1 in 9 runs).
    async function lintTextProbe(filePath: string, code: string) {
      const run = () =>
        execFileAsync(process.execPath, ['--input-type=module', '-e', PROBE_MODULE, filePath, code])
      try {
        const { stdout } = await run()
        return JSON.parse(stdout) as [string | null, number][]
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 500))
        const { stdout } = await run()
        return JSON.parse(stdout) as [string | null, number][]
      }
    }

    const shellJsx = await lintTextProbe('app/(shell)/layout.tsx', JSX_PROBE)
    expect(shellJsx.map(([ruleId]) => ruleId)).toContain('no-restricted-syntax')
    const shellLiteral = await lintTextProbe('app/(shell)/page.tsx', LITERAL_PROBE)
    expect(shellLiteral.map(([ruleId]) => ruleId)).toContain('no-restricted-syntax')

    const opsJsx = await lintTextProbe('app/(ops)/layout.tsx', JSX_PROBE)
    expect(
      opsJsx.filter(([, severity]) => severity === 2),
      'the (ops) layout override must keep the file error-free',
    ).toEqual([])
  })

  test('(c) computed-token flip: the frozen dark block is live CSS, not dead', async ({
    page,
  }) => {
    await page.goto(`${BASE}/login`)
    const tokens = () =>
      page.evaluate(() => {
        const styles = getComputedStyle(document.documentElement)
        return {
          page: styles.getPropertyValue('--color-page').trim(),
          card: styles.getPropertyValue('--color-card').trim(),
          font: styles.getPropertyValue('--font-ui'),
        }
      })

    const light = await tokens()
    expect(light.page.toUpperCase()).toBe(LIGHT.page)
    expect(light.card.toUpperCase()).toBe(LIGHT.card)
    expect(light.font).toMatch(LIGHT.font)

    await page.evaluate(() => {
      document.documentElement.setAttribute('data-theme', 'dark')
    })
    const dark = await tokens()
    expect(dark.page.toUpperCase()).toBe(DARK.page)
    expect(dark.card.toUpperCase()).toBe(DARK.card)
    expect(dark.font).toMatch(DARK.font)
    expect(dark.font).not.toMatch(LIGHT.font)
  })
})
