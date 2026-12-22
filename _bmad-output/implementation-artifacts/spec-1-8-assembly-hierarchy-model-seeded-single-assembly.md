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

- [ ] `src/core/assembly.ts` + `assembly.test.ts` -- document schema/types (level enum, nullable parentId, unique code), pure chain builder, collection accessor, index definition, lazy cached resolver producing `AssemblyContext` (stringified ids); DB-free tests covering the matrix rows with injectable client/id.
- [ ] `src/migration/seed-assembly.ts` + `seed-assembly.test.ts` -- CLI mirroring seed-staff (`--name --code [--parent-code]`), E11000 idempotency, origin note; parse/builder tests DB-free.
- [ ] `package.json` -- `seed:assembly` script with the seed:staff runner flags.
- [ ] `src/core/README.md` + `.env.example` -- assembly row; env comment to present tense.
- [ ] Implementation Notes -- verification notes before review handoff.

**Acceptance Criteria:**

- Given a seeded Assembly and its configured `ASSEMBLY_ID`, when the resolver runs, then it returns the stringified-id `AssemblyContext` (lazy + cached — a dead-URI import still never connects), and an unknown id fails loudly with a named error.
- Given the same schema/builder, when a second Assembly with a full national→region→district→zone→assembly chain is built, then it validates with zero schema change (DB-free model-level pin; the live insert runs as the documented manual check).
- Given a re-run of the seed with the same code, then the unique index prevents a duplicate and the CLI reports the existing Assembly, exit 0.
- Given the repo tree, when app/** is scanned, then no Assembly import, picker, or settings surface exists (lint + typecheck clean).

## Implementation Notes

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
