// Must stay first: patches require('typescript') -> @typescript/typescript6 (TS 6 JS API)
// for everything the ESLint process loads (see file for rationale).
import './eslint-ts6-alias.mjs'

import { readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import nextConfig from 'eslint-config-next/core-web-vitals'
import importX from 'eslint-plugin-import-x'
import { createTypeScriptImportResolver } from 'eslint-import-resolver-typescript'

const root = dirname(fileURLToPath(import.meta.url))

// Feature-sliced boundaries (AD-2): discover existing feature areas so every one
// of them is walled off from its siblings and from core, now and as they land.
const featureAreas = readdirSync(join(root, 'src/features'), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)

// AD-12: design tokens in app/globals.css are the only colors; no hex literals
// anywhere else (spec 1.1 edge-case "Hex drift"). Unanchored so Tailwind
// arbitrary-value classes (`text-[#D9A22B]`) are caught; the boundary guards
// (no hex char / word char before, word end after) keep SVG fragments like
// `url(#icon-star)` and longer hashes from matching.
const HEX_PATTERN = '(?<![0-9a-zA-Z])#(?:[\\da-fA-F]{3,4}|[\\da-fA-F]{6}|[\\da-fA-F]{8})\\b'
const HEX_MESSAGE =
  'Hex color literals are banned outside app/globals.css — use design tokens (AD-12).'
const HEX_BAN = [
  { selector: `Literal[value=/${HEX_PATTERN}/]`, message: HEX_MESSAGE },
  { selector: `TemplateElement[value.raw=/${HEX_PATTERN}/]`, message: HEX_MESSAGE },
]

// Story 1.5 — FR-3 scope invariant: dark "Electric Ink" is /ops-only, so
// data-theme may appear in exactly one file: app/(ops)/layout.tsx. Same
// mechanism as the hex ban (no-restricted-syntax), scoped to app/** and
// src/**: a JSX attribute or a string literal carrying the attribute anywhere
// else under app/ or src/ is an error. The (ops)-layout override below
// re-declares the surviving selectors (hex, plus locale-money since the
// spec 1.7 review), so those bans survive there while the scope ban steps
// aside.
const DATA_THEME_MESSAGE =
  'data-theme is scoped to /ops — it belongs in app/(ops)/layout.tsx only (spec 1.5 FR-3).'
const DATA_THEME_BAN = [
  { selector: 'JSXAttribute[name.name="data-theme"]', message: DATA_THEME_MESSAGE },
  { selector: 'Literal[value="data-theme"]', message: DATA_THEME_MESSAGE },
]

// Story 1.7 review — mechanical enforcement of the sole-renderer invariant
// (spec 1.7 Never rule): `Intl.NumberFormat` references/construction and
// `.toLocaleString()` calls are the two ways money drifts into
// locale-dependent formatting. core/money.ts hand-rolls the rendering, so no
// file needs an override. Sibling locale methods are different property
// names and stay allowed — `toLocaleDateString` powers the TZ-independence
// oracle in src/core/time.test.ts. Test files stay exempt via the existing
// ignores (they embed deliberate violations as lint-probe fixtures).
const LOCALE_MONEY_MESSAGE =
  'Locale money formatting is banned — core/money.formatCedis is the only money renderer (spec 1.7 Never rule).'
const LOCALE_MONEY_BAN = [
  {
    // Covers both `new Intl.NumberFormat(...)` and a bare `Intl.NumberFormat`
    // reference (the new-expression callee is the same MemberExpression).
    selector: 'MemberExpression[object.name="Intl"][property.name="NumberFormat"]',
    message: LOCALE_MONEY_MESSAGE,
  },
  {
    selector: 'CallExpression[callee.type="MemberExpression"][callee.property.name="toLocaleString"]',
    message: LOCALE_MONEY_MESSAGE,
  },
]

// Story 1.6 — the driver-import ban (AD-4): runtime `mongodb`/`mongoose`
// imports live in exactly three places — src/core/db.ts (the client/db
// singleton), src/core/assembly.ts (its runtime ObjectId import IS the AD-13
// stringification boundary, shipped and reviewed in 1.8), and test files.
// The rule pins today's surface, not an ideal (spec 1.6 Design Notes): the
// static-import ban below (`no-restricted-imports`, allowTypeImports) plus
// the runtime-import selectors here — `import('mongodb')` is a runtime import
// too, and a bypass has to be structurally impossible, not a discipline.
// Type-only imports are erased and allowed anywhere (the rule skips
// `import type` and all-type-specifier imports; a mixed import still fires —
// its value half IS a runtime import). core/repositories.ts and every later
// core module come through core/db's ObjectId surface instead.
//
// The syntax ban covers every static form lint can see: literal dynamic
// imports, `require('mongodb'|'mongoose'|…/…)` calls, SUBPATH imports
// (`mongodb/…` — bare names stay in the no-restricted-imports paths rule,
// which carries the db.ts/assembly.ts ignores and allowTypeImports, so a
// bare-name syntax selector would false-positive on the sanctioned files),
// and NON-LITERAL dynamic imports (`import(variable)`) — a computed specifier
// cannot be statically checked, so it is refused outright (the orchestrator
// verified zero exist in src/, app/ and e2e/). createRequire/eval remain
// beyond lint's reach: the ban is MAXIMAL, not absolute — the sanctioned-
// files ignores and the type-only erasure are the only carve-outs by design.
const DRIVER_MESSAGE =
  'Runtime mongodb/mongoose imports are confined to src/core/db.ts, src/core/assembly.ts and test files (AD-4, Story 1.6) — reach Mongo through core/db (getMongoClient/getDb) or core/db\'s ObjectId surface; type-only imports are allowed anywhere.'
const DRIVER_DYNAMIC_MESSAGE =
  'Dynamic imports with computed specifiers cannot be statically checked, so the mongodb/mongoose ban refuses them outright (AD-4, Story 1.6) — import the driver through a literal specifier or, better, through core/db\'s sanctioned surface. (createRequire/eval remain beyond lint\'s reach: the ban is maximal, not absolute.)'
const DRIVER_SYNTAX_BAN = [
  { selector: 'ImportExpression[source.value="mongodb"]', message: DRIVER_MESSAGE },
  { selector: 'ImportExpression[source.value="mongoose"]', message: DRIVER_MESSAGE },
  // require('mongodb' | 'mongoose' | '<driver>/…') — the CJS form is a
  // runtime import too.
  {
    selector: 'CallExpression[callee.name="require"][arguments.0.value=/^(mongodb|mongoose)(\\/|$)/]',
    message: DRIVER_MESSAGE,
  },
  // Subpath imports ONLY (mongodb/…, mongoose/…): bare names stay in the
  // no-restricted-imports paths rule — that rule carries the db.ts/
  // assembly.ts ignores and allowTypeImports, and a bare-name syntax
  // selector would false-positive on the sanctioned files.
  {
    selector: 'ImportDeclaration[importKind!="type"][source.value=/^(mongodb|mongoose)\\//]',
    message: DRIVER_MESSAGE,
  },
  // Non-literal dynamic import (import(variable), import(template), …):
  // the specifier cannot be statically checked, so it is refused.
  { selector: 'ImportExpression[source.type!="Literal"]', message: DRIVER_DYNAMIC_MESSAGE },
]

const config = [
  {
    ignores: [
      '.next/**',
      'coverage/**',
      'node_modules/**',
      'next-env.d.ts',
      'eslint-ts6-alias.mjs',
    ],
  },
  ...nextConfig,
  {
    files: ['**/*.{ts,tsx,js,jsx,mjs,cjs}'],
    // Test files embed deliberate hex/boundary violations as lint-probe fixture
    // code (see src/core/env.test.ts); exempt only the hex ban there.
    ignores: ['**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': ['error', ...HEX_BAN, ...LOCALE_MONEY_BAN, ...DRIVER_SYNTAX_BAN],
    },
  },
  {
    // Story 1.6 — the static half of the driver-import ban (AD-4): runtime
    // mongodb/mongoose imports fail everywhere except the two sanctioned core
    // files and test files (the ignores below). allowTypeImports erases the
    // boundary's type-only half — `import type { … } from 'mongodb'` and
    // all-type-specifier imports pass; a mixed import still fires because its
    // value half is a runtime import. The dynamic half
    // (`import('mongodb')`) rides DRIVER_SYNTAX_BAN in the no-restricted-syntax
    // blocks above — this rule cannot see ImportExpressions.
    files: ['**/*.{ts,tsx,js,jsx,mjs,cjs}'],
    ignores: ['**/*.test.{ts,tsx}', 'src/core/db.ts', 'src/core/assembly.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'mongodb', message: DRIVER_MESSAGE, allowTypeImports: true },
            { name: 'mongoose', message: DRIVER_MESSAGE, allowTypeImports: true },
          ],
        },
      ],
    },
  },
  {
    files: ['**/*.{ts,tsx,js,jsx,mjs,cjs}'],
    plugins: {
      'import-x': importX,
    },
    settings: {
      'import-x/resolver-next': [createTypeScriptImportResolver({ project: false })],
    },
    rules: {
      'import-x/no-restricted-paths': [
        'error',
        {
          basePath: root,
          zones: [
            // core is the shared kernel: it never imports a feature (AD-2).
            { target: './src/core', from: './src/features' },
            // the migration CLI shares core/repos only — never feature internals (AD-18).
            { target: './src/migration', from: './src/features' },
            // features never import each other's internals; go through core (AD-2).
            ...featureAreas.map((area) => ({
              target: `./src/features/${area}`,
              from: './src/features',
              except: [area],
            })),
          ],
        },
      ],
    },
  },
  {
    // Story 1.5 — data-theme scope ban (FR-3), hex ban carried along so a
    // single rule entry covers both invariants under app/ and src/; the
    // Story 1.6 driver-ban selectors ride along the same way (a later
    // no-restricted-syntax entry replaces the generic block's for matching
    // files — the ban list must stay complete here or the dynamic-import
    // ban would silently vacate app/ and src/). Test files carry deliberate
    // violations as lint-probe fixtures, so the generic block's exemption
    // applies here too.
    files: ['app/**/*.{ts,tsx,js,jsx,mjs,cjs}', 'src/**/*.{ts,tsx,js,jsx,mjs,cjs}'],
    ignores: ['**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...HEX_BAN,
        ...DATA_THEME_BAN,
        ...LOCALE_MONEY_BAN,
        ...DRIVER_SYNTAX_BAN,
      ],
    },
  },
  {
    // The single sanctioned home of data-theme (spec 1.5 Boundaries): the
    // scope ban steps aside for this one file; the hex ban, the
    // locale-money ban (spec 1.7 review) and the driver ban (Story 1.6)
    // survive — the override carves out only the ban being set aside.
    files: ['app/(ops)/layout.tsx'],
    ignores: ['**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': ['error', ...HEX_BAN, ...LOCALE_MONEY_BAN, ...DRIVER_SYNTAX_BAN],
    },
  },
]

export default config
