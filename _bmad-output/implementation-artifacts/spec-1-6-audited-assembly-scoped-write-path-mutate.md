---
title: 'Audited, Assembly-scoped write path (mutate())'
type: 'feature'
created: '2026-12-22'
status: 'in-review'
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

- [x] `src/core/audit.ts` -- create `mutate(payload, run, deps?)`, AuditRow/actor types + guards, `auditLogs` collection + lazy index ensure -- the write-path core (AD-7)
- [x] `src/core/repositories.ts` -- factory: mandatory AssemblyContext first arg, force-injected assemblyId on writes and reads, append-only variant with no destructive surface, PROTECTED_COLLECTIONS -- AD-4/AD-7 structural enforcement
- [x] `src/core/domain.ts` -- add `ActionResult<T>` + `FieldErrors` + `ok()`/`err()` per AD-14 -- completes the shape 1.7 deferred to 1.6/1.8
- [x] `eslint.config.mjs` -- ban runtime `mongodb`/`mongoose` imports outside db.ts/assembly.ts/tests -- AC "raw model imports outside core/db fail lint"
- [x] `src/core/audit.test.ts` -- row shape, commit, rollback on injected run failure, rollback on audit-insert failure, actor guards, index-ensure-before-session ordering -- epics L313 pins
- [x] `src/core/repositories.test.ts` -- surface pins, force-injection vs hostile params, wrong-Assembly not-found -- "assembly scope cannot be bypassed"
- [x] `src/core/boundary.test.ts` -- lintText proofs: driver import errors in feature/app/migration paths; sanctioned files and type-only imports pass -- the 1.5/1.7 lint-proof pattern
- [x] `src/migration/seed-assembly.ts` + `seed-assembly.test.ts` -- wrap the insert in mutate() (actor `system:bootstrap`); update the origin line; keep arg/env/DB gate tests green
- [x] `src/migration/seed-staff.ts` + `seed-staff.test.ts` -- post-creation audit stamp via mutate() with a sanitized user summary (never the hash); stamp failure exits 1 naming the created user id; keep existing tests green
- [x] `src/core/README.md`, `src/migration/README.md` -- document the mutate()/repository contract; remove the "lands with Story 1.6" notes

**Acceptance Criteria:**

- Given the epics' Story 1.6 AC list, when implementation lands, then every clause is demonstrated by a ran-and-passed test or the documented manual check (step-03 builds the verification matrix)
- Given the finished tree, when the five gates run, then all green: lint 0, typecheck 0, unit suite all-pass, dead-URI build exit 0, e2e 10/10
- Given both seed CLIs, when run with bad args or an unreachable DB, then they still exit non-zero before any write (the existing gate tests stay green)

## Implementation Notes

