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
const ROOT = process.cwd()
const APP_DIR = join(ROOT, 'app')
const SRC_DIR = join(ROOT, 'src')
const THEME_ATTR = 'data-theme'
const RULE = 'no-restricted-syntax'
const LAYOUT_FILE = /^layout\.(ts|tsx|js|jsx|mjs)$/
// Mirrors the lint config's test-file exemption: *.test.* files carry
// deliberate violations as fixtures and are not part of the scan.
const TEST_FILE = /\.test\.(ts|tsx)$/
const SOURCE_FILE = /\.(ts|tsx|js|jsx|mjs|cjs)$/

// Probe snippets for the lint rule, deliberately carrying the attribute. The
// hex ban is repo-wide except *.test.* files and this spec embeds no hex
// (AD-12); only the data-theme ban is app/src-scoped, and this file sits
// outside both roots.
const JSX_PROBE =
  'export default function Probe() {\n  return <div data-theme="dark">probe</div>\n}\n'
const LITERAL_PROBE = "export const SHAPE = 'data-theme'\n"
// Assembled, never written whole: the hex-literal probe must not put a
// hex-shaped literal in this spec's own source (the hex ban applies here).
const HEX_PROBE = ["export const DRIFT = '#", '0A0C12', "'"].join('')

// Shapes that SET the attribute, mirroring the lint rule's two selectors: a
// JSX attribute assignment, or the attribute name as a string literal
// (setAttribute / object key). Prose mentions are not the invariant —
// (shell)/layout.tsx documents in a comment that it sets no theme.
const SETS_ATTR_JSX = /data-theme\s*=/
const SETS_ATTR_LITERAL = /["'`]data-theme["'`]/

// Comment stripper for the scan: comments never carry the invariant, so
// strip // and /* */ before matching. Naive by design (string-unaware): a
// string swallowing a `//` can only hide matches later on the same line.
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ')
}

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

/** Every non-test source file under dir/, slash-relative to the repo root. */
function sourceFiles(dir: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...sourceFiles(full))
    else if (SOURCE_FILE.test(entry.name) && !TEST_FILE.test(entry.name)) {
      out.push(relative(ROOT, full).split(sep).join('/'))
    }
  }
  return out
}

function frozenToken(source: string, name: string): string {
  const match = source.match(new RegExp(`--${name}:\\s*(#[0-9A-Fa-f]{6})`))
  if (!match) throw new Error(`the frozen ${name} token must exist in tokens.css`)
  return match[1]
}

