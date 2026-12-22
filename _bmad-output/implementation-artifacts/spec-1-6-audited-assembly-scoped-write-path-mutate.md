---
title: 'Audited, Assembly-scoped write path (mutate())'
type: 'feature'
created: '2026-12-22'
status: 'in-progress'
route: 'dispatch'
review_loop_iteration: 0
baseline_commit: 'dd5a5bc9ce933b0ccc5741f1769ba0a675f3ad0c'
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** No write path exists yet. When Epic 2's first record lands it must be stamped with who did it, when, and to which Assembly — atomically with its audit row — and bypass must be structurally impossible, not a discipline (AD-4/AD-7; "unskippable from the very first record").

**Approach:** Land `core/audit.mutate()` — every repository write runs as a callback inside one MongoDB transaction together with its audit row `{actor, action, entity, before, after, at, meta}`; any failure aborts both. Add the Assembly-scoped repository factory (mandatory `AssemblyContext` first arg, force-injected `assemblyId`, no destructive surface on append/correct-only collections), complete AD-14's `ActionResult<T>`/`FieldErrors` in `core/domain` (1.7 shipped the ErrorCode enum but explicitly left the shape to 1.6/1.8 — `domain.ts` L70-71), lint-ban runtime driver imports outside sanctioned core files, and retrofit both seed CLIs with the `system:bootstrap` stamping promised since spec 1.2. All unit-tested DB-free via an injected client seam (owner's standing 2026-12-22 decision); the live transaction path is a documented operator check.

## Boundaries & Constraints

**Always:**

