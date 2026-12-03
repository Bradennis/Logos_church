---
title: '1.1 Greenfield scaffold with design tokens and architecture boundaries'
type: 'feature'
created: '2026-12-01'
status: 'done'
baseline_commit: '27831ca81706afc3a5ad3e99bd6928e57221fca6'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '_bmad-output/implementation-artifacts/epic-1-context.md'
  - '_bmad-output/planning-artifacts/architecture/architecture-Logos-ChM-2026-11-25/ARCHITECTURE-SPINE.md'
---

<frozen-after-approval>

## Intent

**Problem:** The repo holds only planning artifacts and the frozen design handoff — no application exists. Every later story needs the pinned stack, the handoff tokens as the single color source, and lint-enforced module boundaries in place on day one, or drift becomes permanent.

**Approach:** Scaffold the Next.js app at the repo root exactly per the spine's pinned stack (no create-next-app leftovers), mechanically convert `design-handoff/tailwind.theme.json` into Tailwind v4 `@theme` custom properties, add ESLint boundary rules, and install a fail-fast Zod env schema.

## Boundaries & Constraints

**Always:**
- Pins (verified on npm): Next 16.4.x (latest 16.4.6, App Router + Turbopack, `cacheComponents: true`), React 19.3.x, TypeScript 7.0.x + `@typescript/typescript6` alias for ESLint, Tailwind 4.3.x CSS-first, pnpm, Node 24, Zod 4.6.x, ESLint 9 flat config.
- Token conversion is mechanical (key→`--color-*`/`--font-*`/radius from `tailwind.theme.json`; dark values from its `darkColors` into `[data-theme="dark"]`); result reviewed against `design-handoff/tokens.css` then frozen. Never re-derive colors by eye.
- Fonts: Sora (light, default) and Space Grotesk (dark/ops) via `next/font`, exposed as `--font-*`.
- Skeleton dirs: `app/(shell)`, `app/(ops)`, `src/core/`, `src/features/`, `src/migration/`, `e2e/`.
- Env schema (Zod) validates at boot, fail-fast: `ASSEMBLY_ID`, `MONGODB_URI`, `BETTER_AUTH_SECRET` (+ `AUTH_URL`). Ship `.env.example`.
- Wordmark/UI copy uses "Logos"; GH₵ conventions apply later, not here.
- Deployment gate (owner decision 2026-12-01): **defer deploy** — scaffold, verify `pnpm build`/`lint`/`test` locally, commit to `main`; owner connects the church-owned GitHub remote + Vercel Hobby project; the deploy-to-HTTPS AC ships as a deferred checklist in Implementation Notes.
- Node runtime (owner decision 2026-12-01): install Node 24 on the dev machine via winget before scaffolding; pins stay at Node 24 (`engines`, `.nvmrc`).

**Never:**
- Never edit anything in `design-handoff/` (frozen ground truth).
- No auth, no proxy guard, no shell UI, no Mongo connection/mongoose usage yet (stories 1.2–1.4, 1.6).
- No hex literals anywhere outside `globals.css`; no `$` currency.
- No `app/api/**` routes. No CI workflow beyond what the user's deploy gate allows.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Boot with valid env | `.env.local` has all 4 vars | App boots, `pnpm build` succeeds | N/A |
| Boot missing a var | e.g. no `ASSEMBLY_ID` | Immediate startup failure naming the missing key | Fail-fast, non-zero exit, no silent default |
| Hex drift | `#D9A22B` in any component file | `pnpm lint` errors | Rule: hex literal ban outside `globals.css` |
| Boundary breach | `src/core/**` imports from `src/features/**` | `pnpm lint` errors | `import/no-restricted-paths` zones |

</frozen-after-approval>

## Code Map

Greenfield: repo root contains only `design-handoff/` (read-only), `_bmad-output/`, `AGENTS.md`, `.agents/`, `_bmad/`. No app code exists yet.

