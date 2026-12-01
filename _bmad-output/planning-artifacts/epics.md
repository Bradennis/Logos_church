---
status: final
stepsCompleted: [step-01-validate-prerequisites, step-02-design-epics, step-03-create-stories, step-04-final-validation]
inputDocuments:
  - _bmad-output/planning-artifacts/prds/prd-Logos-ChM-2026-11-21/prd.md
  - _bmad-output/specs/spec-logos-chm/SPEC.md
  - _bmad-output/planning-artifacts/architecture/architecture-Logos-ChM-2026-11-25/ARCHITECTURE-SPINE.md
  - design-handoff/AGENTS.md
  - design-handoff/prototype_graph.json
---

# Logos ChM v1 - Epic Breakdown

## Overview

This document provides the complete epic and story breakdown for Logos ChM v1, decomposing the requirements from the PRD (final), the SPEC contract, Architecture (spine, final), and the frozen Design Handoff into implementable stories.

## Requirements Inventory

### Functional Requirements

FR-1: Staff sign-in with email + password; every route requires auth, unauthenticated visits redirect; 12h session; no user enumeration.
FR-2: Admin shell — full top nav on every admin route with active state, global search pill; wordmark "Logos".
FR-3: Per-route theming — /ops dark (Electric Ink, Space Grotesk, data-theme="dark"), all other routes light (Midnight Frost, Sora); tokens only, zero hand-picked hex.
FR-4: Add Person (name required; email/phone optional, format-validated; Household; Tags); exact phone/email duplicate → warn-not-block step; modals close on Cancel/Save/scrim.
FR-5: Member directory — server-side pagination, per-row summary (avatar, name+subline, tag pills, last seen).
FR-6: Filters (Members/Tags/Age/Joined/Status, stackable, Clear) + free-text search by name/household/phone from any route; ≤500ms at 2,384.
FR-7: Bulk actions via checkbox selection bar: apply Tag, add to Group, create Follow-Up for all, open Message All pre-targeted; affected-count preview.
FR-8: Member profile (person 360): header card, Tags, Groups, Notes timeline, contribution summary, attendance history, last seen; acts (+New note, Add tag); "< People" restores filters/page.
FR-9: Notes timeline — timestamped, attributed, newest-first, append-only.
FR-10: Households — grouping of Members; ≤1 per Member; roll tick-unit; disambiguates same-surname; editable from profile/Add Person.
FR-11: Statuses Visitor/Member/departed-inactive — required, filterable; intake defaults Visitor; membership % from configured stage checklist.
FR-12: Tag management — create/rename/recolor/delete, Tag Folders, exactly 5 handoff colors, live counts, delete warns with affected count.
FR-13: Tag assignment from Add Person, profile, bulk — pills and counts update instantly; filter returns exact set.
FR-14: Group management — create/edit/archive (name, category, meets, leader, capacity); category chips filter grid; capacity bar.
FR-15: Group rosters — add/remove Members; capacity soft limit (warn at/over); Groups appear on Member profile.
FR-16: Event management — create/edit (title, start/end, location, teams needed); past events remain listed; teams feed dashboard serving-need slots.
FR-17: Live-event detection — derived from start/end window; badge appears at start/clears at end ≤60s; attendance attributes to live Event or explicit staff pick.
FR-18: Serve rota + Invite to Serve modal (slot header, member search, candidate rows); Coverage bar filled/needed; invites relayed off-system in v1.
FR-19: Attendance roll — tick Households/individuals; idempotent re-tick; inactive Members greyed, explicit override only; 2–3 concurrent markers, cross-device ≤5s, running count ≤2s; author + timestamp on every record.
FR-20: Walk-in capture from roll — search, add Visitor (name+phone min) + mark present in one flow; auto Follow-Up in New (origin: roll walk-in) + system Note.
FR-21: Attendance feeds — dashboard bars, Ops heatmap ≤60s, profile history + last seen, per-Event reports; capture-source field (`staff-marked`).
FR-22: Create Follow-Up from board or profile (person, type Call/Visit/Pray/Baptism prep, due, assignee); assignee → Assigned, else New.
FR-23: Kanban transitions New/Assigned/Waiting/Done by drag AND tap-to-move; persist across reload; attributed in task history.
FR-24: Due dates — overdue/due-today visually distinct (Today = accent); overdue sorts to column top; dashboard open count = non-Done cards.
FR-25: Form builder — title + ordered fields (text/phone/email/choice/date), live preview, active/inactive ("Activate" CTA); no public URLs (would-be public path → not-found).
FR-26: Visitor intake — enter paper card against an active Form; create-or-match Visitor by exact phone; attach dated answers + Form origin; auto-Follow-Up (per-form toggle, default on); ≤60s per card.
FR-27: Record gift — Member optional (anonymous cash allowed), amount > 0, Fund, date (default today), method Cash/MoMo/Cheque; auto Receipt # unique/gapless per Assembly, never reused; filed into Batch.
FR-28: Batches & ledger views — batch totals equal row sums exactly (integer pesewas); KPI trends match filtered rows; Fund filterable.
FR-29: Welfare Ledger — per-Member pledged vs paid, balance, last payment date/method, sums exactly; shortfall filter view; migration opening balances labeled, dated, treasurer-attested.
FR-30: Reconciliation — Unconfirmed → Confirmed attributed; unconfirmed never counts as paid/confirmed; cash starts Confirmed, MoMo/cheque Unconfirmed.
FR-31: Remind & Call — from ledger row (light /contributions + dark /ops overlays) and Follow-Up cards; Remind queues consent-suppressed message with editable courteous template; Call logs dated attributed Note; cancel/send + cancel/called controls.
FR-32: Contribution integrity — create/edit/void stores actor + timestamp + before→after; voids keep Receipt #; batch totals net-of-void; audit readable in-app per Contribution.
FR-33: Message All composer — channel chips (SMS/Email/WhatsApp), subject (email only), {first_name} merge, live "Send to N" = logged recipient count; reachable-known vs reach-unknown preview for handoff rails; personalization honesty per rail.
FR-34: Delivery Rail abstraction — per-channel interface, free rails for v1, config-swappable without touching compose/target/log/consent; WhatsApp handoff states constraints in-product (~256 cap, saved-number-only, ~2 staff-hours) and emits batches ~200 with marked-sent; SMS handoff or payg per OQ-2; 1,500-recipient API broadcast ≤15min.
FR-35: Message Log — every send logged with channel, audience definition, body snapshot, per-recipient rail-honest status, attribution; 12-month answerability; per-Member history on profile.
FR-36: Consent flags — per-channel marketing consent; Message All excludes non-consented with visible excluded count pre-dispatch; opted-out provably receive nothing; consent changes dated + attributed.
FR-37: Dashboard day-at-a-glance — KPI cards, giving trend, attendance bars, open follow-ups, upcoming services, serving needs; every KPI = source query, staleness ≤5min; links land filtered.
FR-38: Serving needs on dashboard — open needs for upcoming Events; "Invite ›" opens Invite to Serve; fill updates slot + Coverage bar.
FR-39: Ops live timeline — ordered nodes, advancing to live node, instant on wall, persists; single controller device.
FR-40: Ops live views — attendance heatmap + welfare fund card + ledger updating ≤60s; Remind/Call dark overlays per FR-31.
FR-41: Prayer wall (staff-entered, newest-first) + 5-KPI strip.
FR-42: Assembly stamp — every domain record carries owning Assembly; all queries scoped by construction; uniques (Receipt #) per Assembly; no picker in v1.
FR-43: Hierarchy-ready org model — national→region→district→zone→assembly parent chain; second Assembly inserts with zero schema change.
FR-44 (spec add, CAP-16 ext, owner 2026-12-01): Per-Member welfare records viewable month by month (view-layer over dated facts; derived sums).
FR-45 (spec add, CAP-26, owner 2026-12-01): Member Support Records — support given out (transport, funeral, wedding, christening, other) as dated, attributed, typed fact records on the person; shown on the profile separate from welfare pledged/paid; totals derived and month-groupable; never alters welfare paid/balance; audited; included in CSV export.

### NonFunctional Requirements

NFR-X1: Design fidelity acceptance — every `interactions[]` entry in prototype_graph.json works on v1-built routes; side-by-side PNG comparison, token-exact colors/typography; logged deviations list only; /ops dark, rest light; "Logos"; GH₵ + tabular-nums. Gates release.
NFR-P1: Performance — member ops ≤500ms at 5,000 Members; server-side pagination everywhere; roll tick persisted ≤2s at 2,400 rows.
NFR-R1: Availability honesty — free tiers, no SLA; drilled paper-sheet fallback protocol; paid-tier upgrade after one service-day outage; roll survives 3s connectivity blips via retry.
NFR-R2: Backup & recovery — nightly automated export, 30-day retention, restore rehearsed once pre-launch; RPO 24h / RTO 4h.
NFR-S1: Security — entire system behind auth (no unauthenticated surface); secrets in env; rate-limited sign-in; HTTPS everywhere; export restricted to Staff Users; passwords hashed with adaptive KDF (scrypt via better-auth — logged deviation pending blessing).
NFR-A1: Accessibility & devices — works on the church's two existing laptops; /ops legible at 3m; roll usable one-handed on trackpad, standing.
NFR-M1 (messaging): 1,500-recipient API-rail broadcast dispatches ≤15min (throttled); handoff rails chunk into ~200-recipient staff-executable batches with progress.
NFR-C1 (CG-2 cost): infra + messaging ≤ GH₵ 400/month; free-first rails; rail switch requires stated monthly cost.
NFR-D1 (CG-1 compliance): DPC controller registration + privacy policy + supervisor + foreign-processing declaration before member data enters; CG-3 per-channel consent (Act 843 + Meta policy).

### Additional Requirements

From the architecture spine (binding; full ADs in ARCHITECTURE-SPINE.md):

- **NO starter template** — greenfield scaffold per the spine's pinned stack: Next 16.4.x (App Router, Turbopack, `cacheComponents: true`), React 19.3, TS 7.0.x, Tailwind 4.3 CSS-first, pnpm, Node 24. → Epic 1 Story 1.
- Feature-sliced monolith: `src/core/` (db+repos, audit, assembly, money, time, domain, ports, rail iface, auth, export), `src/features/<area>/` (actions/service/queries/components), `src/app/**` imports only actions/queries/components; ESLint import boundaries (AD-2).
- Server Actions are the ONLY mutation path; zero `app/api/**` except `api/backup` (AD-3, AD-18).
- `proxy.ts` global auth guard, allowlist = login/static/backup-secret-gated; CI crawl asserts redirect on every other route (AD-10).
- `core/audit.mutate()` — every write in one transaction with its audit row; append/correct-only money & message collections; index-based idempotency (AD-7).
- Assembly scope structural: `assemblyId` required + first field of compound indexes; repos take `AssemblyContext`, not raw filters (AD-4).
- Money: branded `Pesewas` integer; `core/money.formatCedis` is the only renderer (AD-5).
- Deferred-capture enums pre-declared: `AttendanceRecord.source` / `Contribution.source` (AD-6).
- Receipt counters: `counters` collection, `$inc` inside the insert transaction (AD-8).
- better-auth (Mongo adapter), email+password, flat `role:'staff'`, rate-limited login, scrypt (AD-9).
- DeliveryRail interface `dispatch(batch): RailResult | HandoffPlan`; rails: email-api, whatsapp-handoff, sms-handoff|sms-payg (AD-11).
- Cross-feature effects ONLY via registered ports: `queueReminder`, `createFollowUp`, `logCall`; one writer-feature per collection (AD-16).
- Money aggregation derived in `features/contributions/derive.ts` only; no stored totals (AD-17).
- Migration importer = CLI in `src/migration/` sharing repos + mutate(), actor `system:migration:{runId}`, `--dry-run` against staging (AD-18).
- CSV export via `core/export/` behind staff-auth Server Actions (AD-18).
- Nightly Vercel cron (1/day) → `api/backup` streams per-collection JSON to church-owned storage; restore drill pre-launch (AD-15).
- Deploy: single Vercel Hobby app in church-owned account; Atlas M0 AWS eu-west-1 (London); one production environment (AD-1, AD-15).
- `<Poll refreshMs>` client primitive: roll 3s, Ops wall 30s, dashboard 240s; `updateTag()` for read-your-writes; no websockets (conventions).
- Shared Zod schemas per feature; `ActionResult<T>` everywhere; ErrorCode enum incl. CONFLICT_DUPLICATE, CAPACITY_SOFT (AD-14).
- ObjectId ids stringified at boundaries; UTC persisted; Accra "today" only via `core/time` (AD-13).
- Tests: unit = money math, receipt counter, audit, roll idempotency + inactive exclusion, consent suppression, state machines; E2E = NFR-X1 interaction suite + auth crawl (conventions).

Sequencing gates (external, not code): OQ-3 — owner draws roll + intake designs in handoff style before those UI stories; CG-1 gates real member data entering any environment; CG-7 gate order with named owners; Vercel Hobby ToS ruling + scrypt blessing pending (defaults assumed).

### UX Design Requirements

From the frozen Design Handoff (`design-handoff/AGENTS.md` + `prototype_graph.json`, adjusted for v1 owner overrides):

- UX-DR1: Token import — `tailwind.theme.json` → Tailwind v4 `@theme` custom properties in `globals.css` (mechanical conversion, reviewed once, frozen); hex literals outside `globals.css` fail lint.
- UX-DR2: Global shell — 64px indigo-900 top nav, wordmark left ("Logos" — overrides handoff "Logo"), 8 items, active = white text + 4px gold underline; right search pill (#322C6B) + 40px avatar; content max-width 1440px on --color-page; cards --color-card radius 12 + 1px --color-line.
- UX-DR3: Button system — primary indigo-700/white; key positive CTA gold #D9A22B with dark ink; secondary card fill + line border; danger text.
- UX-DR4: KPI card pattern — 12px/600 uppercase letterspaced label → 28px/700 number (accent for money) → 13px delta line (success/warning/danger).
- UX-DR5: Table pattern — alternating page/card rows, header on frost-200, tag pills as dominant badge; "N selected" pill bottom-center on bulk selection.
- UX-DR6: Modal primitive — centered overlay + scrim, closes on Cancel/CTA/outside click (all modals); v1 builds the 10 handoff modals: Add Person, Add Contribution, New Tag, New Group, New Event, New Follow-Up, New Form ("Activate"), Message All, Invite to Serve, Remind/Call Member.
- UX-DR7: Theming — light "Midnight Frost" default; dark "Electric Ink" (lime #C6FF3D, violet #8B7BFF, Space Grotesk) scoped to `app/(ops)` via `data-theme="dark"` + `@custom-variant dark`; no other layout may set dark.
- UX-DR8: Typography — Sora across the light app (scale 32/700, 24/700, 20/600, 16/400, 14/400, 12/600 label, 28/700 numbers) via next/font; money tabular-nums with `GH₵ ` prefix + thin space (overrides handoff "$").
- UX-DR9: Kanban UI — 4 columns, dnd-kit drag + tap-to-move control, due chips (Today = accent), assignee avatars.
- UX-DR10: Charts — Recharts giving-trend chart, attendance bars (dashboard), Ops attendance heatmap + 5-KPI strip + fund card.
- UX-DR11: Remind/Call overlays — designed dark variants for /ops; NEW light-theme variants for /contributions (CG-5 light design pass).
- UX-DR12: New undesigned surfaces need a handoff-style design pass BEFORE build (CG-5/OQ-3): attendance roll, visitor-intake entry, per-Contribution audit view — tokens + shell rules apply.
- UX-DR13: Acceptance suite — Playwright: every `interactions[]` entry on v1-built routes (kiosk/give interactions excluded per logged deviations) + PNG side-by-side fidelity checks; /ops legible at 3m wall distance.
- UX-DR14: Not built in v1 (logged deviations): /kiosk/checkin, /kiosk/giving, /give, "Open Kiosk Screen ›" CTA; badge wording per OQ-12 pending sign-off.

### FR Coverage Map

See the full FR Coverage Map directly below the Epic List at the end of this document.

## Epic List

### Epic 1: Secure Shell & System Foundation
Staff sign in, navigate every route in the correct theme, and every record written from day one is audited and Assembly-scoped. Carries the greenfield scaffold (pinned stack, no starter template), the core kernel (audit `mutate()`, assembly scope, money, time, ports seam), `proxy.ts` guard + CI auth crawl.
**FRs covered:** FR-1, FR-2, FR-3, FR-42, FR-43

### Epic 2: The People Register
Staff can add, find, filter, bulk-act on, and fully understand every person — households, statuses, tags. The bulk bar ships tag/group/follow-up actions; its Message All entry point lands in Epic 7.
**FRs covered:** FR-4, FR-5, FR-6, FR-7, FR-8, FR-9, FR-10, FR-11, FR-12, FR-13

### Epic 3: Groups, Events & Serving
Ministries have rosters with soft capacity; services/programs exist with derived live-state and a filled Serve rota via Invite to Serve.
**FRs covered:** FR-14, FR-15, FR-16, FR-17, FR-18

### Epic 4: Follow-Ups & Visitor Intake ("nothing falls through")
The Monday-morning kanban works end to end; paper visitor cards become Visitors + New-column cards in ≤60s. Gate: intake-entry design pass (OQ-3) before its UI story.
**FRs covered:** FR-22, FR-23, FR-24, FR-25, FR-26

### Epic 5: Sunday Attendance
Two staff mark the room in under 45 minutes; walk-ins enter the register mid-flow with their Follow-Up already created. Gate: roll design pass (OQ-3). Sequenced after E4 (walk-in consumes the followups port) and E3 (live-event detection).
**FRs covered:** FR-19, FR-20, FR-21

### Epic 6: Money — Contributions, Batches & the Welfare Ledger
Gifts record gapless, batches reconcile, the ledger answers "what do we owe them?" in seconds — month by month — and member support given out (transport, funeral, wedding, christening) is on the person, honestly separate.
**FRs covered:** FR-27, FR-28, FR-29, FR-30, FR-32, FR-44, FR-45

### Epic 7: Messaging — one composition, honest rails, provable consent
A broadcast reaches people on their channels; Remind/Call work from the Ledger and Follow-Up cards; opted-out members provably receive nothing.
**FRs covered:** FR-31, FR-33, FR-34, FR-35, FR-36

### Epic 8: Dashboard & Ops Center — see the church today
Landing figures are real queries; the dark wall shows the service as it happens. Last functional epic so every KPI and link targets something that exists.
**FRs covered:** FR-37, FR-38, FR-39, FR-40, FR-41

### Epic 9: Launch Readiness — migrate, export, drill
The paper register migrates with treasurer-attested balances and a rehearsed dry-run; CSV export + nightly JSON backup + restore drill + runbook complete; NFR-X1/P1 acceptance hardening.
**FRs covered:** none directly — carries CAP-24/25, NFR-R2, NFR-X1/P1 verification, CG-1/4/6/7 gates.

**Dependency order:** 1 → 2 → {3, 6} → 4 → 5 → 7 → 8 → 9.

### FR Coverage Map

FR-1: Epic 1 - staff sign-in + auth guard
FR-2: Epic 1 - shell, nav, search pill
FR-3: Epic 1 - per-route theming
FR-4: Epic 2 - Add Person + duplicate warning
FR-5: Epic 2 - member directory
FR-6: Epic 2 - filters + search
FR-7: Epic 2 - bulk bar (Message All entry lands E7)
FR-8: Epic 2 - person 360
FR-9: Epic 2 - Notes timeline
FR-10: Epic 2 - households
FR-11: Epic 2 - statuses + membership %
FR-12: Epic 2 - tag management
FR-13: Epic 2 - tag assignment
FR-14: Epic 3 - group management
FR-15: Epic 3 - rosters + soft capacity
FR-16: Epic 3 - event management
FR-17: Epic 3 - live-event detection
FR-18: Epic 3 - serve rota + Invite to Serve
FR-19: Epic 5 - attendance roll
FR-20: Epic 5 - walk-in capture
FR-21: Epic 5 - attendance feeds
FR-22: Epic 4 - create Follow-Up
FR-23: Epic 4 - kanban transitions
FR-24: Epic 4 - due dates + workload
FR-25: Epic 4 - form builder
FR-26: Epic 4 - visitor intake
FR-27: Epic 6 - record gift + receipt integrity
FR-28: Epic 6 - batches + ledger views
FR-29: Epic 6 - welfare ledger
FR-30: Epic 6 - reconciliation
FR-31: Epic 7 - Remind + Call (needs messaging rails)
FR-32: Epic 6 - contribution audit trail
FR-33: Epic 7 - Message All composer
FR-34: Epic 7 - delivery rails
FR-35: Epic 7 - message log
FR-36: Epic 7 - consent + suppression
FR-37: Epic 8 - dashboard day-at-a-glance
FR-38: Epic 8 - serving needs on dashboard
FR-39: Epic 8 - ops live timeline
FR-40: Epic 8 - ops live views
FR-41: Epic 8 - prayer wall + KPI strip
FR-42: Epic 1 - assembly stamp (structural from day one)
FR-43: Epic 1 - hierarchy-ready model
FR-44: Epic 6 - monthly welfare breakdown (spec add)
FR-45: Epic 6 - member support records (spec add)

## Epic 1: Secure Shell & System Foundation

Staff sign in, navigate every route in the correct theme, and every record written from day one is audited and Assembly-scoped.
**FRs covered:** FR-1, FR-2, FR-3, FR-42, FR-43 · **NFRs:** NFR-S1, NFR-X1 (tokens/fonts/shell), NFR-A1 · **ADs:** AD-1…AD-5, AD-9, AD-10, AD-12, AD-13 · **UX-DRs:** 1, 2, 3, 7, 8

### Story 1.1: Greenfield scaffold with design tokens and architecture boundaries

As a developer-owner,
I want the app scaffolded exactly per the pinned stack with handoff tokens loaded and lint-enforced boundaries,
So that every later story lands in the right structure with zero token drift.

**Acceptance Criteria:**

**Given** an empty repo connected to a church-owned GitHub account and Vercel Hobby project (AD-1)
**When** the scaffold is created
**Then** Next 16.4.x (App Router, Turbopack, `cacheComponents: true`), React 19.3, TypeScript 7.0.x (+ `@typescript/typescript6` alias), Tailwind 4.3 CSS-first, pnpm, Node 24 are pinned and the app deploys to a production URL over HTTPS
**And** `tailwind.theme.json` is mechanically converted once into `@theme` custom properties in `globals.css` (UX-DR1); the conversion diff is reviewed against the handoff and frozen
**And** ESLint enforces: hex literals outside `globals.css` fail; `import/no-restricted-paths` blocks feature→feature imports and any `core`→feature import (AD-2)
**And** the directory skeleton exists: `app/(shell)`, `app/(ops)`, `src/core/`, `src/features/`, `src/migration/`, `e2e/`
**And** Sora (light) and Space Grotesk (dark) load via `next/font`; the env schema (Zod) parses `ASSEMBLY_ID`, Atlas URI, and auth secrets at boot, fail-fast (AD-13, conventions)

### Story 1.2: Staff sign-in with email and password

As a Staff User,
I want to sign in with email and password and hold a session,
So that I can use the system on the church's laptops without anyone else getting in.

**Acceptance Criteria:**

**Given** better-auth (MongoDB adapter) configured with email+password only, no providers (AD-9)
**When** a valid staff user signs in at `/login`
**Then** a session cookie is issued with 12-hour expiry and the user lands on `/dashboard` (empty-state acceptable)
**And** a failed sign-in shows one generic error that does not distinguish unknown email from wrong password (FR-1)
**And** repeated failed attempts are rate-limited (NFR-S1)
**And** passwords are stored via better-auth's scrypt default — logged deviation from PRD wording, per spine AD-9
**And** Staff Users are seeded via a `src/migration/` CLI (actor `system:bootstrap`) — there is no public registration (AD-18 pattern)

### Story 1.3: Zero public surface — global guard and CI crawl

As the church,
I want every route locked behind auth by default,
So that v1's "no member-facing surface" conviction is structural, not aspirational.

**Acceptance Criteria:**

**Given** `proxy.ts` guards all routes with an allowlist of exactly `/login` and static assets; the backup route is added in Story 9.3 with secret gating (AD-10)
**When** an unauthenticated request hits any other path, including unknown paths
**Then** it redirects to `/login`
**And** a CI test crawls the route tree and asserts the redirect for every non-allowlisted path (NFR-S1; part of the NFR-X1 suite)
**And** session expiry mid-work returns to sign-in (FR-1)

### Story 1.4: Admin shell — top nav, wordmark, search pill presence

As a Staff User,
I want the full nav on every admin route with clear active state,
So that everything is one click away anywhere in the app.

**Acceptance Criteria:**

**Given** the shell renders 64px indigo-900 top nav per UX-DR2
**When** any admin route renders
**Then** all 8 nav items (Dashboard, People, Contributions, Tags, Groups, Events, Follow-Ups, Forms) are present on every admin route and navigate correctly; active item shows white text + 4px gold underline
**And** the wordmark reads "Logos" (owner override of the handoff's "Logo")
**And** the search pill renders per handoff (`#322C6B` field) — behavior arrives in Story 2.4; content max-width 1440px; cards `--color-card` radius 12 + 1px `--color-line`
**And** the primary/gold/secondary/danger button system (UX-DR3) and KPI-card pattern (UX-DR4) exist in `components/ui` with a visual test page

### Story 1.5: Per-route theming — dark is scoped to /ops

As the service team,
I want /ops to render dark and everything else light, always,
So that the wall display never bleeds into office work (and vice versa).

**Acceptance Criteria:**

**Given** the dark "Electric Ink" theme exists as a `@custom-variant dark` scoped to the `app/(ops)` layout via `data-theme="dark"` (AD-12, UX-DR7)
**When** `/ops` renders (content arrives in Epic 8; layout + probe render now)
**Then** lime #C6FF3D / violet #8B7BFF accents and Space Grotesk apply only inside the (ops) subtree
**And** no other layout can set `data-theme` (enforced by lint/review rule)
**And** an e2e check asserts computed token difference between a probe route in (shell) and (ops) (FR-3)

### Story 1.6: Audited, Assembly-scoped write path (`mutate()`)

As the treasurer and pastor,
I want every write stamped with who did it, when, and to which Assembly, atomically,
So that the audit trail is unskippable from the very first record.

**Acceptance Criteria:**

**Given** `core/audit.mutate({ actor, action, entity, before, after, meta })` wraps all repository writes (AD-7)
**When** any mutation runs
**Then** the domain change and its audit row commit in one MongoDB transaction (M0 replica set — verified); on failure, both roll back
**And** every domain schema carries `assemblyId` required, indexed, first field of every compound index; repositories take `AssemblyContext` as mandatory first arg and never accept raw filters (AD-4)
**And** raw model imports outside `core/db` fail lint
**And** `contributions`, `welfareEntries`, `consentChanges`, `attendanceRecords`, `messages` expose no `deleteOne`/`updateOne` outside `mutate()` (append/correct-only)
**And** unit tests cover: audit row shape `{actor, action, entity, before, after, at, meta}`; rollback on injected failure; assembly scope cannot be bypassed

### Story 1.7: Money, time and domain primitives

As a developer-owner,
I want cedis, Accra "today" and state machines defined once,
So that no feature invents its own rounding or timezone math.

**Acceptance Criteria:**

**Given** `core/money` exports branded `Pesewas` integers + `formatCedis` (`GH₵ ` + thin space + tabular-nums) (AD-5, UX-DR8)
**And** `core/time` is the only place computing "today/this week" (Africa/Accra; timestamps persisted UTC) (AD-13)
**And** `core/domain` holds shared enums + transition tables (Follow-Up, Contribution confirm/void, RailStatus, capture sources `'staff-marked' | 'kiosk' | 'public-give' | 'clocking'`) (AD-6, conventions)
**When** unit tests run
**Then** money formatting/integer math are exact (no float path); the Accra/UTC midnight boundary behaves; `ActionResult<T>` + ErrorCode helpers (incl. `CONFLICT_DUPLICATE`, `CAPACITY_SOFT`) exist per AD-14

### Story 1.8: Assembly hierarchy model, seeded single assembly

As the denomination's future self,
I want Assemblies modeled in their real hierarchy from day one,
So that a second assembly (or roll-ups) never forces a rebuild.

**Acceptance Criteria:**

**Given** an `assemblies` collection with parent-chain fields (national → region → district → zone → assembly), seeded with the one real assembly (FR-42, FR-43)
**When** the app boots
**Then** `ASSEMBLY_ID` from env resolves via `core/assembly` and builds `AssemblyContext` for all requests; no Assembly picker exists
**And** a test inserts a second Assembly with a full parent chain with zero schema change
**And** the design notes record that Receipt-number uniqueness (Story 6.1) is per-Assembly-scoped (AD-8, FR-42)

## Epic 2: The People Register

Staff can add, find, filter, bulk-act on, and fully understand every person — households, statuses, tags. The center of the system.
**FRs covered:** FR-4…FR-13 · **NFRs:** NFR-P1 · **UX-DRs:** 5, 6 (modal primitive) · **ADs:** AD-2, AD-4, AD-14

### Story 2.1: Add Person and the Member directory

As a Staff User,
I want to add a person and see everyone in a paginated table,
So that the paper register starts dying on day one.

**Acceptance Criteria:**

**Given** the modal primitive (centered, scrim, closes on Cancel/CTA/outside click — UX-DR6) wraps all app modals from this story on
**When** a Staff User saves Add Person with name (+ optional email/phone, format-validated when present)
**Then** the person persists through `mutate()` with status default Visitor, and appears in `/people` with the row pattern per handoff (avatar, name+subline, tag-pill slot, last seen "—" until attendance exists) (FR-4, FR-5)
**And** an exact phone/email match against an existing Member surfaces the warn-not-block duplicate step (`CONFLICT_DUPLICATE`); saving anyway is allowed (FR-4)
**And** `/people` is server-side paginated with the "1–7 of 2,384" pattern and stays responsive at 5,000 seeded members (page ≤2s cold) (NFR-P1)
**And** the e2e modal-close trio (Cancel / Save / scrim) passes (UX-DR6)

### Story 2.2: Households

As a Staff User,
I want to group Members into Households,
So that families disambiguate and Sunday's roll can tick one row per home.

**Acceptance Criteria:**

**Given** a `households` collection and ≤1 household per Member (FR-10)
**When** a Staff User assigns a household from Add Person or the Member profile
**Then** the directory subline shows the household, disambiguating same-surname Members (UJ-1 edge case)
**And** a Member can be moved to another household and the change is audited
**And** the model is ready for the roll's tick-unit semantics (Story 5.2 consumes it; no forward dependency in reverse)

### Story 2.3: Tag folders, tag management and assignment from Add Person

As a Staff User,
I want colored Tags under folders with live counts,
So that ministries, stages and lists are one filter away.

**Acceptance Criteria:**

**Given** Tag + Tag Folder CRUD on `/tags` matching the handoff (folder sidebar, card grid) (FR-12)
**When** a Staff User creates a Tag
**Then** the modal offers exactly the 5 handoff colors and requires one; the new Tag appears with count 0
**And** deleting a Tag warns with the affected member count, then removes pills everywhere and updates counts
**And** Add Person can attach Tags (chips per handoff); pills render on directory rows instantly (FR-13, partial — profile/bulk paths in 2.5/2.8)
**And** each Tag's count reflects live assignments

### Story 2.4: Filters, search pill and result counts

As a Staff User,
I want stackable filters and a search pill on every route,
So that any "who is…?" is answered in under ten seconds (SM-2).

**Acceptance Criteria:**

**Given** the `/people` toolbar filters Members/Tags/Age/Joined/Status + Clear, and the shell search pill (FR-6, FR-2)
**When** filters combine
**Then** results intersect, Clear restores the full list, and the result count updates live
**And** searching any exact Member name in a 2,384-member dataset returns them in ≤500ms (substring on name/household/phone; no fuzzy) from any admin route, landing on `/people` filtered — one tap to their profile
**And** `/people?q=` is deep-linkable so the dashboard can link later (FR-37 uses it in E8)

### Story 2.5: Member profile — person 360

As a Staff User,
I want one screen that shows everything about a person,
So that I answer at the desk without opening five places.

**Acceptance Criteria:**

**Given** row-click from `/people` opens `/people/:id` per handoff (FR-8)
**Then** the header card shows avatar, status, household, membership % (placeholder 0 until 2.7), Tags, Groups (empty until E3 populates — section present per design)
**And** + New note and Add tag actions work (notes wired in 2.6; tag add reuses 2.3 assignment)
**And** contribution summary and attendance history sections render "nothing recorded yet" honestly — their exactness ACs are asserted in Stories 5.5 and 6.5 when the data exists
**And** "< People" returns with prior filters and page intact (FR-8)

### Story 2.6: Notes timeline

As a Staff User,
I want timestamped, attributed Notes on a person,
So that pastoral memory is shared and honest about its author.

**Acceptance Criteria:**

**Given** + New note on the profile (FR-9)
**When** a note is saved
**Then** it appears newest-first with author Staff User name and time, through `mutate()`
**And** Notes are append-only in v1: no edit or delete affordance exists
**And** Notes created by system flows (walk-in origin, Call logging) are visibly system-styled — the write path for those arrives via `logCall` port (Story 7.8); Notes storage supports an actor today

### Story 2.7: Statuses and membership progress

As a Staff User,
I want Visitor → Member tracked with a progress indicator,
So that new faces visibly become family (UJ-3).

**Acceptance Criteria:**

**Given** statuses Visitor / Member / departed-inactive as a required, filterable field (FR-11)
**When** intake or Add Person creates a person
**Then** the default status is Visitor and the Status filter includes all three
**And** the profile membership % renders from a configurable stage checklist (Tags-backed stages; exact formula deferred OQ-6) and updates as stages are marked
**And** changing status is audited

### Story 2.8: Bulk selection bar and apply-Tag

As a Staff User,
I want to select many Members and act at once,
So that tagging a ministry list is not 40 clicks.

**Acceptance Criteria:**

**Given** checkboxes on `/people` rows and the bottom-center "N selected" pill bar per handoff (FR-7, UX-DR5)
**When** the first checkbox is ticked
**Then** the bar appears with count and the actions available today: apply Tag, and disabled-with-tooltip slots for "Add to Group" (Epic 3), "Create Follow-Ups" (Epic 4), "Message All" (Epic 7) — progressive delivery of one bar, no dead buttons
**And** apply Tag previews the affected count before executing and updates pills + tag counts instantly
**And** selection survives pagination within the page and clears explicitly

**Epic 2 complete:** 8 stories · FR-4…FR-13 covered (FR-7's other three buttons land in E3/E4/E7 by design) · all person writes audited and Assembly-scoped.

## Epic 3: Groups, Events & Serving

Ministries have rosters with soft capacity; services/programs exist with derived live-state and a filled Serve rota.
**FRs covered:** FR-14…FR-18 · **UX-DRs:** 6 (modals), 14 (no kiosk CTA)

### Story 3.1: Group management

As a Staff User,
I want to create and archive Groups with categories and capacity,
So that every ministry is on the map with a ceiling in view.

**Acceptance Criteria:**

**Given** `/groups` card grid per handoff + New Group modal (name, category, meets, leader, capacity) (FR-14, UX-DR6)
**When** groups exist and category chips are clicked
**Then** the grid filters by category; each card shows category chip, meets line, leader, capacity bar
**And** edit and archive work; archived groups leave the grid but keep rosters (archive state, not delete — conventions)

### Story 3.2: Group rosters with soft capacity

As a Staff User,
I want to add and remove Members from a Group's roster,
So that service teams fill up without phone-list chaos.

**Acceptance Criteria:**

**Given** a roster panel on the group view with member avatar stacks (FR-15)
**When** a Staff User adds Members past capacity
**Then** it is allowed but the bar shows at/over limit with a warning (`CAPACITY_SOFT`) — soft limit per PRD assumption
**And** group memberships appear on the Member profile's Groups section (completes FR-15/FR-8 link)
**And** roster changes are audited

### Story 3.3: Bulk "Add to Group"

As a Staff User,
I want the bulk bar to add a selection to a Group at once,
So that rostering a nominated class takes one action.

**Acceptance Criteria:**

**Given** the bulk bar slot from Story 2.8 (FR-7)
**When** Staff User picks a target Group and confirms
**Then** the preview shows the affected count; every selected Member joins the roster through `mutate()`, soft-capacity warning applies once for the whole batch

### Story 3.4: Event management

As a Staff User,
I want to create and edit Events with teams needed,
So that the Sunday and program calendar lives in the system.

**Acceptance Criteria:**

**Given** `/events` + New Event modal (title, start/end, location, teams needed) (FR-16, UX-DR6)
**Then** saved Events render as cards with date/location/teams; past Events remain listed
**And** the "Open Kiosk Screen ›" CTA from the handoff is NOT built (logged deviation — UX-DR14); the badge area is reserved for 3.5
**And** Event start/end store UTC, display Accra via `core/time`

### Story 3.5: Live-event detection and badge

As the service team,
I want the system to know which Event is live right now,
So that attendance and Ops always key off the right service.

**Acceptance Criteria:**

**Given** live state derives from `Event.startAt/endAt` vs `core/time` now (FR-17)
**When** an Event's window starts/ends
**Then** the badge appears at start and clears at end without reload longer than the poll interval (≤60s; badge text pending OQ-12 — implement with a single text constant)
**And** helpers expose "the live Event" for later roll/Ops use; with no live Event, consumers must ask staff to pick — a silent nearest-Event fallback is forbidden

### Story 3.6: Serve rota and Invite to Serve

As a Staff User,
I want to fill Serve slots and invite candidates from a modal,
So that no slot goes unfilled because nobody asked.

**Acceptance Criteria:**

**Given** per-Event Serve rota with slots from teams-needed, Coverage bar filled/needed (FR-18)
**When** a Staff User opens Invite to Serve (slot header, member search, candidate rows per handoff) and confirms
**Then** the assignment records, the Coverage bar updates without manual refresh, and it is audited
**And** v1 invites are recorded in-app only — an honest note in the modal states staff relay invites off-system (OQ-7 disposition)

**Epic 3 complete:** 6 stories · FR-14…FR-18 covered.

## Epic 4: Follow-Ups & Visitor Intake — "nothing falls through"

The Monday-morning kanban works end to end; paper visitor cards become Visitors + New-column cards in ≤60s.
**FRs covered:** FR-22…FR-26 · **ADs:** AD-16 (`createFollowUp` port) · **Gates:** intake-entry design pass (OQ-3/CG-5)
**UX-DRs:** 6, 9

### Story 4.1: Follow-Up kanban with creation

As the associate pastor,
I want a four-column board of care items tied to people,
So that the board IS the Sunday debrief (UJ-3).

**Acceptance Criteria:**

**Given** `/follow-ups` New/Assigned/Waiting/Done columns per handoff + New Follow-Up modal (person, type Call/Visit/Pray/Baptism prep, due, assignee) (FR-22, UX-DR6/9)
**When** a Follow-Up is created with an assignee
**Then** it lands in Assigned; without one, in New; creating from a Member profile pre-fills the person and shows on both board and profile
**And** the `createFollowUp({ personId, origin, type? })` port is declared in `core/ports/` and implemented/registered by `features/followups` (AD-16) — this is the ONLY way any other feature ever creates a Follow-Up; deduped per origin
**And** cards show type chip, due chip, assignee avatar per handoff

### Story 4.2: Kanban transitions — drag and tap-to-move

As a Staff User on a low-end laptop,
I want to move cards by drag or by a tap control,
So that the board works however my hands and hardware cooperate.

**Acceptance Criteria:**

**Given** dnd-kit with `@dnd-kit/core` 6.3.1 frozen + sortable 10.x (stack pin)
**When** a card moves between any columns (drag or tap-to-move control)
**Then** the move persists across reload, is attributed (who/when) in task history, and follows the `core/domain` transition table with drag-any allowed and logged (FR-23, conventions)
**And** the transition is one `mutate()` write

### Story 4.3: Due dates, overdue sorting and workload

As the associate pastor,
I want overdue and today items to shout,
So that the Monday sweep starts where it must.

**Acceptance Criteria:**

**Given** due chips render Today in the accent color, overdue visually distinct (FR-24)
**Then** overdue cards sort to the top of their column, then by due date
**And** each assignee's load is visible via avatars on cards; an open-items count (non-Done) is queryable — the dashboard consumes it in E8 with exact-match AC

### Story 4.4: Bulk "Create Follow-Ups"

As a Staff User,
I want to create a Follow-Up for every Member in a selection,
So that an entire new-convert class gets assigned care in one action.

**Acceptance Criteria:**

**Given** the bulk bar slot (FR-7)
**When** Staff User confirms with type/due/assignee chosen once
**Then** the preview shows the affected count and N Follow-Ups are created in New (or Assigned if assignee set) via the same service path as 4.1, each attributed and audited

### Story 4.5: Form builder

As a Staff User,
I want to define intake Forms with ordered fields,
So that visitor data is captured consistently by whoever holds the pen.

**Acceptance Criteria:**

**Given** `/forms` + New Form modal: title, field rows (text/phone/email/choice/date), + Add field, reorder, live preview (FR-25, UX-DR6)
**Then** the CTA ships as "Activate" and forms carry active/inactive state visible on the route (logged deviation from "Publish")
**And** no public URL exists for any Form: a request to any would-be public path returns not-found (verified by the CI crawl from 1.3)

### Story 4.6: Staff Visitor intake

As a Staff User,
I want to enter a paper visitor card against an active Form in under a minute,
So that every visitor is in the register and on someone's list by Monday.

**Acceptance Criteria:**

**Given** the intake-entry screen follows the handoff-style design pass completed BEFORE build (CG-5/OQ-3, reviewed by Efua)
**When** Staff User submits an intake against an active Form (fields rendered from the Form definition)
**Then** the person is created as a Visitor — or matched by exact phone to an existing Member and attached instead of duplicated — with answers stored dated and Form-originated (FR-26, FR-4 rule)
**And** a Follow-Up is auto-created in New via the `createFollowUp` port with the Form name as origin; a per-form toggle (default on) controls it
**And** the intake appears in `/people` linked to the Form and dated; end-to-end entry time ≤60s for a typical card (name, phone, address, one choice)

**Epic 4 complete:** 6 stories · FR-22…FR-26 covered · createFollowUp port live for Epic 5's walk-ins.

## Epic 5: Sunday Attendance

Two staff mark the room in under 45 minutes; walk-ins enter the register mid-flow.
**FRs covered:** FR-19, FR-20, FR-21 · **NFRs:** NFR-P1 (tick ≤2s), NFR-R1 (blip retry), NFR-A1 (one-handed, standing) · **ADs:** AD-6, AD-7 · **Gate:** roll design pass (OQ-3, reviewed by Ama)

### Story 5.1: Attendance roll design pass (gate deliverable)

As the owner-developer,
I want the roll screen designed in handoff style before code,
So that CG-5 discipline holds on the most-used new surface.

**Acceptance Criteria:**

**Given** no handoff design exists for the roll (undesigned surface)
**When** the design pass runs
**Then** a roll spec in handoff style lands in `design/` — Household-grouped rows with expand-to-individuals, running count header, quick-add/search, greyed inactive rows, tick states, one-handed trackpad ergonomics — using tokens/shell/modal rules
**And** Ama (roll operator) reviews and signs off before Story 5.2 starts
**And** the e2e fidelity checklist pattern from NFR-X1 gets an entry for the roll

### Story 5.2: Mark the roll

As Sister Ama,
I want to tick Households and people present with one tap per row,
So that the count matches the room by the second hymn (UJ-2).

**Acceptance Criteria:**

**Given** an Event's roll opened from `/attendance` — live Event auto-selected, otherwise explicit staff pick, never a silent fallback (FR-17 interplay) (FR-19)
**When** a Household row is ticked
**Then** all its Members gain Attendance Records once (unique `(eventId, memberId)` index — retry-safe idempotency, AD-7); re-tick shows "already marked"
**And** departed/inactive Members in the household show greyed and are NOT auto-marked; explicit per-person override marks them (FR-19)
**And** the header shows running present/roster (e.g. "412 of 2,384"); a tick persists ≤2s at a 2,400-row roster (NFR-P1)
**And** every record stores authoring Staff User, UTC timestamp, `source: 'staff-marked'` (FR-19, AD-6)
**And** a 3-second connectivity blip retries the write without losing the tick (NFR-R1)
**And** marking is usable one-handed on a trackpad (NFR-A1; e2e covers keyboard/touch path)

### Story 5.3: Concurrent marking with live counts

As two staff at two entrances,
I want each other's ticks to appear within seconds,
So that we never double-count or argue about the number.

**Acceptance Criteria:**

**Given** the `<Poll refreshMs>` client primitive (conventions) with roll views at 3s + `updateTag()` read-your-writes
**When** staff A ticks a row on device A
**Then** device B shows the tick within ≤5s (FR-19)
**And** per-row last-write-wins with row-level writes only — no whole-roll lock (conventions)
**And** running counts update ≤2s after any device's tick

### Story 5.4: Walk-in capture from the roll

As Sister Ama,
I want to add the Ofori family as Visitors and mark them present without leaving the roll,
So that walk-ins are in the register before they leave the building.

**Acceptance Criteria:**

**Given** roll quick-search finds no Ofori (FR-20)
**When** Staff User uses inline add (name + phone minimum) and confirms
**Then** the family exists as Visitors, present today, first-seen today AND last-seen today, visible in `/people` immediately
**And** each new Visitor gets a Follow-Up in New via `createFollowUp` port (origin: roll walk-in, deduped) and a system Note records the origin (FR-20, SM-3 guarantee)
**And** the visitor-creation respects FR-4 duplicate warning if phone matches an existing Member — in that case it marks present instead of duplicating

### Story 5.5: Attendance history and feeds

As a Staff User,
I want attendance to power last-seen, history and reports,
So that "when did we last see them?" is instant.

**Acceptance Criteria:**

**Given** Attendance Records as the single source (FR-21)
**When** views read attendance
**Then** the Member profile's attendance history + "last seen" match the records exactly (completes FR-8's deferred exactness AC); the directory last-seen column fills
**And** weekly attendance (last ≈12 services, per Member and totals) answers from profile and Event views
**And** a shared, tested read interface exists that Epic 8's dashboard bars and Ops heatmap will consume (no forward dependency in reverse — feeds render when Epic 8 builds its surfaces)

**Epic 5 complete:** 5 stories · FR-19…FR-21 covered · roll gated on its own design pass first.

## Epic 6: Money — Contributions, Batches & the Welfare Ledger

Gifts record gapless, batches reconcile, the ledger answers "what do we owe them?" in seconds — month by month — and member support given out sits on the person, honestly separate.
**FRs covered:** FR-27…FR-30, FR-32, FR-44, FR-45 · **ADs:** AD-5, AD-7, AD-8, AD-17 · **UX-DRs:** 4, 6 · **Gate:** per-Contribution audit-view design pass (CG-5, lightweight)

### Story 6.1: Record a gift with gapless receipt numbers

As Brother Kwame,
I want to record Sunday's gifts gift-by-gift with automatic receipt numbers,
So that the cash bag, MoMo credits and cheques are all on the books before I sleep.

**Acceptance Criteria:**

**Given** Add Contribution modal per handoff — Member optional, amount > 0, Fund, date default today, method chips Cash/MoMo/Cheque, auto Receipt # preview (FR-27, UX-DR6)
**When** a gift is saved
**Then** the Receipt # comes from the `counters` collection (`R-{assemblyCode}-{000000}`), `$inc` **inside the same transaction as the insert** — a failed insert burns no number; unique per Assembly, never reused, survives concurrent entry from two devices (FR-27, AD-8, FR-42)
**And** amounts persist as `Pesewas` integers and display via `formatCedis` (AD-5)
**And** anonymous (no Member) gifts record fine; identified gifts attach to the Member
**And** the gift files into today's Batch (created if absent) and the whole write is audited (AD-7)

### Story 6.2: Batches, ledger views and derived money (derive.ts)

As the treasurer,
I want batch totals I can defend line by line,
So that the ledger and my calculator always agree.

**Acceptance Criteria:**

**Given** `/contributions` summary KPIs + batch list + rows per handoff, and `features/contributions/derive.ts` as the ONLY money-sum module (AD-17)
**When** any batch total, KPI or Fund-filtered figure renders
**Then** it equals the exact sum of its underlying rows — no stored/denormalized totals anywhere (FR-28)
**And** KPI trend figures match an equivalent filter of the row list
**And** Fund is a filterable dimension; batch expands to its rows
**And** unit tests prove sum-equality under insert/void/confirm mixes (tests convention: money math)

### Story 6.3: Edit, void and the contribution audit view

As the treasurer,
I want misentries corrected loudly, never silently,
So that the ledger can be defended in front of the board (UJ-4 climax).

**Acceptance Criteria:**

**Given** edit and void flows on a Contribution, both through `mutate()` (FR-32)
**When** a gift is voided
**Then** the Receipt # is kept with a void state; batch totals distinguish net-of-void; nothing is deleted (FR-27/FR-32)
**When** a gift is edited
**Then** before→after values, actor and timestamp are stored
**And** a readable per-Contribution audit list (who/when/before→after) renders on the contribution view following the lightweight CG-5 design pass completed before build
**And** the honest limitation is documented in the runbook, not the UI: in-app audit disciplines staff, operator DB access is CG-6's human control

### Story 6.4: Reconciliation against statements

As the treasurer,
I want to confirm gifts against the MoMo statement one by one,
So that unconfirmed money is never counted as proven.

**Acceptance Criteria:**

**Given** contributions carry Confirmed/Unconfirmed state with `unconfirmed→confirmed` transition table (FR-30)
**When** staff-recorded cash is entered it starts Confirmed; MoMo/cheque start Unconfirmed (PRD assumption, FR-30)
**And** confirming is attributed (who/when) and filterable in the ledger views
**And** derived totals keep recorded-vs-confirmed separate everywhere (KPIs show both; confirmed drives the trend chart) (AD-17)
**And** unconfirmed amounts never count as paid in the welfare ledger (proved by unit test wiring 6.4→6.5)

### Story 6.5: Welfare Ledger — pledged, paid, shortfall, month by month

As Efua at the desk,
I want a member's welfare picture — total and month by month — before the family finishes standing there,
So that reminders are trustworthy and never awkward (UJ-1).

**Acceptance Criteria:**

**Given** `welfareEntries` storing pledges and payments as FACT records only — `paid`/`balance` never stored fields (FR-29, AD-17)
**When** a ledger row renders
**Then** pledged, paid, balance, last payment date/method all derive from `derive.ts` and sum exactly to Contribution records
**And** a per-Member month-by-month breakdown of welfare records is available (FR-44 — dated facts grouped by Accra month)
**And** the shortfall view sorts/filters "who is in shortfall" (FR-29)
**And** payments can be recorded against a Member's pledge from the ledger; pledges can be set/adjusted, all audited
**And** the Member profile's contribution summary now matches the ledger exactly (completes FR-8's deferred AC)
**And** ledger load stays ≤500ms-class interactive at full roster scale (NFR-P1 spirit; pagination/virtualization as needed)

### Story 6.6: Member support records (transport, funeral, wedding, christening)

As staff,
I want to record what the church gave OUT to a member — transport money, funeral or wedding or christening support —
So that benevolence is remembered, attributed and totalable without touching the welfare ledger.

**Acceptance Criteria:**

**Given** a `supportRecords` collection: Member, type enum (`transport | funeral | wedding | christening | other`), amount (Pesewas), date, note, authoring Staff User, via `mutate()` (FR-45, CAP-26)
**When** staff add a support record from the Member profile (and `/contributions` context where useful)
**Then** the profile shows a "Support Received" section, dated and attributed, with totals derived by the single money module (AD-17) and groupable by month
**And** support records NEVER alter welfare pledged/paid/balance — a unit test proves a support insert leaves the ledger byte-identical
**And** records are editable/voidable only through audited flows like contributions
**And** support records are included in the CSV entity list for Story 9.2

**Epic 6 complete:** 6 stories · FR-27…FR-30, FR-32, FR-44, FR-45 covered · FR-31's Remind/Call intentionally lands in Epic 7 (its rails are the dependency).

## Epic 7: Messaging — one composition, honest rails, provable consent

A broadcast reaches people on their channels; reminders come from the Ledger; opted-out members provably receive nothing.
**FRs covered:** FR-31, FR-33…FR-36 · **ADs:** AD-11, AD-16 · **NFRs:** NFR-M1, NFR-C1 · **UX-DRs:** 6, 11

### Story 7.1: Consent flags on every Member

As the church,
I want per-channel marketing consent recorded on every person from the start,
So that Act 843 and Meta policy are satisfied before any send exists (CG-3).

**Acceptance Criteria:**

**Given** a `consentChanges` collection (append-only) + current per-channel state derivable per Member (SMS/Email/WhatsApp) (FR-36)
**When** staff view or change a Member's consent on the profile
**Then** every change is dated and attributed; the current state renders per channel with an explicit unknown/opted-in/opted-out distinction (default unknown = treated as NOT consented for marketing)
**And** intake and Add Person capture consent state honestly (unknown allowed, never silently opted-in)

### Story 7.2: DeliveryRail interface and the email API rail

As the system,
I want one per-channel rail interface with email live on a free API tier,
So that real dispatch exists without any vendor leaking into product code (FR-34, AD-11).

**Acceptance Criteria:**

**Given** `core/messaging/DeliveryRail` — `dispatch(batch): RailResult | HandoffPlan` — with implementations in `features/messaging/rails/` selected by env config (AD-11)
**When** a batch dispatches on the email-api rail (free transactional tier, SPF+DKIM configured on the church domain)
**Then** sends are throttled to rail limits with a 1,500-recipient broadcast completing ≤15min (NFR-M1), per-recipient results (delivered/failed) recorded
**And** composer/log/consent code above the interface contains no provider specifics — swapping the rail is a config + one file change (test proves the seam)
**And** total cost stays within NFR-C1 (free tier; cost line in the runbook)

### Story 7.3: Message All composer and targeting

As Efua,
I want one composition targeted at a filter, selection or the whole roll with an honest recipient preview,
So that the vigil announcement goes out once, correctly (UJ-5).

**Acceptance Criteria:**

**Given** Message All modal per handoff (channel chips SMS/Email/WhatsApp, subject for email, body with `{first_name}`) opened from `/people`, the bulk bar (completing FR-7's last slot) or profile (FR-33)
**When** staff compose against the current filter/selection
**Then** "Send to N" is computed live and equals the eventual logged recipient-list length exactly
**And** per-channel consent suppression runs BEFORE dispatch preview: excluded-by-opt-out count shows in the preview (FR-36 wiring)
**And** for handoff rails the preview separates reachable-known vs reach-unknown (e.g. "312 targeted · 187 reachable on WhatsApp") — the reachability rule ships here
**And** `{first_name}` renders per-recipient on API rails; on shared-text rails the composer states the limitation and offers a generic salutation or per-recipient preview list
**And** 15-minute/200-batch NFR-M1 numbers are surfaced honestly in send progress UI

### Story 7.4: Message Log — rail-honest, 12-month answerable

As the pastor,
I want every send logged with audience, body snapshot and per-recipient status,
So that "did we tell them?" has an evidential answer (FR-35).

**Acceptance Criteria:**

**Given** every broadcast/Remind/handoff-marked send logs: channel, audience definition, body snapshot, per-recipient Message rows with `RailStatus`, attribution, timestamps (FR-35)
**When** the log opens on `/messaging` (list) and the Member profile (per-person history)
**Then** statuses distinguish API (delivered/failed) vs handoff (staff-marked-sent) honestly — no fake "delivered" on handoffs
**And** 12-month query answers what/whom/when/rail/status; suppression reasons appear as logged rows (FR-36)
**And** per-Member message history renders newest-first on the profile

### Story 7.5: WhatsApp handoff rail with reach honesty

As Efua,
I want the app to hand me WhatsApp batches I can actually execute — and to tell me the truth about reach,
So that the free rail is honest labor, not silent failure (FR-34).

**Acceptance Criteria:**

**Given** the whatsapp-handoff rail produces a HandoffPlan: copy text + numbered recipient batches (~200, ≤256 app cap) with progress tracking
**When** staff work a batch in the WhatsApp Business app and mark sent (per batch / per recipient exceptions)
**Then** marked-sent transitions update the Message Log with staff-marked status and who marked it (rail-honest, FR-35)
**And** the composer and plan state the real constraints in-product: delivered only to recipients who saved the church's number; ~256/list cap; ≈2 staff-hours per full-church send (FR-34)
**And** the number's named custodian is recorded in the CG-6 runbook (not the UI)

### Story 7.6: SMS rail (handoff default; pay-as-you-go behind config)

As the church,
I want SMS available without a paid contract on day one,
So that the announcement carrier works while OQ-2 stays open (FR-34).

**Acceptance Criteria:**

**Given** `sms-handoff` rail ships as default: the app emits share-to-SMS batches (per-recipient composed text, ≤ batch size per NFR-M1) and staff mark sent
**When** OQ-2 later picks a pay-as-you-go aggregator
**Then** adding `sms-payg` is config + one rail implementation with zero changes to composer/targeting/log/consent (seam test; the ≥3-week sender-ID lead time is a CG-7 note in the runbook)
**And** the rail choice reads from env config parsed at boot (conventions)

### Story 7.7: queueReminder and logCall ports

As the Ledger,
I want to queue reminders and log calls through registered ports,
So that money screens never touch messaging internals or skip consent (AD-16).

**Acceptance Criteria:**

**Given** `queueReminder({ memberId, origin, channelPref })` implemented+registered by `features/messaging` and `logCall({ memberId, note })` by `features/people` (AD-16)
**When** contributions/followups code calls them
**Then** queueReminder runs FR-36 suppression INSIDE the port (a suppressed reminder logs with reason, never dispatches), respects `mutate()` transaction boundaries, and returns the Message Log reference
**And** logCall writes an attributed system-styled Note (FR-31)
**And** lint proves no feature writes `messages` or `notes` collections directly (repository ownership lint)

### Story 7.8: Remind & Call on Ledger and Follow-Up cards

As Brother Kwame,
I want Monday's reminders to come from the Ledger with courteous pre-filled copy,
So that reminders stop being awkward and start being accurate (UJ-4).

**Acceptance Criteria:**

**Given** Remind/Call controls on ledger rows in light `/contributions` (new CG-5 variant per UX-DR11), on the dark `/ops` overlays (built against here, surfaced in 8.5), and on open Follow-Up cards (FR-31)
**When** staff hit Remind
**Then** an editable template pre-fills: specific amount, date, how to pay, courteous tone, one default per channel; it queues via `queueReminder` and appears in the Message Log linked to the Member and ledger context (FR-35)
**When** staff hit Call
**Then** a dated, attributed call-attempt Note appears on the Member profile
**And** the handoff's cancel/send and cancel/called controls close both, in both themes
**And** copy review: reminder text passes a courtesy check in code review (a requirement, not a hope — FR-31)

**Epic 7 complete:** 8 stories · FR-31, FR-33…FR-36 covered · free-first rails with config-swap seam proven by tests.

## Epic 8: Dashboard & Ops Center — see the church today

Landing figures are real queries; the dark wall shows the service as it happens.
**FRs covered:** FR-37…FR-41 · **ADs:** AD-12, polling conventions · **NFRs:** NFR-A1 (3m legibility), freshness budgets · **UX-DRs:** 4, 10

### Story 8.1: Dashboard day-at-a-glance

As any Staff User,
I want the landing page to be the church's real numbers right now,
So that the day is planned from truth, not vibes (FR-37).

**Acceptance Criteria:**

**Given** `/dashboard` per handoff: greeting + date line, KPI cards (UX-DR4), giving trend chart, attendance bars, open follow-ups list, upcoming services (Recharts, UX-DR10)
**Then** every KPI equals the same query run against its source list/ledger — an e2e asserts dashboard figures against direct queries (staleness ≤5min via `<Poll refreshMs>` at 240s + `updateTag`) (FR-37)
**And** giving trend uses CONFIRMED money with unconfirmed shown separately (FR-30 tie); attendance bars read the 5.5 feed interface
**And** "View all 7 ›"-style links navigate to the matching route with the filter applied (e.g. `/people?q=`, open follow-ups → board) — every link lands somewhere that exists
**And** open-follow-ups list equals the board's non-Done count (FR-24 tie)

### Story 8.2: Serving needs and invites from the dashboard

As the service coordinator,
I want upcoming services showing open Serve needs with Invite › links,
So that gaps get filled from the dashboard, not group chat (FR-38).

**Acceptance Criteria:**

**Given** serving-need slots ×4 for upcoming Events derived from teams-needed vs rota (FR-16/FR-18 feeds)
**When** staff click "Invite ›"
**Then** Invite to Serve opens for that slot and filling it updates the slot AND Coverage bar without manual refresh longer than the poll interval (FR-38)

### Story 8.3: Ops shell and service timeline

As the service team,
I want the dark wall running the service order,
So that the room sees where we are (UJ-6).

**Acceptance Criteria:**

**Given** `/ops` renders inside the (ops) dark layout at wall-display density (UX-DR7; legible at 3m — NFR-A1) (FR-39)
**When** the controller advances the ordered timeline nodes
**Then** the live node changes instantly on the wall and persists across reload; single controller device is the v1 assumption (multi-display sync out of scope)
**And** the Ops surface keys off the live Event (3.5) with explicit pick when none is live

### Story 8.4: Ops live attendance, fund card and KPI strip

As the worship leader,
I want to announce "we're at 640" without asking anyone to count,
So that the service breathes with the room (UJ-6 climax).

**Acceptance Criteria:**

**Given** Ops attendance heatmap (by household groups per roll design), welfare fund card, 5-KPI strip, all reading the 5.5 feed and 6.2 derive module on `<Poll>` at 30s (FR-40, FR-41)
**When** a roll tick or recorded gift lands anywhere
**Then** heatmap/fund card reflect it ≤60s on the wall
**And** all five KPIs are real derived figures (unit + e2e against source queries)

### Story 8.5: Ops welfare ledger with dark Remind/Call overlays

As the treasurer on the Ops laptop,
I want the shortfall rows and Remind/Call right on the wall,
So that follow-up happens between items, not after (FR-40/FR-31).

**Acceptance Criteria:**

**Given** the per-member welfare Ledger rendered dark on `/ops` (designed overlay pair from 7.8 now surfaced) with shortfall rows highlighted (collect rows per handoff)
**When** staff use Remind or Call from the overlays
**Then** behavior is EXACTLY the light-theme port path (7.7/7.8) — same suppression, same log, same copy rules
**And** the ledger data equals `/contributions` ledger exactly (same derive module)

### Story 8.6: Prayer wall

As the intercessor,
I want the prayed-for list on the wall, entered by staff,
So that the congregation sees what the church is carrying (FR-41).

**Acceptance Criteria:**

**Given** staff-entered prayer requests (from /ops or profile context — no public submission surface, §5 non-goal)
**When** a request is added
**Then** it appears newest-first on the wall, attributed internally, through `mutate()`
**And** past-service requests archive cleanly (no accumulation on the wall for next week)

**Epic 8 complete:** 6 stories · FR-37…FR-41 covered · all freshness numbers (≤5min dashboard, ≤60s ops) owned by the named polling conventions.

## Epic 9: Launch Readiness — migrate, export, drill

The paper register migrates with treasurer-attested balances; the church can export everything and has rehearsed restore; runbook and drills complete.
**FRs covered:** — (carries CAP-24/25, NFR-R2, NFR-X1/P1 verification, CG-1/4/6/7) · **ADs:** AD-15, AD-18

### Story 9.1: Register migration importer (CLI, dry-run, attested balances)

As the migration crew,
I want a first-class importer that rehearses against a staging database,
So that go-live day is a rerun of the dry run, not a premiere (PRD §6.1).

**Acceptance Criteria:**

**Given** `src/migration/` CLI sharing the app's repositories + `mutate()` (never a lint-exempt script, never a route), actor `system:migration:{runId}` (AD-18)
**When** CSVs (register, households, tags, groups, welfare opening balances) are imported
**Then** input is schema-validated; welfare opening balances enter as attested origin facts — labeled migration-origin, dated, tied to the treasurer's sign-off sheet (FR-29)
**And** the Receipt counter seeds ONCE from the paper register's last number (AD-8)
**And** `--dry-run` targets the disposable staging Atlas DB; the crew runs one full rehearsal import + dedupe pass against FR-4 exact-match rules before go-live
**And** every imported write carries the migration audit actor — the register itself is auditable

### Story 9.2: CSV export of every entity (CG-4)

As the church,
I want to export everything I own, in documented columns, without asking anyone,
So that no vendor or developer ever holds the data hostage (CG-4).

**Acceptance Criteria:**

**Given** `core/export/` with a documented column set per entity, called by staff-auth Server Actions inside owning features (AD-18 — NO public export route)
**When** staff export from each module
**Then** CSVs cover Members, Households, Tags/Folders, Groups, Events, Attendance Records, Contributions + Welfare Ledger, **Support Records**, Follow-Ups, Notes, Forms + responses, Messages, consent history, and the audit trail
**And** exports read through the same derive module (ledger CSVs sum exactly) and are Assembly-scoped
**And** the export drill is rehearsed once as part of 9.3's drill

### Story 9.3: Nightly backup route, cron and restore drill

As the church,
I want a nightly export to church-owned storage and a restore we have actually run,
So that "backed up" is a fact with a timestamp, not a hope (NFR-R2).

**Acceptance Criteria:**

**Given** `api/backup` — the ONLY API route — secret-header gated (added to the 1.3 allowlist with the secret exception), streaming per-collection JSON (mongodump binary cannot run on Vercel; raw mongodump/restore documented as operator-run from the Atlas UI in the runbook) (AD-15, AD-18)
**When** the nightly Vercel cron (Hobby 1/day) fires
**Then** a dated export lands in church-owned storage (Google Drive/B2) with 30-day retention, and a failure alerts the named operator
**And** a full restore into a fresh M0 is rehearsed once pre-launch, timed against RTO 4h / RPO 24h, and the drill is written into the CG-7 gate record
**And** Atlas's opt-in preview backups (if region-available) are noted as bonus, never the promise

### Story 9.4: Performance hardening at real scale

As the operator,
I want the NFR-P1 floors proven against a realistic dataset,
So that Sunday never waits on a spinner (NFR-P1).

**Acceptance Criteria:**

**Given** a seeded dataset of 5,000 Members, 2,400-row roll, a year of contributions/attendance (9.1 importer reused)
**When** the perf suite runs
**Then** member search/filter/page ≤500ms; roll tick persisted ≤2s; directory cold page ≤2s; ledger and dashboard within their freshness budgets
**And** M0 budget check: storage headroom (>60% triggers paid-tier note) and an ops/s sanity pass on the polling intervals
**And** results are recorded in the launch record (numbers, not vibes)

### Story 9.5: NFR-X1 acceptance suite completion

As the release gate,
I want the full handoff acceptance test green — every designed interaction on built surfaces,
So that the frozen design is provably the shipped app (NFR-X1).

**Acceptance Criteria:**

**Given** the Playwright suite started in 1.3 (auth crawl) and grown per epic
**When** the suite runs against production
**Then** every `prototype_graph.json` `interactions[]` entry for v1-built routes passes (kiosk/give entries excluded per logged deviations — the exclusion list is explicit in the test config)
**And** side-by-side PNG comparison covers each built route (token-exact check: computed styles vs tokens; layout delta against `screens/` PNGs within tolerance)
**And** the logged-deviations list in the test matches PRD NFR-X1's list exactly (no silent extras)

### Story 9.6: Runbook, credentials custody and the down-card (CG-6)

As the church,
I want a named non-developer to be able to keep this running,
So that the solo-developer risk is insured, not prayed away (CG-6).

**Acceptance Criteria:**

**Given** a written runbook in-repo (`docs/runbook.md`) covering deploy, restart, restore, add user, backup check, rail swap, and the SMS sender-ID lead-time note
**When** the named church officer (not the developer) executes a restore and an add-user from the runbook alone
**Then** both succeed unassisted
**And** custody of every credential (Atlas, Vercel, domain, email/DNS, WhatsApp number, DPC account) is recorded with the named officer holding it — in the runbook's custody table (secrets themselves stay in the password manager, referenced not embedded)
**And** the one-page "Sunday is down" card (paper protocol + who to call) exists physically at the treasurer's table and digitally in the runbook
**And** CG-7 gate order + owners (OQ-9 names) are recorded in the launch record; CG-1 (DPC registration, policy, supervisor, foreign-processing declaration with Atlas London + Vercel US) is evidenced BEFORE any real member data lands (production import in 9.1 is gated on it)

**Epic 9 complete:** 6 stories · launch NFRs and constraints discharged with drills, not promises.

---

**Full breakdown: 9 epics · 59 stories · all 45 FR inventory items covered (43 PRD FRs + 2 spec adds) · all 14 UX-DRs land in at least one story · all 9 NFRs verified by named stories (X1→9.5, P1→9.4, R1→5.2/9.3/9.6, R2→9.3, S1→1.2/1.3, A1→1.5/5.2/8.3, M1→7.2/7.3, C1→7.2/7.6, D1→9.6).**
