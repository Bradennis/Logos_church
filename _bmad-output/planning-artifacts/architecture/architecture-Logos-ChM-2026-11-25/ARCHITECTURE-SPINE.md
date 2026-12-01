---
name: 'Logos ChM v1'
type: architecture-spine
purpose: build-substrate
altitude: initiative
paradigm: 'modular monolith (Next.js App Router, server-first)'
scope: 'Logos ChM v1 — staff-only admin app (10 routes), domain, data, delivery, deployment envelope'
status: final
created: '2026-11-25'
updated: '2026-12-01'
binds: [FR-1…FR-43, NFR-X1…A1, CG-1…CG-7]
sources: [_bmad-output/planning-artifacts/prds/prd-Logos-ChM-2026-11-21/prd.md, design-handoff/, _bmad-output/planning-artifacts/prds/prd-Logos-ChM-2026-11-21/research-messaging-ghana.md]
companions: []
---

# Architecture Spine — Logos ChM v1

## Design Paradigm

**Modular monolith, server-first.** One Next.js deployable (the PRD says staff-only, solo developer, church-owned hosting — nothing here justifies a second service, an API layer, or a client-side backend conversation). Shape mapped to directories:

```mermaid
graph TD
  subgraph app [app/ — routes and RSCs only]
    R1[/people, /attendance, ... 10 routes/]
  end
  subgraph features [src/features/ — one module per bounded area]
    P[people] --- ATT[attendance] --- C[contributions] --- MSG[messaging] --- MORE[events, groups, tags, followups, forms, ops, dashboard, auth]
  end
  subgraph core [src/core/ — shared kernel, no feature imports]
    DB[(mongoose models + repositories)] --- AUD[audit/mutate] --- ASM[assembly scope] --- MONEY[money/pesewas] --- DOM[domain enums/state machines] --- RAIL[DeliveryRail interface]
  end
  app --> features
  features --> core
```

- **Reads** = queries in server components through feature services → repositories.
- **Writes** = Server Actions only (AD-3).
- Features never import each other's internals; cross-feature needs go through `core/` (domain types) or the person-record aggregate (the PRD's center: everything hangs off Members — `features/people` owns the person aggregate; others reference `MemberId`, never Person internals).

## Invariants & Rules

### AD-1 — One deployable, church-owned [ADOPTED]

- **Binds:** all; CG-6
- **Prevents:** split-brain deploys, vendor-hosted code
- **Rule:** Single Next.js app on Vercel in a **church-owned account** tied to a church-owned GitHub repo. No second runtime in v1. Reality constraints (verified): Hobby **cannot connect GitHub-organization-owned repos** — the repo lives in a church-owned *personal-class* GitHub account (transfer-able credentials, officer-held per CG-6), and Hobby's "personal or non-commercial" ToS applied to a church staff tool is a **flagged question for owner/board ruling** — Vercel Pro ($20/mo ≈ GH₵290) is the fallback and fits CG-2's envelope only if WhatsApp stays on the free rail.

### AD-2 — Feature-sliced modular monolith

- **Binds:** all FRs; FR-4..FR-43 feature areas
- **Prevents:** route files accreting domain logic; two features building rival person/ledgers helpers
- **Rule:** `src/features/<area>/` owns `actions.ts` (Server Actions), `service.ts` (domain rules), `queries.ts` (reads), `components/`. `src/app/**` may import only `actions`/`queries` + components — never `service` internals or models. ESLint `import/no-restricted-paths` enforces: no feature→feature imports; `core` never imports a feature. **Cross-feature writes are impossible through repositories** — they go only via the ports in AD-16.

### AD-3 — Server Actions are the only mutation path

- **Binds:** every FR with persistence
- **Prevents:** mutations diverging between page forms and ad-hoc API routes; auth/audit/validation applied at one choke point or forgotten at another
- **Rule:** No `app/api/**` routes for app functionality in v1 (the nightly backup export route is the sole exception, AD-15). Every action: parse input with a shared Zod schema → run inside `mutate()` (AD-7) → return `ActionResult` (CC-Errors). Client mutation state via `useActionState`/`useFormStatus` + `updateTag()` for read-your-writes.

