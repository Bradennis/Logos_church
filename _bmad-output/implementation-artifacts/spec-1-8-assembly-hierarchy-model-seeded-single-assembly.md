---
title: '1.8 Assembly hierarchy model, seeded single assembly'
type: 'feature'
created: '2026-12-22'
status: 'in-progress'
route: 'dispatch'
review_loop_iteration: 0
baseline_commit: 'd323a4b48e65d13b01dea2fedee3d2a71b1c258f'
context: ['_bmad-output/implementation-artifacts/epic-1-context.md', 'design-handoff/AGENTS.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The spine (AD-4, FR-42/43) requires every domain record to carry its owning Assembly and the org model to support a national→region→district→zone→assembly chain with zero schema change for a second Assembly — but no Assembly model, collection, seed, or resolver exists: `ASSEMBLY_ID` is parsed at boot yet resolves to nothing, and Story 1.6's `mutate()`/repositories consume the Assembly data this story must supply.

**Approach:** Add `src/core/assembly.ts` — the `assemblies` document model (five-level parent chain: `level` enum + nullable `parentId`; unique `code` index as the AD-7 idempotency anchor), a pure chain builder, and a lazy cached resolver turning env `ASSEMBLY_ID` into an `AssemblyContext` with stringified ids (AD-13's first boundary) — plus `src/migration/seed-assembly.ts`, a CLI mirroring the `seed-staff` pattern that seeds the one real Assembly, audit stamping deferred to 1.6 exactly as seed-staff defers it. Zero UI surface: FR-42/43 are headless and the frozen handoff names no Assembly.

## Boundaries & Constraints

**Always:**

- `assemblies` model: `level` ∈ `national|region|district|zone|assembly` (canonical PRD/epics terminology), nullable `parentId`, unique `code` (`^[A-Z0-9-]{3,20}$`); a second Assembly with a full parent chain validates with zero schema change (pinned at model level).
- `core/assembly` resolves `ASSEMBLY_ID` — which carries the Assembly's unique `code` slug, not its ObjectId (owner decision 2026-12-22) — into `AssemblyContext { assemblyId: string, code, name, level }`: ids stringified at the boundary (AD-13); resolution lazy and cached (db.ts doctrine: importing never connects; the dead-URI build posture holds), failing loudly with a named error on first use for an unknown id.
- Seed CLI follows the AD-18/seed-staff pattern: Zod arg gate before env/DB, env gate with guidance, DB-ping guard before creating, import-safe module, injectable `CliIo`, `--experimental-strip-types` script; re-runs report "already seeded" via the unique index (E11000), never duplicate; the origin line notes audit stamping lands with 1.6.
- Design Notes record that Receipt-number uniqueness (Story 6.1) is per-Assembly: `counters` keyed by (`assemblyId`, series), series `R-{assemblyCode}-{000000}` (AD-8 as revised 2026-12-01, FR-42).
- The second-Assembly AC is satisfied DB-free: model-level chain/schema tests plus a documented manual live-check (owner decision 2026-12-22) — the 1.2/1.3 DB-free/anonymous doctrine and the no-new-dependencies posture hold.
- Kernel conventions: explicit `.ts` import specifiers; core never imports features; no new dependencies.

**Never:**

- No repositories, `mutate()`, audit rows, or AssemblyContext-consuming queries — that is 1.6; the seed writes only through the `core/assembly` collection accessor.
- No UI surface: no Assembly picker, settings screen, roll-up, or hierarchy navigation (FR-42/43 headless; PRD non-goals).
- No boot-time DB resolution — 1.1's dead-URI build posture is a frozen gate; resolution is lazy.
- No ObjectId leaking outside `core/assembly` except through the stringified `AssemblyContext` boundary.
- No multi-Assembly live operation or roll-up reporting in v1.
- No `mongodb-memory-server` or any new devDependency for the second-Assembly test — the owner's test-infra decision would have to revisit that first.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Seed a root Assembly | `--name <n> --code <C>`, no parent | one document: level `assembly`, parentId null, code C | bad args/env/DB fail before creating, seed-staff-style guidance |
| Re-run the seed | same `--code` again | E11000 caught → "already seeded", exit 0, no duplicate | N/A |
| Link a parent | `--parent-code <P>` where P exists | document parentId → P's `_id`; chain traversable | missing parent → loud named error, nothing created |
| Resolve context | `ASSEMBLY_ID=<code>` + seeded DB | `AssemblyContext` (stringified id + code/name/level), cached after first resolve | unknown id → loud named error on first use; dead URI → never connects |
| Second Assembly | full five-level chain built through the same schema/builder | validates with zero schema change — pinned DB-free at model level; the live insert is a documented manual check | N/A |
| Code format | lowercase or >20-char `--code` | rejected at the arg gate | named-flag error |

</frozen-after-approval>

## Code Map

- `src/core/env.ts` L7 -- `ASSEMBLY_ID` already parsed (1.1); the resolver consumes it. `src/core/db.ts` -- lazy `getMongoClient`, importing never connects; the resolver inherits that posture.
- `src/migration/seed-staff.ts` -- the CLI pattern to mirror (Zod arg gate → env gate → ping guard → import-safe → `CliIo` → main guard); its origin note deferring audit to 1.6 (L12-13, L188) is the precedent for seed-assembly.
- `package.json` L18 -- `seed:staff` runner flags to copy for `seed:assembly`.
- `src/core/domain.ts` L76 -- `ERROR_CODES` (`CONFLICT_DUPLICATE`): the unique index here is its structural prerequisite. `src/core/README.md` L14 -- table gains an `assembly.ts` row.
- `_bmad-output/planning-artifacts/ARCHITECTURE-SPINE.md` L61-65 (AD-4), L85-89 (AD-8), L119+L157 (AD-13); `.env.example` L4-5 -- "resolves via core/assembly once Story 1.8 lands" → present tense after this story.

## Tasks & Acceptance

**Execution:**

- [x] `src/core/assembly.ts` + `assembly.test.ts` -- document schema/types (level enum, nullable parentId, unique code), pure chain builder, collection accessor, index definition, lazy cached resolver producing `AssemblyContext` (stringified ids); DB-free tests covering the matrix rows with injectable client/id.
- [x] `src/migration/seed-assembly.ts` + `seed-assembly.test.ts` -- CLI mirroring seed-staff (`--name --code [--parent-code]`), E11000 idempotency, origin note; parse/builder tests DB-free.
- [x] `package.json` -- `seed:assembly` script with the seed:staff runner flags.
- [x] `src/core/README.md` + `.env.example` -- assembly row; env comment to present tense.
- [x] Implementation Notes -- verification notes before review handoff.

**Acceptance Criteria:**

- Given a seeded Assembly and its configured `ASSEMBLY_ID`, when the resolver runs, then it returns the stringified-id `AssemblyContext` (lazy + cached — a dead-URI import still never connects), and an unknown id fails loudly with a named error.
- Given the same schema/builder, when a second Assembly with a full national→region→district→zone→assembly chain is built, then it validates with zero schema change (DB-free model-level pin; the live insert runs as the documented manual check).
- Given a re-run of the seed with the same code, then the unique index prevents a duplicate and the CLI reports the existing Assembly, exit 0.
- Given the repo tree, when app/** is scanned, then no Assembly import, picker, or settings surface exists (lint + typecheck clean).

## Implementation Notes

- 2026-12-22 — implementation pass (spec is sole source of truth; tree left uncommitted for the review round):
  - **`src/core/assembly.ts`** (new): `ASSEMBLY_LEVELS` enum (canonical `national→region→district→zone→assembly`; array order IS chain order); `ASSEMBLY_CODE_PATTERN` `^[A-Z0-9-]{3,20}$`; `AssemblyDocument` + `assemblyDocumentSchema` (Zod; `level` enum, nullable `parentId`, code regex — the model-level pin); `AssemblyContext` + `toAssemblyContext` (AD-13 stringification boundary — the `_id` ObjectId never leaves the module); pure `buildAssemblyChain(entries, newId?)` (contiguous canonical ascent, unique valid codes, non-empty names, injectable id factory, every built document schema-validated); collection accessor `assemblyCollection(client?)` + `ASSEMBLY_INDEXES` (one unique index on `code`, `code_unique` — the AD-7 anchor and `CONFLICT_DUPLICATE` prerequisite) + idempotent `ensureAssemblyIndexes`; `insertAssembly` (parent resolved by code inside the module — missing parent → named `AssemblyError`, nothing created; E11000 → `already-seeded` reporting the existing document, never duplicated); lazy cached `resolveAssemblyContext({ assemblyId?, client? })` consuming `env.ASSEMBLY_ID` (owner decision: the code slug), successes cached per code, failures never cached, unknown id → named `AssemblyError` on first use. Import never connects — every DB touch lives in a function (1.1 dead-URI posture); explicit `.ts` specifiers for the seed CLI's type-stripping. Driver note: mongodb 7.9.1 exposes `IndexDescription`/`createIndexes` (no `CreateIndexModel`/`createMany`).
  - **`src/core/assembly.test.ts`** (new, 35 tests, DB-free): model/schema pins; builder happy path + named-error rows; second-Assembly AC (two independent full chains validate through the same schema; parentId walk from the assembly reaches national); resolver via fake client (stringified context with exactly the four boundary keys, unknown-id named error + no negative caching, cache-after-first-resolve, distinct codes isolated, env default); insert via fake collection (root seed, parent link, missing parent, E11000 already-seeded, non-duplicate errors propagate, malformed code refused before any collection touch); child-process probe: importing `core/assembly` under a dead `MONGODB_URI` through plain Node type-stripping exits 0 with db.ts's client slot unset.
  - **`src/migration/seed-assembly.ts`** (new): mirrors seed-staff exactly — Zod arg gate (`--name --code [--parent-code]`; code format checked at the gate) → env gate with per-key guidance → DB-ping guard (8s server selection) → import-safe module (dynamic core imports only after the gates, so env is never parsed before args are validated) → injectable `CliIo` → `isMainModule()` main guard. Writes only through the core accessor (`assemblyCollection` → `ensureAssemblyIndexes` → `insertAssembly`); the success path prints the `ASSEMBLY_ID=<code>` line to paste (owner decision: env carries the code slug) plus the origin line deferring audit stamping to 1.6; re-run → "already seeded", exit 0. The code pattern is duplicated at the gate (required for the gate-before-imports ordering) and pinned behaviorally by both suites; `insertAssembly` re-validates through the core schema before any write.
  - **`src/migration/seed-assembly.test.ts`** (new, 16 tests): child-process CLI runs as the operator sees them — bad args name the offending flag (lowercase/oversized `--code`, malformed `--parent-code`, missing flags, valueless flag, unknown flag, duplicated flag), env guidance is key-specific (bad `AUTH_URL` prints no Mongo advice), unreachable DB fails before creating with nothing claimed — plus DB-free unit rows (package.json wiring; `parseSeedAssemblyArgs` incl. `--parent-code` camel-casing and `=`-pair parsing).
  - **`package.json`**: `seed:assembly` script with the seed:staff runner flags. **`src/core/README.md`**: `assembly.ts` table row. **`.env.example`**: `ASSEMBLY_ID` comment to present tense (code slug; resolves lazily via `src/core/assembly.ts`).
  - Boundaries held: no repositories/`mutate()`/audit rows (that is 1.6 — the seed writes only through the accessor), no UI surface anywhere (`app/**` scan: zero Assembly references; lint + typecheck clean), no boot-time DB resolution, no new dependencies, no `mongodb-memory-server`. The Receipt-uniqueness Design Note (Story 6.1, AD-8 as revised) was already recorded in this spec's Design Notes — untouched.
- Verification (this tree, uncommitted; Windows, Node 22.22.2):
  - `corepack pnpm lint` → exit 0, 0 errors.
  - `corepack pnpm typecheck` → exit 0.
  - `corepack pnpm test` → 19 files / 213 tests green (pre-story baseline: 17 files / 162; +51 = 35 `assembly.test.ts` + 16 `seed-assembly.test.ts`).
  - `corepack pnpm build` with a dead `MONGODB_URI` exported over `.env.local` (`mongodb://127.0.0.1:1/…`) → exit 0; importing `core/assembly` never connects (pinned by the child-process probe test).
  - `corepack pnpm test:e2e` → 10 passed (fresh `next build && next start` crawl; no e2e surface changes).
- Manual checks (operator — not run in this pass; they write to the live Atlas DB): seed against Atlas (`corepack pnpm seed:assembly --name <n> --code <C>`), set `ASSEMBLY_ID` to the seeded code in `.env.local`, boot dev, and resolve the context; then the manual second-chain live-check: seed a throwaway chain (a second run with `--parent-code`, or direct documents), verify traversal, and clean it up.

## Spec Change Log

## Review Triage Log

## Design Notes

- Owner decisions 2026-12-22: env `ASSEMBLY_ID` carries the unique `code` slug (readable, stable across re-seeds and fresh databases; the seed CLI prints what to paste), and the second-Assembly AC is satisfied DB-free — model-level chain/schema tests plus a documented manual live-check — preserving the 1.2/1.3 doctrine; `mongodb-memory-server` stays off the table unless the owner's test-infra decision revisits it.
- Canonical terminology national→region→district→zone→assembly (PRD/epics; the brief's "regional/zonal" and the addendum's "HQ" are superseded).
- `parentId` only, no materialized ancestor path: depth is bounded (≤4 hops) and roll-ups are a v1 non-goal — the chain alone satisfies "never forces a rebuild"; a path field would add a denormalization invariant with no consumer.
- `code` shape `^[A-Z0-9-]{3,20}$` is the spec writer's decision (the artifacts pin only AD-8's use); uppercase-only keeps codes disjoint from 24-char ObjectId hex, so a dual-mode resolver stays unambiguous if ever needed.
- Lazy + cached resolution honors "when the app boots ... builds AssemblyContext for all requests" as "available to every request that needs it": boot-time DB resolution would violate 1.1's frozen dead-URI build posture, and the single Assembly is immutable in v1, so caching is safe.
- AD-13's stringification boundary first appears here: `AssemblyContext.assemblyId` is a string; the `_id` ObjectId never leaves `core/assembly`. 1.6's repositories consume the context as their mandatory first arg. Receipt uniqueness (Story 6.1): `counters` per (`assemblyId`, series), `$inc` inside the insert transaction — per-Assembly, never a global sequence.

## Verification

**Commands:**

- `corepack pnpm lint` -- expected: 0 errors
- `corepack pnpm typecheck` -- expected: 0
- `corepack pnpm test` -- expected: all green including the two new spec files
- `corepack pnpm build` (dead-URI env) -- expected: 0; importing `core/assembly` never connects
- `corepack pnpm test:e2e` -- expected: existing 10 green (no e2e surface changes)

**Manual checks:**

- Seed against Atlas (`corepack pnpm seed:assembly --name <n> --code <C>`), set `ASSEMBLY_ID` to the seeded code in `.env.local`, boot dev, and resolve the context; then the manual second-chain live-check: seed a throwaway chain (a second run with `--parent-code`, or direct documents), verify traversal, and clean it up.