- Implemented 2026-12-22 on top of `f622933` (baseline `dd5a5bc`). All ten execution tasks landed; five gates green: lint 0, typecheck 0, unit suite 278/278 (217 existing + 61 new: audit 23, repositories 16, boundary 11, domain 3, seed-retrofit 8), dead-URI build exit 0, e2e 10/10. Seed gate tests (bad args / unreachable DB → non-zero before any write) stayed green untouched.
- **Deviation (defensible, flagged):** the task list has no `src/core/db.ts` line, but the lint rule confines RUNTIME driver imports to db.ts/assembly.ts/tests — so `repositories.ts` cannot import `ObjectId` at runtime. Additive exports `newObjectId()` / `objectIdFromHexString()` (null on malformed, never throws) were added to `db.ts` instead; the driver import stays confined. The code map describes db.ts as "the only sanctioned runtime driver home" without forbidding additive exports, and the Never list does not cover it.
- **Deviation (additive, per the code map's own wording):** `insertAssembly` gained the optional `{ session }` third arg exactly as the code map prescribes ("additive optional session passthrough only"); its standalone behavior and 1.8's ACs/tests are unchanged.
- `mutate()` handle shape: the run callback receives `{session, collection, bound(name), stamp()}`. `collection`/`bound` are narrow explicit-method handles (findOne/insertOne/updateOne/findOneAndUpdate — no delete, no Proxy/raw passthrough; merging options into `insertOne(doc)` would corrupt the doc). AD-8 headroom proven by test: `bound('counters').findOneAndUpdate($inc)` + insert commit together.
- `MutateCollection` has no `deleteOne`/`deleteMany` by design (v1 doctrine: no hard deletes) and the repository factory exposes none; corrections ride story-built mutate()-routed methods.
- Seed-assembly retrofit: the already-seeded report probes `findOne({code})` BEFORE `mutate()` — a re-run never opens a transaction and never writes an audit row (deterministic "re-run → already-seeded exit 0"). A lost seed race inside the transaction throws a named race error → abort → nothing commits; the next run reports the existing Assembly. `insertAssembly`'s E11000 catch remains as the structural backstop.
- Seed-staff retrofit: post-creation separate `mutate()` stamp (better-auth's adapter owns the user write); sanitized summary `{id, name, email, role: STAFF_ROLE}` — never the password hash; stamp failure → `io.error` naming the created user id + exit 1 ("user exists, audit missing" loud).
- Lint rule detail: the dynamic-import half (`import('mongodb')`) rides `no-restricted-syntax` selectors spread into ALL THREE existing blocks (flat config: the last matching block's rule wins per file) — and those blocks' test-file ignores were NOT extended, so dynamic driver imports stay banned even in the sanctioned files (strictly safer; documented in the config comment). Verified against ESLint 9.39.5 core behavior: `import type` and all-type-specifier imports pass; mixed imports fire (the value half is runtime).
- Compile pins ride the typecheck gate (vitest strips types): repositories' append-only surface excludes `updateById` at the type level (`'updateById' extends keyof typeof repo ? true : false` = false); domain's ActionResult arms + `err()` composition pinned likewise.
- Live transaction path (Atlas M0 replica set) is NOT unit-tested — the owner's standing 2026-12-22 decision (no mongodb-memory-server); the fake client/session seams prove commit/abort/row-shape/ordering, and the spec's Manual Checks section is the documented operator verification.
- Deferred per deferred-work.md (intentionally NOT added): a behavioral pin of the seed CLIs' live write path needs a collection seam on `runSeedAssemblyCli` / a live-DB fixture — owner test-infra decision; only source-presence wiring pins landed.
- 2026-12-22 (step-03 orchestrator verification): all five gates re-run on the final tree — green: lint 0, typecheck 0, unit **278/278** (22 files: 217 existing + 61 new), dead-URI build exit 0, e2e 10/10. Hygiene fixes ride the same commit: trailing LF on the five new files (repo byte convention) and this section's duplicate heading deduped. The better-auth id-shape risk flagged during verification is **resolved**: `@better-auth/mongo-adapter`'s `customIdGenerator()` returns `new ObjectId().toString()` and `src/core/auth/index.ts` sets no `advanced.database.generateId` — so `created.user.id` is 24-hex and passes `validateEntity`'s docId check (better-auth core's internal 32-char alnum fallback never fires under this config — `src/core` has no such fallback; this note's "core" means better-auth core, clarified at review round 1).
- Matrix audit — all nine frozen-matrix rows covered by named tests that ran and passed: happy write / run-failure / audit-insert-failure → `audit.test.ts` ("runs the callback…commits", "aborts without committing…re-throws the ORIGINAL", "loud failure…" + "an abortTransaction failure never masks the original"); repository read / wrong-Assembly → `repositories.test.ts` ("the filter is exactly {_id, assemblyId}", "a wrong-Assembly id is not found"); hostile parameter → ("caller-supplied assemblyId/_id…cannot override", "hostile changes.assemblyId is stripped"); protected surface → ("exposes exactly findById + insert (runtime pin)" + the typecheck compile pin); driver import → `boundary.test.ts` (real flat config: six error probes incl. dynamic + mixed, five pass probes); actor shape → ("accepts exactly…" + 14 malformed refusals); row exactness → ("commits exactly the seven fields…", null-assemblyId infra row, meta default, stamp merge + malformed-stamp abort).
- Epics AC clause coverage: mutate wraps all repository writes → `insert`/`updateById` both route through `mutate()` (test: "writes are audited through mutate() — actor + action required"); one transaction + both-rollback → commit/abort ordering tests on the fake session (live path = the spec's Manual Checks); assemblyId on every domain schema → the `DomainDocument` floor + factory force-injection — "first field of every compound index" is a convention that rides with the Epic 2+ schemas (none exist in 1.6, so the mechanism is the demonstrable surface here); AssemblyContext mandatory first arg / no raw filters → the `ScopedRepository`/`CorrectableRepository` signatures + structural-filter tests; raw-model-import lint ban → `boundary.test.ts`; append/correct-only (five + notes) → `PROTECTED_COLLECTIONS` pin + `MutateCollection` with no delete surface + the driver ban; the epics' unit-test trio (row shape, injected-failure rollback, scope cannot be bypassed) → all three named in describe blocks; the seed CLIs' gate tests (bad args / unreachable DB → non-zero before any write) stayed unmodified and green.

## Spec Change Log

— none this round (no bad_spec loopback; round 1 recorded below).

## Review Triage Log

Round 1 (2026-12-22, diff `dd5a5bc`→`5bc5f07`, 134.7 kB). Three layers reported before any verdict: Blind Hunter 17, Edge Case Hunter 8, Verification Gap 2 filed + 2 other. Verification-gap filed findings trusted as filed per the step's evidence rules; everything else verified against the code at the cited locations. No intent_gap/bad_spec entries → no loopback (`review_loop_iteration` untouched). Groups: G1–G12 patch, G13 defer. Rejected rows carry their refutation.

**Blind Hunter**

- BH-1 `appendOnly: false` widens a protected name — **high** — verified at `repositories.ts:230`: `??` falls through only on null/undefined, so `createRepository('contributions', { appendOnly: false })` returns a `CorrectableRepository` at runtime (live `updateById`) while overload 1 still types it `ScopedRepository` — the unsafe direction of the mismatch. Breaks the factory's own "the flag can only narrow, never widen" doc and the frozen matrix's protected-surface row; reachable through the non-literal-string overload with full typed access. → patch (G1).
- BH-2 migration README missing from the diff / stale note — **false** — `git show dd5a5bc:src/migration/README.md` is byte-identical to current: the file never carried a "lands with Story 1.6" note (the removal clause is vacuous), and its contract sentence ("shares the same repositories and `mutate()` as the app") pre-exists. The full mutate()/repository contract lives in `src/core/README.md`, which the diff does modify. The `[x]` is honest; an unchanged file correctly has no diff entry. → reject.
- BH-3 commit-failure path claimed but never tested — **low** — verified: the fake session's `commitTransaction` always succeeds (`audit.test.ts:62`); `mutate()`'s catch re-throws the ORIGINAL after a best-effort abort (`audit.ts:470-480`) — the behavior is correct, the pin is missing, and the docstring names the commit as a throw source. Fix is test + one doc-comment line (no production complexity). → patch (G8).
- BH-4 the ban is not "structurally impossible" — **medium** — verified: `DRIVER_SYNTAX_BAN` is two literal-`ImportExpression` selectors (`eslint.config.mjs:85-88`) and the static half matches exact package names; `require('mongodb')`, subpath imports, and `import(variable)` all pass. The claim sits in the frozen block (spec line 16), so the code must catch up — the claim cannot be softened (spec edits are barred as finding fixes). → patch (G5, grouped).
- BH-5 no dynamic-import probe under src/core, none for dynamic mongoose — **medium** — verified: every dynamic probe sits under `src/features` (`boundary.test.ts:72,80`); the app/src block (files `app/**`+`src/**`) is the last-match block governing core files and carries `DRIVER_SYNTAX_BAN`, but nothing pins that copy for a core path, and the mongoose `ImportExpression` selector is unprobed. → patch (G5, grouped).
- BH-6 case-variant system actors pass as Staff ids — **medium** — verified: `isActor`'s `startsWith('system:')` is case-sensitive (`audit.ts:98`), so `'System:bootstrap'` / `'SYSTEM:migration:x'` return true as Staff ids — against the frozen matrix's "malformed system actors refused" (spec line 50) and the module docstring's "a near-miss is malformed and refused, never silently treated as a Staff id" (`audit.ts:58-59`). Hex Staff ids can never match a case-insensitive `system:` check, so no legitimate id is affected. → patch (G6).
- BH-7 the audit collection is writable from inside `mutate()` — **reject (out of scope — intent excludes)** — verified: no name guard on `bound()`/payload collection (`audit.ts:455-456`, `282-321`). But the run callback is first-party code; the same writer reaches `auditLogs` through `getDb().collection(...)` with no session and no audit at all (the driver ban does not wall core/db exports), so a `bound()` guard closes nothing structurally; no untrusted path to a collection name exists (factory names are developer-set; both CLIs hardcode). The frozen intent targets write-path escape via untrusted parameters (the matrix's hostile-parameter row), not malicious insiders — and the real hole (feature code's access to core/db) is AD-2's feature wall, a later epic. → reject.
- BH-8 `TypeError` for structurally missing fields — **low, reject** — verified: `validateEntity` dereferences `entity.collection` (`audit.ts:359`) and `mutate` dereferences `payload.actor` (`:437`), so `undefined` yields `TypeError`, not `AuditError`. Real, but: both are compile-time errors on the typed surface, only JS/`as any` callers reach them, the bad outcome is a loud failure either way, and the fix adds guards — step-04's low+complexity rejection applies. → reject.
- BH-9 `updateById` ignores `matchedCount` and permits an empty `$set` — **medium** — verified: the `updateOne` result is unchecked (`repositories.ts:320`) and `safeChanges` can be `{}` through the typed API (empty changes, or only `_id`/`assemblyId`) — a no-op update commits an audit row claiming success (or an opaque driver error). → patch (G2, grouped with ECH-4/5).
- BH-10 Implementation Notes claim a "named race error" that doesn't exist — **low** — verified: `seed-assembly.ts:236` throws a plain `new Error(...)`. The repo doctrine is named classes (AuditError/RepositoryError/AssemblyError), and the only non-spec-edit resolution is the class (a note reword would be a spec-file edit, barred). Non-exported class, same message. → patch (G9).
- BH-11 notes reference a "32-char alnum fallback" nowhere in the code — **false** — the note (Implementation Notes line 103) describes **better-auth core's** internal id fallback, not `src/core` code: `validateEntity` is 24-hex-only (`audit.ts:78,365`) and the note says exactly that `created.user.id` passes it. The wording "core's" was ambiguous; clarified this round in the orchestrator-maintained notes (record-keeping, not a contract edit). → reject.
- BH-12 `STAFF_ROLE` destructured but no export added in the diff — **false** — `STAFF_ROLE` is exported at `src/core/auth/index.ts:43`, pre-existing since Story 1.3; the diff correctly omits unchanged files and the green typecheck confirms. → reject.
- BH-13 snapshot id conventions inconsistent across writers — **false** — no stated convention exists to drift from: `AuditSnapshot`'s interior is caller-defined by type (`Record<string, unknown>`); the id convention is `entity.docId`/`assemblyId` (pinned); the seven-field table pins the row's fields; factory snapshots are produced automatically, so the claimed drift has no mechanism inside 1.6's surface. → reject.
- BH-14 seed-assembly's re-run message misattributes the refusal — **low, keep** — verified: line 210 prints "The unique code index refused the duplicate" on the probe short-circuit path, where the index was never consulted. Re-runs are the documented AD-7 flow — operators meet this message every re-run — the string is pinned by no test (checked all pins), and the fix is a direct reword. → patch (G10).
- BH-15 the Verification section undercounts the new tests — **reject (step-04: a finding whose fix edits this build's spec is rejected)** — line 126's "expected" predates the domain/seed-retrofit test files; the actuals (278 = 217 + 61, per-file breakdown) are recorded twice in Implementation Notes (lines 92, 103). The record is complete; the approved expectation line stays as written. → reject.
- BH-16 index-ensure memo breaks the globalThis caching convention — **low, reject** — verified: module-level `WeakMap` (`audit.ts:264`); a dev hot reload re-runs idempotent `createIndexes` once per client — dev-only and harmless. `db.ts`'s globalThis pattern exists because module re-evaluation would orphan a live connection pool (correctness); the memo's contract is per-write dedup, which holds in production (no re-evaluation). The fix adds indirection for zero demonstrated harm. → reject.
- BH-17 hygiene bundle — mixed verdicts, each verified: (a) 24-hex regex duplicated (`db.ts:70` inline vs `audit.ts:78` `OBJECT_ID_PATTERN`) — **low, patch** (G11; named harm: AD-13's boundary shape has exactly two enforcement points that must not diverge; fix is a direct dedup via one export). (b) `CONTROL_CHARACTER_PATTERN` misses C1 controls (`audit.ts:80`) — **low, patch** (G12; same corruption class as the padding refusal the code already makes; one-char range completion + pin extension). (c) no length caps on action/collection/snapshots vs the M0 ops budget — **reject** (no frozen size limit exists; caps now would be guesses; the M0 budget is a planning concern, not a shipped contract). (d) `ok<T = void>(data?: T)` permits `ok<string>()` with `data: undefined` — **reject** (requires deliberate misuse; the realistic mistake — forgetting data — is caught by the declared return type; no current caller hits it; tightening adds type surface for zero demonstrated harm). (e) empty Spec Change Log / Review Triage Log headings — **self-resolving** (this log is the round's deliverable; the change log now carries an explicit none-marker).

**Edge Case Hunter**

- ECH-1 `require('mongodb')` / non-literal import specifiers bypass both ban halves — **medium** — verified: no selector covers require calls or computed dynamic sources (`eslint.config.mjs:85-88,122-131`). Same root cause as BH-4. → patch (G5).
- ECH-2 a stamped `entity.collection` is silently discarded — **medium** — verified: `buildAuditRow` always takes `payload.entity.collection` (`audit.ts:396-397`) while `MutateStamp.entity` is `Partial<AuditEntity>`, making collection type-stampable — the stamped fact is lost with no error, and `tx.collection` is pre-bound to the payload's collection, so the row can never follow the stamp anyway. → patch (G4, grouped with VG-other-2 — the same incomplete stamp merge).
- ECH-3 snapshot/meta carrying nested ObjectId/Date/function — **medium** — verified: `snapshot()` stringifies only `_id`/`assemblyId` (`repositories.ts:186-189`); any other ObjectId rides raw into the row (AD-13 violation, reachable today through the generic factory API). A function value fails loudly at the driver (safe); Date is legal BSON, not an id — left as-is. Same root cause as VG-other-1. → patch (G3).
- ECH-4 `updateOne` matches zero documents — **medium** — verified: the result is unchecked (`repositories.ts:320`); an audit row commits an "after" for a write that persisted nothing. → patch (G2, grouped).
- ECH-5 `safeChanges` ends up `{}` — **medium** — verified: no guard; the typed API permits `{}` changes; the outcome is an opaque driver error or a no-op row. → patch (G2, grouped).
- ECH-6 `bound('')` yields a raw driver error instead of a named AuditError — **low, reject** — verified: no name validation on `bound()` (`audit.ts:456`). Real, but: a first-party typo, the transaction still aborts loudly (safe outcome), everyday use is unlikely, and the fix adds a guard — step-04's low+complexity rejection applies (same reasoning as BH-8). → reject.
- ECH-7 seed-staff's stamp is non-atomic vs the "atomically" intent — **false** — the carve-out IS the approved intent: the spec's task line ("better-auth owns the user write, so retrofit = post-creation audit stamp"), Design Notes ("post-creation and non-transactional… loud, never silent"), and the code comment (`seed-staff.ts:13`) all document the split; the frozen atomicity claim scopes to "Epic 2's first record" — a domain record written through `mutate()` — while the bootstrap user is an app-level infra row (`audit.ts:106-107`: "the bootstrap Staff User belongs to no Assembly"); the loud exit-1 naming the created user id is the agreed behavior. → reject.
- ECH-8 "bypass must be structurally impossible" overstates the ban's coverage — **medium** — verified: same root cause as ECH-1/BH-4; the claim is in the frozen block, so the code catches up (the claim cannot be softened — spec edits are barred). Residual noted in G5's patch: `createRequire`/`eval` remain beyond any lint rule's reach — the ban is maximal, not absolute. → patch (G5).

**Verification Gap** (filed findings pre-verified — trusted as filed)

- VG-1 `insertAssembly`'s session passthrough — the mechanism making the seed transaction atomic — is executed by no test — filed patch — **medium** — trusted as filed: `fakeInsertCollection` never sees an options argument (`assembly.test.ts:63-83`), the CLI's pin is a source-text assertion, and the filed mutation demo (drop `{ session }` from the driver calls → every gate green while the assembly insert autocommits outside `mutate()`) is sound against the code read. The frozen one-transaction contract hinges on this passthrough. → patch (G7).
- VG-2 the seed CLIs' retrofitted audit write paths are pinned only by source-text assertions — filed defer — **defer** — trusted as filed: the child-process gate tests exit before any write, the retrofit pins are `readFileSync`+`toContain`, and the filed demos (flip seed-staff's stamp-failure `return 1` → `return 0`; delete the race branch) keep every gate green. The fix needs a collection seam on both CLI runners or a live-DB fixture — barred by the owner's standing DB-free decision (2026-12-22) and already named as the owner's test-infra decision; 1.8's defer predicted exactly this closing point. The operator manual check remains the agreed interim verification. → defer (G13, appended to deferred-work.md).

**Verification Gap — Other findings** (verified like everything else)

- VG-other-1 `snapshot()` leaks ObjectIds beyond `_id`/`assemblyId` — **medium** — verified at `repositories.ts:186-189` against the function's own contract comment ("no ObjectId ever lands in an audit snapshot", `:183-184`); `AssemblyDocument.parentId` proves the shape exists in this codebase. → patch (G3, grouped with ECH-3).
- VG-other-2 `assemblyId` uses `??` while `docId` uses `!== undefined` — **medium** (latent — no caller stamps `assemblyId: null` today) — verified at `audit.ts:392-393`: an explicit null stamp is silently discarded for assemblyId but honored for docId — divergent resolution rules for the same merge. → patch (G4, grouped with ECH-2).

**Routing summary** — G1 BH-1 (high); G2 ECH-4/5+BH-9 (medium); G3 ECH-3+VG-o1 (medium); G4 ECH-2+VG-o2 (medium); G5 ECH-1/8+BH-4/5 (medium); G6 BH-6 (medium); G7 VG-1 (medium); G8 BH-3 (low); G9 BH-10 (low); G10 BH-14 (low); G11 BH-17a (low); G12 BH-17b (low) — all patch, re-engaging the step-03 implementation subagent. G13 VG-2 — defer. Rejected: BH-2, BH-7, BH-8, BH-11, BH-12, BH-13, BH-15, BH-16, BH-17c/d, ECH-6, ECH-7 (refutations above). No intent_gap/bad_spec → no loopback.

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
