# Epic 1 Context: Secure Shell & System Foundation

<!-- Compiled from planning artifacts. Edit freely. Regenerate with compile-epic-context if planning docs change. -->

## Goal

Stand up the greenfield app on the pinned stack with the design tokens loaded and architecture boundaries lint-enforced, so every later story lands in the right structure with zero token drift. Deliver staff sign-in behind a global auth guard with zero public surface, render the admin shell on every route with correct per-route theming, and install the core kernel — audited Assembly-scoped writes (`mutate()`), money/time/domain primitives, and the hierarchy-ready Assembly model — so every record written from day one is audited and Assembly-scoped. This epic gates all other epics (dependency order 1 → 2 → {3, 6} → 4 → 5 → 7 → 8 → 9).

## Stories

- Story 1.1: Greenfield scaffold with design tokens and architecture boundaries
- Story 1.2: Staff sign-in with email and password
- Story 1.3: Zero public surface — global guard and CI crawl
- Story 1.4: Admin shell — top nav, wordmark, search pill presence
- Story 1.5: Per-route theming — dark is scoped to /ops
- Story 1.6: Audited, Assembly-scoped write path (`mutate()`)
- Story 1.7: Money, time and domain primitives
- Story 1.8: Assembly hierarchy model, seeded single assembly

## Requirements & Constraints

