# e2e — Playwright acceptance suite

## What lives here

- `auth-crawl.spec.ts` — the **AD-10 auth crawl** (Story 1.3): derives the
  route tree from `app/` and asserts the unauthenticated FIRST hop is a 3xx to
  `/login` on every non-allowlisted path — including unknown paths and
  `/api/*` — while `/login` and a real `/_next/static/*` asset assert 200.
  Mechanics are pinned: `APIRequestContext` with `maxRedirects: 0` (a naive
  `page.goto` follows redirects and would pass even if the guard regressed).
- `theming.spec.ts` — the **FR-3 theming pins** (Story 1.5): dark is
  /ops-only, proven anonymously via source-scan (only `(ops)/layout.tsx`
  carries `data-theme`), a lint probe of the scope rule, and a computed-token
  flip of the frozen `[data-theme="dark"]` block on the public `/login`.
- The **129-interaction design-fidelity run** over
  `design-handoff/prototype_graph.json` grows per epic and completes with
  Story 9.5.

## Prerequisite

The four env keys must be **PRESENT** (boot fail-fast in `src/core/env.ts`):
`ASSEMBLY_ID`, `MONGODB_URI`, `BETTER_AUTH_SECRET`, `AUTH_URL`. Values may be
**unreachable** — "DB-free" does not mean "env-free": the crawl is
unauthenticated by design, and passing with a dead DB is the point (it
empirically pins the zero-DB anonymous path). Locally, `.env.local` supplies
the keys; CI supplies inline dummies.

## Setup (one-time)

```sh
pnpm exec playwright install chromium
```

pnpm's `onlyBuiltDependencies` (`pnpm-workspace.yaml`) blocks unlisted
postinstall downloads, so browsers come from this explicit install.

## Run

```sh
pnpm test:e2e
```

A fresh production build is required: `playwright.config.ts` runs
`next build && next start` itself with `reuseExistingServer: false`
(unconditional) — nothing may occupy :3000; a stray dev/stale server fails
the run loudly instead of being silently crawled.

## CI

`.github/workflows/e2e.yml` (push/PR → `main`) runs the crawl with inline
dummy-but-schema-valid env — no secrets needed. The workflow lands with
Story 1.3; its first live run is the first push to
`github.com/Bradennis/Logos_church`.