- `design-handoff/tailwind.theme.json` -- conversion source: `theme.extend.colors` + `darkColors`, `fontFamily`, `borderRadius`, typographies.
- `design-handoff/tokens.css` -- review reference for the frozen conversion diff (light `:root`, dark `[data-theme="dark"]`).
- `_bmad-output/planning-artifacts/architecture/.../ARCHITECTURE-SPINE.md` -- AD-1/2/10/12/13, Stack table, Structural Seed (target layout).
- New: `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `eslint.config.mjs`, `app/layout.tsx`, `app/globals.css`, minimal placeholder pages under `app/(shell)/` + `app/(ops)/`, `src/core/env.ts`, `.env.example`, `.nvmrc`, `vitest.config.ts`, placeholder module roots under `src/` and `e2e/`.

## Tasks & Acceptance

**Execution:**
- [x] `package.json` + lockfile -- init via corepack pnpm; exact pins above; scripts `dev`/`build`/`lint`/`typecheck`/`test`; `engines.node: 24`.
- [x] `tsconfig.json`, `next.config.ts` (`cacheComponents: true`), `postcss.config.mjs` -- TS 7 + Tailwind v4 PostCSS plugin wiring.
- [x] `app/globals.css` -- `@import "tailwindcss"` + mechanical `@theme` conversion + dark block + `@custom-variant dark`; review diff vs `tokens.css`, freeze.
- [x] `app/layout.tsx` + placeholder pages in `app/(shell)/dashboard/`, `app/(ops)/ops/` -- root layout loads Sora + Space Grotesk via `next/font`; placeholder pages only (real shell is 1.4, dark theming is 1.5).
- [x] `eslint.config.mjs` -- hex-literal ban outside `globals.css`; `import/no-restricted-paths` zones (no feature→feature, no core→feature).
- [x] `src/core/env.ts` + `.env.example` + `.env.local` (gitignored) -- Zod env schema, boot-time parse, named-key fail-fast.
- [x] `src/core/`, `src/features/`, `src/migration/`, `e2e/` -- skeleton with minimal index/README stubs so boundaries are lintable.
- [x] `vitest.config.ts` + `src/core/env.test.ts` -- test the I/O matrix rows (valid env parses; missing var names the key; hex rule + boundary rule proven by lint fixture or direct rule run).
- [x] `.gitignore` -- Next/Node/.env entries.

**Acceptance Criteria:**
- Given pinned toolchain installed, when `pnpm build`, then production build exits 0 and the version pins in the lockfile match the stack table.
- Given `globals.css`, when diffed against `tailwind.theme.json`/`tokens.css`, then every token maps 1:1, mechanical, and the file is committed frozen.
- Given a probe file importing a feature from `core` or containing a hex literal, when `pnpm lint`, then both fail with rule-named errors.
- Given a missing env var, when the app boots, then startup fails fast naming the var.
- Deploy-to-HTTPS AC: handled per the Deployment Gate answer (deferred items recorded in Implementation Notes).

## Verification

**Commands:**
- `pnpm install --frozen-lockfile` -- installs pinned tree.
- `pnpm build` -- exit 0, Turbopack build.
- `pnpm lint` -- exit 0 on clean tree; fixtures prove hex/boundary failures.
- `pnpm typecheck` -- exit 0.
- `pnpm test` -- env fail-fast tests pass.

**Manual checks:**
- Side-by-side: `@theme` block vs `design-handoff/tokens.css` — every color/radius/font token present, identical values.

## Implementation Notes

- ENV (2026-12-03): Node 24 binary is unobtainable on the dev machine — sustained downloads from nodejs.org and registry.npmmirror.com stall at 0 bytes (winget, PowerShell, curl; small transfers fine; registry.npmjs.org is fast). Owner chose Node 24 but install is blocked by infrastructure, not choice. Scaffold proceeds on local Node v22.22.2; pins stay Node 24 (`engines`, `.nvmrc`) per spine — Vercel builds run the pinned version. Switch locally when the owner installs the MSI manually or the CDN path heals. Do NOT attempt Node runtime downloads again; do NOT use unofficial binary sources. pnpm via corepack (no pnpm on PATH yet).
- IMPL (2026-12-03): Resolved exact pins installed (lockfile matches stack table): next 16.4.6, eslint-config-next 16.4.6, react/react-dom 19.3.1, typescript 7.0.2, @typescript/typescript6 6.0.2, tailwindcss + @tailwindcss/postcss 4.3.5, zod 4.6.7, eslint 9.39.5, typescript-eslint 8.74.0, eslint-plugin-import-x 4.18.1, eslint-import-resolver-typescript 4.4.5, vitest 5.1.2, pnpm 12.25.1 (corepack `packageManager`).
- TS 7 side-by-side: typescript-eslint@8.74 hard-throws on TS ≥ 7 at import. `@typescript/typescript6` is wired into the ESLint process only via `eslint-ts6-alias.mjs` (CJS require hook, imported first by `eslint.config.mjs`); `tsc`/Next keep typescript@7. pnpm-workspace.yaml carries `peerDependencyRules.allowedVersions` for the expected root-TS7 peer link. `import-x/no-restricted-paths` is the eslint-plugin-import-x port of the spec's `import/no-restricted-paths` (same zones/basePath API); feature zones are generated from the directories in `src/features/` so every future area is walled off automatically.
- next.config.ts: `partialPrefetching: true` added alongside `cacheComponents: true` — Next 16.4 build-guidance for NEW Cache Components apps (build warns otherwise); logged as an additive deviation, no pin change.
- Env fail-fast wiring (verified empirically): `loadEnv()` runs at the top of `next.config.ts`, which Next evaluates for build/dev/start after loading `.env.*` — missing/invalid keys therefore kill **all three** with exit 1, naming each key (`Error: Invalid environment — refusing to start. <KEY>: ...`). `instrumentation.ts` + `instrumentation-node.ts` (NEXT_RUNTIME split) add the runtime gate: a throw from Next's preload supervisor alone would log but keep a degraded server and exit 0, so register explicitly `process.exit(1)`. Unit tests (`src/core/env.test.ts`) cover all four I/O-matrix rows, incl. rule-named lint failures via ESLint's API on virtual probe files.
- Token freeze: `app/globals.css` carries 19 light + 11 dark colors, 3 radii, font families — machine-diffed 1:1 against `tailwind.theme.json` AND `tokens.css` (colors, dark key-set, radius; fonts mapped to next/font vars per the pin; tokens.css-only extras `--font-mono-numbers`, `--topbar-h`, `--content-max` carried verbatim in `:root`). File header declares FROZEN; no hex outside it (lint-enforced; rule covers string Literals — template-literal quasis not yet covered, note for later review).
- PLACEHOLDER: `src/features/dashboard/` and `src/features/ops/` are empty stub roots (names per the spine's capability map) solely so the sibling-feature zone is live and testable.
- FLAKE-FIX (2026-12-03, step-03 verification): fresh-context `pnpm test` intermittently (≈1 in 9) failed the lint-rules suite in `beforeAll` — ESLint config/plugin loading throws under Windows Defender file contention, silently SKIPping all four matrix-row 3/4 tests. Hardened `src/core/env.test.ts`: warm-up errors are swallowed and resurface as explicit test failures (never skips); one retry per lintText probe; beforeAll timeout raised. 5/5 consecutive full green runs after. Independent re-verification at final state: build exit 0 (4 routes), lint 0, typecheck 0, test 11/11 ×5; live boot check: `pnpm start` with `.env.local` removed → exit 1 naming `ASSEMBLY_ID`.
- REVIEW-1 (2026-12-03): Step-04 patch round applied (triage G1/G2/G3): hex gate widened to unanchored Literal + TemplateElement quasis with word-boundary guards (SVG `url(#frag)` stays clean) + probes for embedded/template hex and an app/ path; new `src/core/boot-env.test.ts` spawns a child Node process evaluating `next.config.ts` with scrubbed env (regression guard for the fail-fast wiring); `MONGODB_URI` now requires mongodb(+)srv scheme; comment/copy fixes; vitest.setup assigns test env unconditionally. Supporting: next.config.ts imports `./src/core/env.ts` with explicit extension + `allowImportingTsExtensions` so plain Node can evaluate the config. Verification after patch: build 0 (4 routes), lint 0, typecheck 0, test 14/14 ×3.
- DEFERRED DEPLOY CHECKLIST (Deployment Gate 2026-12-01 — deploy-to-HTTPS AC ships here): 1) create the church-owned personal-class GitHub remote and push `main`; 2) create Atlas M0 (AWS eu-west-1, replica set) and fill `MONGODB_URI`; 3) create the Vercel Hobby project connected to that repo (ToS ruling pending; Pro is fallback); 4) set `ASSEMBLY_ID`, `MONGODB_URI`, `BETTER_AUTH_SECRET`, `AUTH_URL` in Vercel env (build AND runtime); 5) confirm Vercel picks Node 24 from `engines`/`.nvmrc`; 6) first production deploy; 7) verify HTTPS + `pnpm build` on Vercel with `cacheComponents`; 8) record the app URL back into this artifact.
- No `app/api/**`, no auth, no proxy guard, no Mongo connection, no CI workflow — per Never-list; stories 1.2–1.6 own those.