- Audit row shape exactly `{actor, action, entity, before, after, at, meta}` (conventions table); `at` is UTC ISO; `entity` carries `{collection, assemblyId, docId?}` with `assemblyId: string | null` — null only for app-level infra rows (bootstrap users), pinned by test.
- Domain change + audit row commit in one transaction; any failure aborts both (AD-7). Retry idempotency comes from unique indexes only — never client-supplied keys (the C-5 IdempotencyKey rejection stands).
- Repository write methods require actor + action at the type level and execute inside `mutate()` — an un-audited repository write is inexpressible. Reads take `AssemblyContext` as mandatory first arg; the factory force-injects `assemblyId` last so no caller-supplied parameter can override or bypass it (AD-4).
- Append/correct-only collections `contributions`, `welfareEntries`, `consentChanges`, `attendanceRecords`, `messages` — plus `notes` (AD-7's own Binds line cites FR-9 append-only Notes; C-10 flagged the enumeration gap) — expose no `updateOne`/`deleteOne`/`findOneAndUpdate`-style destructive surface.
- Runtime `mongodb`/`mongoose` imports only in `src/core/db.ts`, `src/core/assembly.ts` (its runtime `ObjectId` import is the AD-13 stringification boundary, shipped and reviewed in 1.8), and test files. Type-only imports are erased — allowed anywhere.
- AD-13: ObjectIds stringify at every boundary; all timestamps UTC. AD-8 headroom: `mutate()` must allow multi-op transactions (counter `$inc` + insert committing together — Story 6.1).
- Unit tests are DB-free: an injected fake client/session (owner's standing decision — mongodb-memory-server off the table); live behavior is an operator manual check.

**Never:**

- No concrete feature repositories (each Epic 2+ story builds its collection's repository against this factory); no counters/receipt numbers (6.1); no migration importer (Epic 9); no audit-view UI (undesigned surface, UX-DR12).
- No IdempotencyKey collection or client-supplied idempotency keys. No live-DB or in-memory-server unit tests. No new API routes. No change to better-auth's signUp internals.
- No touching shipped contracts: `SignInResult` (1.2), `ERROR_CODES` members (1.7), `AssemblyContext`/`resolveAssemblyContext` (1.8, frozen).
- No audit-retention policy invented (the PRD sets none; 30 days is backup retention, NFR-R2).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Happy write | `mutate(payload, run)`, run performs a write | Domain + audit row commit in one session; run's result returned | N/A |
| Run fails after writing | Callback throws after a write | Transaction aborted; neither domain write nor audit row persists; the original error re-throws | Abort verified on the fake session |
| Audit insert fails | Fake audit collection rejects | Domain write rolls back with it; nothing half-committed | Loud failure |
| Repository read | `findById(ctx, id)` | Filter is structurally `{_id: id, assemblyId: ctx.id}` | Wrong-Assembly id → not found (no cross-scope leak) |
| Hostile parameter | Caller params carry a differing assemblyId | Force-injected `assemblyId` wins — pinned by test | No runtime bypass path exists |
| Protected surface | Append-only repository for `contributions` | No destructive method keys exist (Object.keys pin) | Compile + runtime pin |
| Driver import | `import { MongoClient } from 'mongodb'` in a feature file | Lint error | Sanctioned files + type-only imports pass |
| Actor shape | Staff id / `system:bootstrap` / `system:migration:{runId}` | Validated; malformed system actors refused | AuditError |
| Row exactness | Any committed row | Exactly the seven fields; `at` matches UTC ISO; entity assemblyId string-or-null | Shape pin test |

</frozen-after-approval>

## Code Map

- `src/core/audit.ts` (new) -- mutate()'s home (epics pins `core/audit.mutate`); AuditRow/actor types + guards; `auditLogs` collection + lazy index ensure (mirroring 1.8's ASSEMBLY_INDEXES pattern; ensure runs OUTSIDE the transaction — DDL is illegal inside one)
- `src/core/repositories.ts` (new) -- Assembly-scoped factory: force-injection, append-only variant, PROTECTED_COLLECTIONS list (the five + notes)
- `src/core/domain.ts` -- ADD `ActionResult<T>`, `FieldErrors`, `ok()`/`err()` constructors per AD-14 (spine L125); ERROR_CODES/ErrorCode stay put
- `src/core/db.ts` -- `getMongoClient`/`getDb`; the only sanctioned runtime driver home today
- `src/core/assembly.ts` -- consume `AssemblyContext`/`resolveAssemblyContext`; `insertAssembly` gains an additive optional session passthrough only (1.8's frozen intent and ACs unchanged)
- `src/migration/seed-staff.ts` -- L12-13 note promises 1.6 stamping; writes via `auth.api.signUpEmail` (L176-188) — better-auth owns the user write, so retrofit = post-creation audit stamp
- `src/migration/seed-assembly.ts` -- note L12/L203; retrofit the `insertAssembly` path into a fully transactional mutate()
- `eslint.config.mjs` -- zones already exist (core↛features, migration↛features, feature↛feature); the driver-import rule lands here
- `src/core/env.test.ts` L73-90 -- the `lintTextProbe` ESLint-JS-API pattern for lint proofs
- `src/features/auth/schemas.ts` -- `SignInResult` is ActionResult's precursor; do not change
- `vitest.setup.ts` -- `ASSEMBLY_ID='ASSEMBLY-TEST'` placeholder pattern, if tests need env

## Tasks & Acceptance

**Execution:**

- [ ] `src/core/audit.ts` -- create `mutate(payload, run, deps?)`, AuditRow/actor types + guards, `auditLogs` collection + lazy index ensure -- the write-path core (AD-7)
- [ ] `src/core/repositories.ts` -- factory: mandatory AssemblyContext first arg, force-injected assemblyId on writes and reads, append-only variant with no destructive surface, PROTECTED_COLLECTIONS -- AD-4/AD-7 structural enforcement
- [ ] `src/core/domain.ts` -- add `ActionResult<T>` + `FieldErrors` + `ok()`/`err()` per AD-14 -- completes the shape 1.7 deferred to 1.6/1.8
- [ ] `eslint.config.mjs` -- ban runtime `mongodb`/`mongoose` imports outside db.ts/assembly.ts/tests -- AC "raw model imports outside core/db fail lint"
- [ ] `src/core/audit.test.ts` -- row shape, commit, rollback on injected run failure, rollback on audit-insert failure, actor guards, index-ensure-before-session ordering -- epics L313 pins
- [ ] `src/core/repositories.test.ts` -- surface pins, force-injection vs hostile params, wrong-Assembly not-found -- "assembly scope cannot be bypassed"
- [ ] `src/core/boundary.test.ts` -- lintText proofs: driver import errors in feature/app/migration paths; sanctioned files and type-only imports pass -- the 1.5/1.7 lint-proof pattern
- [ ] `src/migration/seed-assembly.ts` + `seed-assembly.test.ts` -- wrap the insert in mutate() (actor `system:bootstrap`); update the origin line; keep arg/env/DB gate tests green
- [ ] `src/migration/seed-staff.ts` + `seed-staff.test.ts` -- post-creation audit stamp via mutate() with a sanitized user summary (never the hash); stamp failure exits 1 naming the created user id; keep existing tests green
- [ ] `src/core/README.md`, `src/migration/README.md` -- document the mutate()/repository contract; remove the "lands with Story 1.6" notes

**Acceptance Criteria:**

- Given the epics' Story 1.6 AC list, when implementation lands, then every clause is demonstrated by a ran-and-passed test or the documented manual check (step-03 builds the verification matrix)
- Given the finished tree, when the five gates run, then all green: lint 0, typecheck 0, unit suite all-pass, dead-URI build exit 0, e2e 10/10
- Given both seed CLIs, when run with bad args or an unreachable DB, then they still exit non-zero before any write (the existing gate tests stay green)

## Implementation Notes

## Spec Change Log

## Review Triage Log

## Design Notes

- mutate() sketch: `await mutate({ actor, action, entity: { collection: 'contributions', assemblyId: ctx.id }, before, after, meta }, (tx) => tx.insert(doc))` — run receives a session-bound handle; mutate inserts the audit row on the same session and commits; any throw aborts.
- `entity.assemblyId: string | null` — null only for app-level infra rows (the bootstrap user has no Assembly); domain repositories always supply the context string. Pinned by test.
- The seed-staff stamp is post-creation and non-transactional: better-auth's adapter owns the user+account write (its internal atomicity is untouched); the stamp is a separate mutate(). If the stamp fails the CLI exits 1 naming the created user id — "user exists, audit missing" is loud, never silent.
- Lint exemption scope: `assembly.ts`'s runtime `ObjectId` import IS the AD-13 boundary (shipped, reviewed 1.8) — the rule pins today's surface, not an ideal.
- `notes` joins the protected list: AD-7's Binds line cites FR-9 (append-only Notes) while its enumeration omitted the collection (C-10, unresolved in the adversarial review). Zero cost now — the collection doesn't exist yet. C-10's larger default-deny redesign is future spine-revision territory, not 1.6. Owner: veto here if you want the strict five.
- M0 ops budget: every mutate is 2+ writes plus transaction overhead; AD-15 sized M0 for v1 scale, and single-document preference stands (AD-7).

## Verification

**Commands:**

- `corepack pnpm lint` -- expected: 0 errors (the new rule fires only inside the proof tests)
- `corepack pnpm typecheck` -- expected: 0
- `corepack pnpm test` -- expected: all green (217 existing + the new audit/repositories/boundary tests)
- `corepack pnpm build` (dead URI) -- expected: exit 0 (no boot-time DB)
- `corepack pnpm test:e2e` -- expected: 10/10

**Manual checks:**

- Operator (live Atlas): run the retrofitted `seed:assembly` → inspect `auditLogs`: one row, actor `system:bootstrap`, `at` UTC ISO, entity assemblyId = the seeded Assembly id. Run the retrofitted `seed:staff` → its stamp row with the sanitized summary. Re-run `seed:assembly` → still reports already-seeded, exit 0.
