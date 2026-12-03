<!-- bmad:context -->
<!-- Verified 2026-11-20 against 60d46d3. Managed by bmad-project-context; edits inside this block are replaced on refresh. Keep anything you want preserved outside the markers. -->

## Logos ChM

Church membership & administration system (ChMS): admin-only web app plus lobby kiosks and a public giving page.
Decided stack: Next.js (App Router, TypeScript) full-stack, Tailwind, MongoDB Atlas, deploy on Vercel — app not yet scaffolded.
Design ground truth lives in `design-handoff/`; BMAD planning artifacts live in `_bmad-output/`.
Working product name is "Logos ChM" in docs and code identifiers.

## Policy

- Never edit anything in `design-handoff/` — it is the frozen design ground truth; the app is built to match it, not the reverse.
- UI wordmark is "Logos" (overrides the handoff's "Logo" placeholder).
- Solo repo: commit directly to `main`.
- v1 scope: core admin + real messaging (SMS/WhatsApp/Email). No payment gateways — giving surfaces record gifts, they do not process payments.

## Where things are

- `design-handoff/AGENTS.md` — product rules, routes, modals, naming vocabulary, acceptance test. Read before any UI work.
- `design-handoff/prototype_graph.json` — machine-readable interaction spec; acceptance = every `interactions[]` entry works.
- `design-handoff/tokens.css` / `tokens.json` / `tailwind.theme.json` — exact design tokens; copy into the app's theme, never re-derive colors by eye.
- Planning artifacts: `_bmad-output/planning-artifacts/`; implementation artifacts: `_bmad-output/implementation-artifacts/`.

## Running and verifying

- Requires pnpm via corepack (`packageManager: pnpm@12.25.1`) and Node 24 (`.nvmrc`; local Node 22 works — see spec 1.1 ENV note).
- `pnpm install` — install the pinned tree.
- `pnpm dev` / `pnpm build` / `pnpm start` — Next 16 (App Router, Turbopack, `cacheComponents` + `partialPrefetching`).
- `pnpm lint` — ESLint 9 flat config; enforces hex-literal ban outside `app/globals.css` and `import-x/no-restricted-paths` feature/core zones.
- `pnpm typecheck` — `tsc --noEmit` (TypeScript 7; ESLint runs on the `@typescript/typescript6` API via `eslint-ts6-alias.mjs`).
- `pnpm test` — Vitest unit suite (env fail-fast + lint-rule proofs).
- Env: copy `.env.example` → `.env.local`; boot fails fast (build/dev/start) naming missing keys (`src/core/env.ts`).

## Conventions that differ from defaults

- Kiosk routes (`/kiosk/*`) and public `/give` render OUTSIDE the admin shell — no top nav, different chrome. Members never log in.
- `/ops` renders dark (`data-theme="dark"`, Space Grotesk); every other admin route stays light, even when an app-wide dark mode later lands.
- Money figures: tabular-nums, `GH₵ ` prefix with thin space — currency is Ghana cedis (overrides the handoff's `$ ` placeholder prefix; all other handoff typography rules stand).

<!-- /bmad:context -->

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
