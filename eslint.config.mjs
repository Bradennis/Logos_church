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
// anywhere else (spec 1.1 edge-case "Hex drift").
const HEX_SELECTOR = 'Literal[value=/^#(?:[\\da-fA-F]{3,4}|[\\da-fA-F]{6}|[\\da-fA-F]{8})$/]'
const HEX_MESSAGE =
  'Hex color literals are banned outside app/globals.css — use design tokens (AD-12).'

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
    plugins: {
      'import-x': importX,
    },
    settings: {
      'import-x/resolver-next': [createTypeScriptImportResolver({ project: false })],
    },
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: HEX_SELECTOR,
          message: HEX_MESSAGE,
        },
      ],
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
]

export default config