### AD-4 — Assembly scope is structural, not remembered

- **Binds:** FR-42, FR-43; every domain collection
- **Prevents:** a future multi-assembly deployment leaking across assemblies because one query forgot `where { assemblyId }`
- **Rule:** Every domain schema carries `assemblyId: ObjectId (required, indexed, first field of every compound index)`. Repositories never accept raw filters from services; they accept `AssemblyContext` (mandatory first arg, injected from session config — v1 resolves to the single configured Assembly). A raw-model import outside `core/db` fails lint.

### AD-5 — Money is integer pesewas, typed

- **Binds:** FR-27..FR-32, deferred capture surfaces (§0), dashboard KPIs; NFR-X1 money format
- **Prevents:** float rounding drift between ledger and KPI; `$`/GH₵ re-derivation per screen
- **Rule:** `type Pesewas = number & { __brand: 'pesewas' }` — integer-only. DB stores pesewas ints. All display goes through `core/money` (`formatCedis`: `GH₵ ` + thin space + tabular-nums class). No `Intl.NumberFormat` in features; no `$` anywhere.

### AD-6 — Deferred-capture sources pre-declared

- **Binds:** FR-21 (Attendance Record), FR-27/FR-30 (Contribution), §0 deferred kiosks & /give
- **Prevents:** later surfaces requiring migration or forking record types
- **Rule:** `AttendanceRecord.source` and `Contribution.source` are closed enums in `core/domain`: `'staff-marked' | 'kiosk' | 'public-give' | 'clocking'` (v1 writes `staff-marked` only; the enum is the reservation). Every record also stores `sourceLabel` for audit display. Adding a deferred surface = adding a writer, never a schema change.

### AD-7 — All mutations flow through `mutate()` with audit stamping

