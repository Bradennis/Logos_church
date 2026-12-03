// TS 7 side-by-side alias (spec 1.1 pin: "TypeScript 7.0.x + @typescript/typescript6
// alias for ESLint"). The project compiles with typescript@7; typescript-eslint
// (and friends) still need the TypeScript 6 JS API. This module redirects every
// bare `require('typescript')` inside the ESLint process to @typescript/typescript6,
// which re-exports the full TS 6 API. It must be imported BEFORE anything that
// loads the TypeScript API — eslint.config.mjs imports it first. tsc/Next are
// separate processes and keep typescript@7.
import Module from 'node:module'

const resolveFilename = Module._resolveFilename
Module._resolveFilename = function (request, ...rest) {
  if (request === 'typescript') {
    return resolveFilename.call(this, '@typescript/typescript6', ...rest)
  }
  return resolveFilename.call(this, request, ...rest)
}