test.describe('FR-3 theming scope — dark is /ops-only', () => {
  // Expected values anchor to the handoff ground truth (design-handoff/
  // tokens.css, :root + dark block), NOT to app/globals.css: the pin then
  // fails if the served CSS drifts from either side. Parsed in beforeAll so
  // a broken anchor fails this test, not the whole file load unattributed.
  // The font expectations match the family name inside the resolved --font-ui
  // stack (Sora light / Space Grotesk dark), whether the computed custom
  // property reports the substituted stack or the var() reference.
  let LIGHT: { page: string; card: string; font: RegExp }
  let DARK: { page: string; card: string; font: RegExp }

  test.beforeAll(() => {
    const tokensCss = readFileSync(join(ROOT, 'design-handoff', 'tokens.css'), 'utf8')
    const darkStart = tokensCss.search(/\[data-theme="dark"\]\s*\{/)
    if (darkStart < 0) throw new Error('design-handoff/tokens.css must carry the dark block')
    const lightCss = tokensCss.slice(0, darkStart)
    const darkCss = tokensCss.slice(darkStart)
    LIGHT = {
      page: frozenToken(lightCss, 'color-page'),
      card: frozenToken(lightCss, 'color-card'),
      font: /sora/i,
    }
    DARK = {
      page: frozenToken(darkCss, 'color-page'),
      card: frozenToken(darkCss, 'color-card'),
      font: /grotesk/i,
    }
  })

  test('(a) source-scan: only app/(ops)/layout.tsx sets data-theme, app-wide and src-wide', () => {
    const files = [...sourceFiles(APP_DIR), ...sourceFiles(SRC_DIR)]
    const layouts = files.filter((file) => LAYOUT_FILE.test(file.split('/').at(-1) ?? ''))
    // Staleness guard: the scan must actually see the route-group layouts.
    expect(layouts).toContain('app/(shell)/layout.tsx')
    expect(layouts).toContain('app/(ops)/layout.tsx')
    const themed = files.filter((file) => {
      const source = stripComments(readFileSync(join(ROOT, file), 'utf8'))
      return SETS_ATTR_JSX.test(source) || SETS_ATTR_LITERAL.test(source)
    })
    expect(themed).toEqual(['app/(ops)/layout.tsx'])
    // The sanctioned file sets the dark value specifically (FR-3 wording).
    const wrapper = readFileSync(join(ROOT, 'app/(ops)/layout.tsx'), 'utf8')
    expect(wrapper).toContain(`${THEME_ATTR}="dark"`)
    // The surface classes the dark swap depends on (spec 1.5 Design Notes):
    // dropping one would ship a light /ops with every gate green.
    const wrapperClass = wrapper.match(/className="([^"]*)"/)?.[1] ?? ''
    for (const cls of ['bg-page', 'font-ui', 'text-ink-900']) {
      expect(wrapperClass.split(' '), `the wrapper must carry ${cls}`).toContain(cls)
    }
  })

  test('(b) lint probe: the attribute errors outside (ops), not inside it', async () => {
    // src/core/env.test.ts precedent: the REAL flat config via ESLint.lintText
    // with virtual in-root paths.
    async function lintTextProbe(filePath: string, code: string) {
      const run = () =>
        execFileAsync(process.execPath, ['--input-type=module', '-e', PROBE_MODULE, filePath, code])
      try {
        const { stdout } = await run()
        return JSON.parse(stdout) as [string | null, number][]
      } catch (firstError) {
        // Retry only the documented Windows Defender race (the unit probe's
        // precedent); any other failure rethrows immediately instead of
        // being masked by a retry, and a failing retry keeps the first
        // error as cause so a genuine failure is never swallowed.
        const errno = (firstError as NodeJS.ErrnoException).code
        if (errno !== 'EPERM' && errno !== 'EBUSY') throw firstError
        await new Promise((resolve) => setTimeout(resolve, 500))
        try {
          const { stdout } = await run()
          return JSON.parse(stdout) as [string | null, number][]
        } catch {
          throw new Error(`lint probe failed twice for ${filePath}`, { cause: firstError })
        }
      }
    }

    // Severity 2 pinned, not just the ruleId: a warn-level ban would pass
    // the probe vacuously.
    const shellJsx = await lintTextProbe('app/(shell)/layout.tsx', JSX_PROBE)
    expect(shellJsx).toContainEqual([RULE, 2])
    const shellLiteral = await lintTextProbe('app/(shell)/page.tsx', LITERAL_PROBE)
    expect(shellLiteral).toContainEqual([RULE, 2])
    const srcProbe = await lintTextProbe('src/components/ui/probe.tsx', JSX_PROBE)
    expect(srcProbe).toContainEqual([RULE, 2])

    const opsJsx = await lintTextProbe('app/(ops)/layout.tsx', JSX_PROBE)
    expect(
      opsJsx.filter(([, severity]) => severity === 2),
      'the (ops) layout override must keep the file error-free',
    ).toEqual([])
    // Positive control for the override's stated claim: the hex ban
    // survives there, so the probe really ran against that path.
    const opsHex = await lintTextProbe('app/(ops)/layout.tsx', HEX_PROBE)
    expect(opsHex).toContainEqual([RULE, 2])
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

    // Both sides uppercased: a lowercase reformat of tokens.css must not
    // false-red the pin.
    const light = await tokens()
    expect(light.page.toUpperCase()).toBe(LIGHT.page.toUpperCase())
    expect(light.card.toUpperCase()).toBe(LIGHT.card.toUpperCase())
    expect(light.font).toMatch(LIGHT.font)

    await page.evaluate(() => {
      document.documentElement.setAttribute('data-theme', 'dark')
    })
    const dark = await tokens()
    expect(dark.page.toUpperCase()).toBe(DARK.page.toUpperCase())
    expect(dark.card.toUpperCase()).toBe(DARK.card.toUpperCase())
    expect(dark.font).toMatch(DARK.font)
    expect(dark.font).not.toMatch(LIGHT.font)
  })
})