## Spec Change Log

- 2026-12-03 (implementation): Implemented against baseline `27831ca` (HEAD at start: `28a0ac4`). Additive deltas, all recorded in Implementation Notes: `partialPrefetching: true` (Next 16.4 pairing requirement); env fail-fast also enforced in `next.config.ts` (build/dev/start gate) in addition to the Zod schema; `import-x/no-restricted-paths` as the flat-config-native port of the named rule; two placeholder feature-area roots (`dashboard`, `ops`) so boundary zones are live. No frozen-section changes; `design-handoff/` untouched.

## Review Triage Log

| # | Finding (layer) | Verdict | Evidence & route |
|---|---|---|---|
| 1 | Lockfile absent from diff (blind) | false | `git ls-files pnpm-lock.yaml` confirms it is committed; absent only because the diff was generated with `:(exclude)pnpm-lock.yaml` for reviewer size. |
| 2 | sprint-status says in-progress vs spec review (blind) | low | Workflow sequencing, not a defect: the story moves to `review` when the review gate closes (step-05 sync). Fixed by process. |
| 3 | sprint `last_updated` stale vs 12-03 work (blind) | low | Real but the file is rewritten at the step-05 status sync, which updates the timestamp. Fixed by process. |
| 4 | Review Triage Log empty at diff time (blind) | false | The log is populated by this step, after reviewers report; empty at capture time is correct. |
| 5 | frost-200 == frost-300 suspicious (blind) | false | `tailwind.theme.json` AND `tokens.css` both ship frost-200 and frost-300 as `#DCE5F0`; the conversion is faithful 1:1. Handoff duplication, not drift. |
| 6 | Hex rule misses template literals, unowned (blind) | high | Same root cause as #15/#19: anchored `^…$` `Literal`-only selector; `` `#D9A22B` `` and `className="text-[#D9A22B]"` pass lint. patch → group G1. |
| 7 | app→feature service import rule unenforced (blind) | medium | True: AD-2's app/**→service ban is prose-only today. But story 1.1's AC named exactly the two enforced zone classes; app code does not import features yet. defer → stories 1.2/1.4 (with the zone design). |
| 8 | ESLint ignores lack design-handoff/_bmad (blind) | false | `design-handoff/` contains zero JS/TS (html/json/css/png/md); `_bmad/` is py/md. `pnpm lint` exits 0 on the real tree — no sweepable files exist. |
| 9 | Boot gate (next.config/instrumentation) untested (blind) | medium | Same root cause as #14: only `loadEnv()` is pinned; deleting `loadEnv()` from next.config.ts passes all tests. patch → group G2. |
| 10 | `.gitignore` .env claim unproven in diff (blind) | false | Baseline `.gitignore` at `27831ca` already had `.env` / `.env.*` / `!.env.example`; no change was needed, hence no hunk. |
| 11 | MONGODB_URI only min(1) (blind) | low | Real: a typo'd scheme boots until first connect. Fix is a direct one-line refine. patch → G3. |
| 12 | Comment/copy drift (instrumentations.ts; "32 characters of entropy") (blind) | low | Real; both comments are ground truth at setup time. Direct corrections. patch → G3. |
| 13 | No human-facing root README (blind) | low | AGENTS.md carries the commands for agents; the owner's path is the deferred deploy checklist. Worth having, but adding a file exceeds this story's intent. defer. |
| 14 | Boot fail-fast wiring untested (verification-gap, pre-verified) | medium | Accepted as filed: demonstration shows removing `loadEnv()` from next.config.ts is undetected. patch → G2. |
| 15 | Hex gate misses embedded/template hex; probes never touch app/ (verification-gap, pre-verified) | high | Accepted as filed: anchored Literal regex cannot match `bg-[#D9A22B]`; all probes use src/ paths. patch → G1. |
| 16 | Template/embedded hex bypass selector (edge-case) | high | Same defect as #6/#15. group G1. |
| 17 | readdirSync crash if src/features missing (edge-case) | false | `src/features/README.md` is tracked, so the directory exists in every clone; only manual deletion triggers it. Guard would be speculative complexity. |
| 18 | lintTextProbe result could be undefined (edge-case) | false | `ESLint#lintText` always returns one result object per filePath (ignored files return a result with a warning), so destructuring cannot yield undefined. |
| 19 | Clean-probe test fragile to unrelated rules (edge-case) | false | The strict `toEqual([])` is the test's purpose ("no false positives"); an unrelated rule firing on a clean file IS a false positive worth failing on. |
| 20 | vitest.setup `??=` lets bad pre-set shell env kill collection (edge-case) | low | Real narrow path: a developer exporting an invalid `ASSEMBLY_ID` in the shell dies before tests. Direct one-line fix. patch → G3. |
| 21 | typecheck fails on fresh clone without .next (edge-case) | false | Empirically tested: `.next` deleted, `pnpm typecheck` exits 0 (skipLibCheck absorbs the generated `next-env.d.ts` imports). |

**Groups:** G1 hex-rule gap (#6/#15/#16, high) → patch. G2 boot-gate wiring untested (#9/#14, medium) → patch. G3 small direct corrections (#11/#12/#20, low) → patch. Deferred: app→service boundary zone (into 1.2/1.4), root README.
