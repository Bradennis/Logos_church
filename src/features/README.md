# features — one module per bounded area

Each `features/<area>/` owns `schemas.ts`, `actions.ts`, `service.ts`,
`queries.ts`, `components/` (AD-2). Only `actions`/`queries` + components may be
imported by `app/**`; never `service` internals or models.

Boundaries enforced by `eslint.config.mjs` (`import-x/no-restricted-paths`,
zones generated from the directories in this folder):

- no `features/<a>` → `features/<b>` imports — cross-feature needs go through `core/`
  or the registered ports (AD-16);
- no `core/**` → `features/**` imports.

`dashboard/` and `ops/` are placeholder roots from Story 1.1 so the sibling-zone
rule is live and lintable from day one; real content lands in later epics.
