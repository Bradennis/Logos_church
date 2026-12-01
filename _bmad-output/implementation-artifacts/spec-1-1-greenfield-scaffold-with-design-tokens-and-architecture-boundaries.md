---
title: '1.1 Greenfield scaffold with design tokens and architecture boundaries'
type: 'feature'
created: '2026-12-01'
status: 'in-progress'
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
- [ ] `package.json` + lockfile -- init via corepack pnpm; exact pins above; scripts `dev`/`build`/`lint`/`typecheck`/`test`; `engines.node: 24`.
- [ ] `tsconfig.json`, `next.config.ts` (`cacheComponents: true`), `postcss.config.mjs` -- TS 7 + Tailwind v4 PostCSS plugin wiring.
- [ ] `app/globals.css` -- `@import "tailwindcss"` + mechanical `@theme` conversion + dark block + `@custom-variant dark`; review diff vs `tokens.css`, freeze.
- [ ] `app/layout.tsx` + placeholder pages in `app/(shell)/dashboard/`, `app/(ops)/ops/` -- root layout loads Sora + Space Grotesk via `next/font`; placeholder pages only (real shell is 1.4, dark theming is 1.5).
- [ ] `eslint.config.mjs` -- hex-literal ban outside `globals.css`; `import/no-restricted-paths` zones (no feature→feature, no core→feature).
- [ ] `src/core/env.ts` + `.env.example` + `.env.local` (gitignored) -- Zod env schema, boot-time parse, named-key fail-fast.
- [ ] `src/core/`, `src/features/`, `src/migration/`, `e2e/` -- skeleton with minimal index/README stubs so boundaries are lintable.
- [ ] `vitest.config.ts` + `src/core/env.test.ts` -- test the I/O matrix rows (valid env parses; missing var names the key; hex rule + boundary rule proven by lint fixture or direct rule run).
- [ ] `.gitignore` -- Next/Node/.env entries.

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

## Spec Change Log

## Review Triage Log