- **Binds:** FR-32 (audit), FR-30 (reconciliation attribution), FR-36 (consent audit), FR-23 (kanban attribution), FR-19 (roll authorship); FR-9 append-only Notes
- **Prevents:** silently editable money/consent; actor-less edits; two audit conventions
- **Rule:** `core/audit.mutate({ actor, action, entity, before, after, meta })` wraps every repository write: stamps actor (session user, or a declared system actor per AD-18) + UTC timestamp, and persists domain change **and** audit row in one MongoDB transaction — Atlas M0 is a replica set and transactions are confirmed available there (reality-check correction of this spine's earlier premise). Single-document atomicity stays the design preference; multi-document flows are allowed inside `mutate()`. Retry idempotency comes from unique indexes (roll tick: `(eventId, memberId)`), never from client-supplied keys. Collections `contributions`, `welfareEntries`, `consentChanges`, `attendanceRecords`, `messages` are **append/correct-only**: no `deleteOne`/`updateOne` bypassing `mutate()` (lint + repository design).

### AD-8 — Receipt numbers via atomic per-Assembly counters

- **Binds:** FR-27; deferred capture surfaces (§0) will need numbers too
- **Prevents:** duplicate or reused receipt numbers under concurrent entry (two staff, two devices)
- **Rule:** `counters` collection, one doc per (`assemblyId`, series); number assigned by `findOneAndUpdate({ $inc: 1 })` **inside the same transaction as the insert** — a failed insert rolls the counter back, so no numbers burn and FR-27's gapless claim survives crashes; voids never reclaim numbers. Series format `R-{assemblyCode}-{000000}`. Migration pre-seeds the counter (AD-18).

### AD-9 — better-auth, email+password, flat role

- **Binds:** FR-1; NFR-S1; OQ-1 (flat role)
- **Prevents:** role-model scaffolding invented ad hoc per feature; password handling improvised
- **Rule:** better-auth (MongoDB adapter) with email+password only; no providers. Session cookie, 12h expiry. `role: 'staff'` constant stored on user — a future RBAC (OQ-1) adds fields, not re-plumbing. Rate-limit login. Hashing: better-auth's verified default is **scrypt** (not Argon2 as this spine first claimed); scrypt is kept — zero native deps, serverless-safe — as a **logged deviation from PRD §4.1's "bcrypt/argon2"** wording, flagged for owner blessing.

### AD-10 — Zero public surface, enforced in `proxy.ts`

- **Binds:** §0 staff-only, FR-1; NFR-S1
- **Prevents:** one forgotten route quietly becoming the church's first public page (the v1 conviction is structural, not aspirational)
- **Rule:** Next 16 `proxy.ts` guards **all** routes by default; the allowlist is exactly `/login`, sign-out, static assets, and the backup route (secret-header only). Anything unauthenticated gets `/login`. CI test: crawl route tree, assert unauthenticated GET returns redirect for every non-allowlisted path. Cache Components (`'use cache'`) adopted from day 1 with tagged revalidation (`revalidateTag(tag, 'hours')` + `updateTag()` in actions).

### AD-11 — Messaging depends on a DeliveryRail interface, never a provider

- **Binds:** FR-33..FR-36; CG-2; OQ-2 (SMS rail)
- **Prevents:** composer/log/consent code learning aggregator specifics; a rail swap becoming a rewrite
- **Rule:** `core/messaging/DeliveryRail` interface: `dispatch(batch): RailResult | HandoffPlan`. Implementations in `features/messaging/rails/` (`email-api`, `whatsapp-handoff`, `sms-handoff | sms-payg`); rail per channel chosen by config. Composer, targeting, consent (FR-36 suppression runs **before** dispatch), Message Log, and reachable-known estimation (FR-33) live above the interface and are rail-agnostic. Handoff rails produce numbered batch lists (≤256) with staff "marked sent" status transitions — statuses are `RailStatus` enums in `core/domain`.

### AD-12 — Tokens are the only colors; dark is a scoped variant

- **Binds:** NFR-X1; FR-3; all UI
- **Prevents:** hand-picked hex drift; `/ops` leaking dark into light routes (and vice versa)
- **Rule:** `tailwind.theme.json` converted **once** to Tailwind v4 `@theme` custom properties in `globals.css` (mechanical key→`--color-*`/`--font-*` mapping; conversion diff reviewed against handoff, then frozen). Components use semantic token names only; hex literals outside `globals.css` fail lint. `/ops` dark = `data-theme="dark"` + `@custom-variant dark` scoped to the `app/(ops)` layout; no other layout may set it. Wordmark "Logos"; fonts Sora/Space Grotesk via `next/font`.

### AD-13 — Identity & time conventions

- **Binds:** all
- **Prevents:** mixed id shapes across actions/queries; timezone math duplicated per feature (attendance "today" must mean **Africa/Accra** service-day, not server UTC)
- **Rule:** MongoDB ObjectId; stringified at all action/query/component boundaries (`string` ids outside `core/db`). All persisted timestamps UTC. Every "today/this week" computation goes through `core/time` (Accra-fixed). Service start/end and live-event detection (FR-17) read from `Event.startAt/endAt` stored UTC, compared via `core/time`.

### AD-14 — Shared Zod schemas; one error shape

- **Binds:** all FRs; form modals
- **Prevents:** client and server disagreeing on validation; error renderers inventing per-feature shapes
- **Rule:** Schemas live in `features/<area>/schemas.ts` (Zod v4), imported by both the Server Action and the form component. Every action returns `ActionResult<T> = { ok: true, data: T } | { ok: false, error: FieldErrors | { code: ErrorCode, message: string } }`. ErrorCode enum in `core/domain` includes `CONFLICT_DUPLICATE` (FR-4/FR-26 warn-not-block path), `CAPACITY_SOFT` (FR-15).

### AD-15 — Backup/ops envelope on free tiers, drilled

- **Binds:** NFR-R2, NFR-R1, CG-2, CG-6, CG-7
- **Prevents:** "nightly backups" promised in the PRD but failing on paper — M0's managed backups are an opt-in preview, not a guarantee; the drilled export is the promise
- **Rule:** Nightly Vercel **cron (Hobby: 1/day)** hits the sole API route, which streams a per-collection JSON export (the `mongodump` binary **cannot run on Vercel serverless** — raw mongodump/restore is operator-run from the Atlas UI, CG-6 runbook, per AD-18) to a church-owned destination (Google Drive/B2 — smallest working choice). Export route is secret-header-gated (AD-10 allowlist exception). Atlas free-tier managed backups now exist as an opt-in private preview (daily ×4) — treat as bonus, not the promise; the export route is the drilled path. Backup restore rehearsed once pre-launch (CG-7 gate). Atlas M0 30-day-idle pause is non-issue (live app pings); M0 0.5 GB/100 ops caps are sized for: 2,400 members ≈ tens of MB. First paid-tier upgrade triggered by one service-day outage (NFR-R1) or 60% storage.
- **Data residency (CG-1 declaration input):** Atlas M0 cluster in **AWS eu-west-1 (London)** — lowest-latency region available to M0 from Ghana; Vercel functions run in their default US region. **Both are foreign processing and both go in the DPC declaration.** `[ASSUMPTION: region availability on M0 at create-time confirmed at setup; nearest acceptable alternative AWS us-east-1, which changes nothing in the declaration.]`

### AD-16 — Cross-feature writes go through registered ports, one writer-feature per collection

- **Binds:** FR-28/FR-31 (Remind/Call from ledger, Follow-Up cards, /ops), FR-20/FR-26 (auto-FollowUp on walk-in/intake), FR-33..FR-36; every collection
- **Prevents:** the compliant-but-illegal bypass where `contributions`/`followups`/`ops` write `messages` or `followUps` directly through `core/db`, skipping consent suppression or origin rules — opted-out members get reminded with zero lint errors (adversarial C-1)
- **Rule:** Exactly one feature owns writes to each collection. Other features may trigger effects only through **ports** declared in `core/ports/` and implemented+registered by the owning feature: `queueReminder({ memberId, origin, channelPref })` (owned by messaging — runs FR-36 suppression *inside*, produces a Message Log row + HandoffPlan), `createFollowUp({ personId, origin, type? })` (owned by followups — New-column default, deduped per origin), `logCall({ memberId, note })` (owned by people, writes a Note). Ports are the only cross-feature runtime path; feature code never imports another feature (AD-2 lint) and never writes a foreign collection (repository ownership lint).

### AD-17 — Stored money is events + facts; derived money lives in exactly one module

- **Binds:** FR-28 (batch totals equal rows), FR-29 (ledger sums exactly), FR-30 (unconfirmed never paid), FR-32 (voids); dashboard/ops aggregates
- **Prevents:** stored aggregates drifting under concurrent void/confirm (adversarial C-2/C-3: treasurer voids a misentry, cached total silently corrupts); two codepaths disagreeing on "paid"
- **Rule:** `welfareEntries` stores **pledges and payments as fact records only — `paid`/`balance` are never stored fields**. All money aggregation (batch totals, ledger paid/balance/shortfall, KPIs) is derived by `features/contributions/derive.ts`, the single query module for money sums, reading within `mutate()` transactions where freshness demands it. No denormalized totals in any document. Batch = grouping, not an account.

### AD-18 — Migration import and CSV export have named homes and actors

- **Binds:** PRD §6.1 (register migration, opening balances, dry-run), CG-4 (export), FR-29 (treasurer attestation); NFR-S1
- **Prevents:** the import script bypassing AD-4/AD-7 (unowned writes, no audit actor, invented receipt seeding) and export becoming a second unauthenticated route (adversarial C-6/C-7)
- **Rule:** **Import** = a first-class CLI module (`src/migration/`) sharing the *same repositories and `mutate()`* as the app, run locally against a connection string — never a lint-exempt script, never an app route. Actor: `system:migration:{runId}`; welfare opening balances enter as attested origin facts (FR-29, signed CSV input validated by schema); receipt counter seeded once (AD-8); `--dry-run` mode targets the disposable staging DB (PRD §6.1 rehearsal). **Export** = Server Actions behind staff auth inside each owning feature, assembling the CG-4 CSVs via `core/export/` (documented column set per entity); **no public/export route** — `app/api/backup` remains the only API route (AD-15). Raw `mongodump`/restore is operator-run off the Atlas UI (it cannot run on Vercel) — it belongs to the CG-6 runbook, not the codebase.

## Consistency Conventions

| Concern | Convention |
| --- | --- |
| Naming | Features/collections: plural snake_case (`attendanceRecords`, `welfareEntries`); TS types PascalCase singular (`AttendanceRecord`); files kebab-case; actions verb-named (`markPresent`, `recordGift`); enums UPPER-value in DB (`'staff-marked'`, `'unconfirmed'`) |
| Data & formats | Ids: ObjectId → string at boundaries; dates: UTC ISO persisted, Accra-rendered via `core/time`; money: `Pesewas` int (AD-5); audit rows: `{actor, action, entity, before, after, at, meta}` (AD-7); no soft-delete except Contributions void state (FR-32) and Group archive |
| State machines | All status enums in `core/domain` with allowed-transition tables: Follow-Up `new→assigned→waiting→done` (+drag-any, logged), Contribution `unconfirmed→confirmed`, void orthogonal; roll concurrency = per-row last-write-wins, row-level writes only (FR-19) |
| Auth & config | Session via better-auth; `ASSEMBLY_ID` + provider config in env (Zod-parsed at boot, fail-fast); no runtime config UI in v1 (FR-42 assumption) |
| Real-time | One named client primitive `<Poll refreshMs>` (client component calling `router.refresh()`) — **roll views 3s (FR-19 ≤5s cross-device), Ops wall 30s (FR-40 ≤60s), dashboard 240s (FR-37 ≤5min)**; RSC tag revalidation (`updateTag` on write) is the server-side complement, not the polling mechanism. **No websockets in v1**; revisit only if M0's 100 ops/s cap binds or 3s feels stale to Ama. |
| Errors/logging | `ActionResult` everywhere (AD-14); server logs structured JSON with actor + route; Vercel log drain to backup destination weekly (CG-6 runbook item) |
| Tests | Unit: money math, receipt counter, audit, roll marking (idempotency + inactive exclusion), consent suppression, state machines. E2E (Playwright): NFR-X1 acceptance pass — every `interactions[]` entry on built routes + the CI auth-coverage crawl (AD-10) |

## Stack

| Name | Version |
| --- | --- |
| Node LTS | 24 (Maintenance LTS — supported to Apr 2028; Node 26 is Active LTS — reconsider at scaffold) |
| Next.js (App Router, Turbopack; Cache Components via explicit `cacheComponents: true` — an opt-in flag, not the new-app default) | 16.4.x |
| React | 19.3.x |
| TypeScript | 7.0.x (+ `@typescript/typescript6` alias for eslint API) |
| Tailwind CSS (CSS-first `@theme`) | 4.3.x |
| MongoDB Atlas | M0 free (MongoDB 8.0) |
| Mongoose | 9.13.x |
| better-auth | 1.7.x |
| Zod | 4.6.x |
| Recharts | 3.11.x |
| dnd-kit | `@dnd-kit/core` 6.3.1 (frozen) + `@dnd-kit/sortable` 10.x (versions separately) |
| Vitest | 5.1.x |
| Playwright | 1.65.x |
| Vercel | Hobby (Fluid compute) |

## Structural Seed

```text
logos-chm/
  proxy.ts                 # global auth guard (AD-10)
  app/
    (auth)/login/          # the only public page
    (shell)/               # admin light layout: 9 routes
      dashboard/ people/ people/[id]/ attendance/[eventId]/
      contributions/ tags/ groups/ events/ follow-ups/ forms/
    (ops)/ops/             # dark layout (AD-12)
    api/backup/            # sole API route, secret-gated (AD-15)
  src/
    core/                  # db+repos, audit, assembly, money, time, domain, ports/ (AD-16), messaging-rail-iface, auth, export/ (AD-18)
    features/<area>/       # schemas.ts actions.ts service.ts queries.ts components/ rails/
    migration/             # CLI importer sharing core/repos (AD-18)
    components/ui/         # shell, modal primitives (close-on-3-paths), kpi-card…
  design/                  # working copies of handoff PNGs + fidelity checklists
  e2e/                     # Playwright: 129-interaction acceptance + auth crawl
```

```mermaid
graph LR
  DEV[Developer] --> GH[Church-owned GitHub]
  GH --> VR[Vercel Hobby: one app, prod only]
  VR --> M0[(Atlas M0: single cluster)]
  VR -- nightly cron --> BK[Backup route] --> DRIVE[Church-owned storage]
  VR -- email rail --> SMTP[Free transactional email tier]
  STAFF[Staff browser sessions] --> VR
  STAFF -. WhatsApp handoff executed off-app .-> WA[WhatsApp Business app]
```

One environment (production) is deliberate for v1 — a solo developer + church-owned account; staging exists only as the migration dry-run target (PRD §6.1), which is a second Atlas DB on the same M0 plan, disposable.

## Capability → Architecture Map

| Capability / Area | Lives in | Governed by |
| --- | --- | --- |
| Sign-in, session | `features/auth`, `core/auth` | AD-9, AD-10 |
| Shell, nav, theming | `app/(shell)`, `components/ui` | AD-12, NFR-X1 |
| People register, households, intake | `features/people` | AD-2..AD-4, AD-14 |
| Attendance roll + feeds | `features/attendance` | AD-6, AD-7, AD-13, polling conv. |
| Contributions, welfare ledger, audit | `features/contributions` | AD-5, AD-7, AD-8 |
| Messaging + rails | `features/messaging`, `core/messaging` | AD-11, CG-2 |
| Tags / Groups / Events / Serving | `features/tags` `groups` `events` | AD-2, AD-4, AD-14 |
| Follow-Ups kanban | `features/followups` | state-machine conv., dnd-kit pin |
| Forms & intake | `features/forms` | AD-2, AD-14 |
| Dashboard / Ops Center | `features/dashboard` `features/ops` | polling conv., AD-12, FR budgets |
| Assembly data model | `core/db`, `core/assembly` | AD-4, AD-6 |
| Cross-feature effects (Remind/Call/auto-FollowUp) | `core/ports` → owning feature | AD-16 |
| Money derivation (totals, ledger, KPIs) | `features/contributions/derive` | AD-17 |
| Register migration import | `src/migration/` CLI | AD-18 |
| Staff CSV export | `core/export` via feature actions | AD-18, CG-4 |
| Backups, runbook | `app/api/backup`, deploy | AD-1, AD-15, CG-6/CG-7 |

## Deferred

- **RBAC/roles** — PRD OQ-1 flat-role default stands; AD-9's constant `role` leaves the seam. Revisit when denomination pilots or board objects.
- **Kiosk / public /give / clocking capture** — PRD deferred; AD-6 reserves the shape. Their designs exist; spine work happens when a version reopens them.
- **Real-time push** — `<Poll>` intervals + tag revalidation meet every PRD freshness number (roll ≤5s, Ops ≤60s, dashboard ≤5min); websockets add a second runtime class for zero current need. Revisit if roll latency becomes the complaint or M0 ops budget binds.
- **API layer for external consumers** — AD-3 holds until something external must read (denomination roll-ups = later version).
- **Staging environment** — solo dev + church account; migration dry-run covers the risky rehearsal. Revisit at first multi-person build.
- **Paid messaging rails** — rail swap is config under AD-11; trigger is OQ-2 decision or a service-day need.
- **Search beyond Members** (OQ-10) — search pill scoped to Members by PRD assumption; adding Groups/Events is a feature-local change, no spine impact.
- **Offline roll** — PRD says drilled paper fallback, not offline mode; NFR-R1 governs.