- **Auth (FR-1):** email + password only; every route requires auth; unauthenticated visits (including unknown paths and expired sessions) redirect to `/login`; 12-hour session cookie; failed sign-in shows one generic error that never distinguishes unknown email from wrong password; login is rate-limited. No public registration — Staff Users are seeded via a CLI with a system bootstrap actor.
- **Shell (FR-2):** full top nav on every admin route with all 8 items (Dashboard, People, Contributions, Tags, Groups, Events, Follow-Ups, Forms), active state, and the search pill present (its behavior arrives later in Epic 2).
- **Theming (FR-3):** `/ops` dark, every other route light, always; tokens only, zero hand-picked hex outside the token file.
- **Assembly integrity (FR-42/FR-43):** every domain record carries its owning Assembly; all queries scoped by construction; uniques (e.g. Receipt #) are per-Assembly; the org model supports a national→region→district→zone→assembly parent chain so a second Assembly inserts with zero schema change. No Assembly picker in v1.
- **Security (NFR-S1):** entire system behind auth — no unauthenticated surface; secrets in env; HTTPS everywhere; passwords hashed with adaptive KDF (scrypt via better-auth — a logged deviation pending owner blessing). A CI crawl asserts the redirect on every non-allowlisted route; this is part of the release-gating fidelity suite.
- **Devices (NFR-A1):** must work on the church's two existing laptops; `/ops` legible at 3m.
- **Ownership:** repo in a church-owned personal-class GitHub account, single Vercel app in a church-owned account; Hobby's ToS applicability is a pending owner/board question (Pro is the fallback).

## Technical Decisions

- **Pinned stack, no starter template:** Next 16.4.x (App Router, Turbopack, `cacheComponents: true`), React 19.3, TypeScript 7.0.x (+ `@typescript/typescript6` alias), Tailwind 4.3 CSS-first, pnpm, Node 24; MongoDB Atlas M0 (AWS eu-west-1, replica set — transactions available); one production environment.
- **Feature-sliced monolith:** `src/core/` (db+repos, audit, assembly, money, time, domain, ports, auth, export), `src/features/<area>/` (actions/service/queries/components), `src/app/**` imports only actions/queries/components. ESLint blocks feature→feature and core→feature imports; raw model imports outside `core/db` fail lint. Skeleton: `app/(shell)`, `app/(ops)`, `src/core/`, `src/features/`, `src/migration/`, `e2e/`.
- **Server Actions are the ONLY mutation path;** no `app/api/**` (the Epic 9 backup route is the sole exception). Actions: Zod schema → `mutate()` → `ActionResult<T>`.
- **`proxy.ts` global guard** with allowlist of exactly `/login`, sign-out, static assets. Cache Components from day 1 with tagged revalidation (`updateTag()` for read-your-writes).
- **`core/audit.mutate({ actor, action, entity, before, after, meta })`** wraps every repository write: domain change + audit row commit in one transaction, both roll back on failure; the row adds `at` to that shape. Collections `contributions`, `welfareEntries`, `consentChanges`, `attendanceRecords`, `messages` are append/correct-only — no `deleteOne`/`updateOne` outside `mutate()`.
- **Assembly scope is structural:** `assemblyId` required, indexed, first field of every compound index; repos take `AssemblyContext` as mandatory first arg, never raw filters. `ASSEMBLY_ID` env resolves via `core/assembly` at boot; the Zod env schema parses `ASSEMBLY_ID`, Atlas URI, and auth secrets fail-fast.
- **Auth:** better-auth (MongoDB adapter), email+password only, flat `role: 'staff'` (future RBAC adds fields, not re-plumbing).
- **Money/time/ids:** branded `Pesewas` integer type; `core/money.formatCedis` is the only renderer (`GH₵ ` + thin space + tabular-nums) — no `Intl.NumberFormat` in features, no `$` anywhere. `core/time` is the only source of "today/this week" (Africa/Accra); timestamps persisted UTC. ObjectIds stringified at all boundaries.
- **Deferred-capture enums pre-declared in `core/domain`:** `AttendanceRecord.source` / `Contribution.source` = `'staff-marked' | 'kiosk' | 'public-give' | 'clocking'` (v1 writes `staff-marked` only) plus `sourceLabel`; shared state-machine transition tables live there too. ErrorCode enum includes `CONFLICT_DUPLICATE`, `CAPACITY_SOFT`.
- **Tests due in this epic:** unit — audit row shape, rollback on injected failure, assembly scope unbypassable, money integer math, Accra/UTC midnight boundary; e2e — auth crawl redirect on every route, computed-token difference between probe routes in (shell) vs (ops).

## UX & Interaction Patterns

- **Token import:** `design-handoff/tailwind.theme.json` is mechanically converted once into Tailwind v4 `@theme` custom properties in `globals.css`; the diff is reviewed against the handoff and frozen. Components use semantic token names only; hex literals outside `globals.css` fail lint. Never re-derive colors by eye.
- **Shell:** 64px indigo-900 top nav; wordmark left reads "Logos" (owner override of the handoff's "Logo"); active item = white text + 4px gold underline; right side search pill (#322C6B) + 40px avatar; content max-width 1440px on `--color-page`; cards `--color-card`, radius 12, 1px `--color-line` border.
- **Button system:** primary indigo-700/white; key positive CTA gold #D9A22B with dark ink; secondary card fill + line border; danger as text. Build primary/gold/secondary/danger plus the KPI-card pattern (uppercase letterspaced label → 28px/700 number, accent for money → 13px delta line) in `components/ui` with a visual test page.
- **Theming:** light "Midnight Frost" default with Sora; dark "Electric Ink" (lime #C6FF3D, violet #8B7BFF, Space Grotesk) scoped to the `app/(ops)` layout via `data-theme="dark"` + `@custom-variant dark`; no other layout may set `data-theme` (lint/review enforced). Fonts load via `next/font`. Type scale: 32/700, 24/700, 20/600, 16/400, 14/400, 12/600 label, 28/700 numbers.
- **Design fidelity gates release:** side-by-side PNG comparison, token-exact colors/typography against the frozen handoff; logged deviations only. Kiosk/`/give` surfaces are not built in v1.

## Cross-Story Dependencies

- Story 1.1 (scaffold, tokens, lint boundaries) blocks everything else in the epic; 1.2 (auth) blocks 1.3 (guard needs sessions) and the CI crawl; 1.4 and 1.5 depend on 1.1's token import; 1.6 (`mutate()` + AssemblyContext) depends on 1.8's Assembly model and is the write path all Epic 2+ stories consume; 1.7's primitives are consumed by 1.6's tests and every later epic.
- Forward contracts other epics rely on: the `mutate()` audit path (all writes, all epics), AssemblyContext scoping, the ErrorCode/ActionResult shape (Epic 2's duplicate warning), `core/domain` transition tables (Epics 4/6), capture-source enums reserved for deferred kiosk/give surfaces, `/ops` layout + probe render (Epic 8 fills content), the shell's search pill (behavior in Story 2.4), and the seeded-staff CLI pattern (reused by the Epic 9 migration importer).
