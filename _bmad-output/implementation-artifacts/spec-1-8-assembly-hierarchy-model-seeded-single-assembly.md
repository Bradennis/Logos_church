---
title: '1.8 Assembly hierarchy model, seeded single assembly'
type: 'feature'
created: '2026-12-22'
status: 'done'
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
- 2026-12-22 (review-round correction): post-patch counts supersede the pass above — `assembly.test.ts` 37 tests, `seed-assembly.test.ts` 18, suite **217/217 green (19 files)**; `vitest.setup.ts` pins `ASSEMBLY_ID='ASSEMBLY-TEST'` (the resolver now schema-validates codes, so the placeholder is a valid slug); all five gates re-run green on the patched tree (lint 0, typecheck 0, build dead-URI 0, e2e 10/10).

## Spec Change Log

## Review Triage Log

**Round 1 — post-implementation review (2026-12-22).** Three fresh-context layers over the staged diff (`d323a4b` → working tree, 73.5 KB; blind-hunter floor N = min(⌊√73.5⌋ + 1, 10) = 9): BH = blind hunter (16 findings), EC = edge-case hunter (3), VG = verification-gap (4 filed gap findings + 1 "Other finding"). All three layers reported cleanly (no gateway losses). 24 rows below — every finding gets one row; overlapping claims (BH5/VG-5, BH7/EC3, BH9/VG-1, BH10/VG-3, BH11/VG-2) keep separate rows and group at routing. No `intent_gap`/`bad_spec`: no loopback; `review_loop_iteration` stays 0.

- **BH1 — low → patch (orchestrator-applied).** Verified: `sprint-status.yaml` holds the story at `in-progress` while the spec frontmatter reads `in-review` and the yaml's own header says "Dev moves story to 'review', then runs code-review" (siblings 1-5/1-7 sit at `review`). Tracking metadata, not code — the sync is orchestrator-owned (`sync-sprint-status.md`), so the correction (→ `review` + `last_updated`) is applied directly this round rather than re-engaged to the implementer.
- **BH2 — low, rejected.** Verified: `insertAssembly` resolves `parentCode` by code with no level-adjacency check, so `--parent-code` can hang a document under a mismatched level. But the frozen matrix pins exactly this behavior ("document parentId → P's _id; chain traversable" — no adjacency requirement), the contiguity invariant is pinned where the spec puts it (the builder — the model-level AC pin per the owner decision), v1's hierarchy is headless with zero level-adjacency consumers, and the documented manual check ("a second run with `--parent-code`") uses precisely this flow. The proposed fix (a `--level` flag or an adjacency guard) adds public surface and contradicts the frozen manual check — rejected per the low rule.
- **BH3 — false.** Both halves refuted. "The manual live-check is impossible via the CLI" misreads the check: the spec's manual check offers two routes — "a second run with `--parent-code`, or direct documents" — and the former produces a live linked pair whose traversal is verified; the five-level chain pin lives at model level per the owner decision (2026-12-22), not in the CLI. "No production caller" describes the kernel by design: the spec's Approach names the builder as the model-level pin mechanism, and its consumers arrive with 1.6+/future seeds — the same posture as 1.7's primitives awaiting their first consumer.
- **BH4 — false.** The resolver does fail loudly with a named error on a malformed id: a malformed code can never exist in the collection (`insertAssembly` refuses it), so it reaches the unknown-id `AssemblyError` naming `ASSEMBLY_ID` and the value — pinned by the "unknown id → loud named error on first use" test. The message already names both operator fixes (seed it, or fix `.env.local`). The format-vs-unknown wording precision and the circular seed suggestion are BH5/VG-5's separate claims, judged there.
- **BH5 — low → patch.** Verified: the unknown-id error template interpolates the offending value into the seed suggestion (`--code ${code}`); when that value is malformed — the exact misconfiguration that triggers the error — the suggested command is refused by the CLI's own arg gate: advice that can never work in the case that fires it. Fix: reword so the suggestion cannot be impossible (placeholder + the format mention), keeping the prefix the test regex pins. Direct message correction.
- **BH6 — false.** The cache-ignores-client hazard needs two clients resolving the same code in one process: production resolves exclusively through the singleton, and the injected-client seam is test-only with the suite's documented convention (unique codes per scenario — stated in the test-file header) preventing cross-contamination. No invalidation is by design (the v1 Assembly is immutable — Design Notes), and duplicate concurrent first-resolves are idempotent (same document, same cached context). No reachable bad outcome in shipped code.
- **BH7 — low → patch.** Verified: `toAssemblyContext` returns a plain mutable object and the resolver caches and returns the same reference — one consumer writing `name`/`level` poisons every later resolve. No current consumer mutates (none exist beyond tests), hence low — but the fix (`Object.freeze` at construction or cache time; the shape is flat, so a shallow freeze suffices) is trivial, adds no surface, and guards a demonstrated state.
- **BH8 — low → patch.** Verified: `CODE_PATTERN` is module-private and no test compares it; the CLI suite pins lowercase and 21-char rejection but never a 2-char code, so a `{2,20}` (or `{3,19}`) drift fails neither suite — the source comment's "pinned behaviorally by both suites" claim is false as written. The core re-validation in `insertAssembly` still catches bad writes loudly at runtime, hence low. Fix: parse-level tests pinning both bounds (`AB` refused naming `--code`; a 20-char uppercase code accepted) — test-only, and it makes the comment true.
- **BH9 — low → patch** (same defect as VG-1: index-anchor execution unpinned). Groups with VG-1; evidence as filed there. The second half ("nothing guarantees the index for databases populated by other means") is a future-repository concern outside this story's single write surface — noted, not routed.
- **BH10 — low → patch** (same defect as VG-3: tests do not mirror/pin the production `package.json` command). Empirically confirmed: running the CLI child entry without the flag emits `[MODULE_TYPELESS_PACKAGE_JSON]` to stderr (package.json carries no `type` field), so every test child run sees warning noise the operator never does, and the "same script entry as `pnpm seed:assembly`" comment is inexact. The current negative assertions survive it (the warning contains neither `.env.local` nor the match strings), hence low. Fix: add the flag to `runCli`.
- **BH11 — defer** (coverage claim is the same defect as VG-2: the CLI's live created/already-seeded branches are never executed; groups there). The ignored-parent sub-claim was verified and is rejected within the row: the already-seeded report does not mention a differing `--parent-code`, but re-linking is not the seed's job, the flow is experiment-only, and the fix adds a branch — low, not met in everyday use.
- **BH12 — low, rejected.** Verified: `^[A-Z0-9-]{3,20}$` matches `---`/`-ABC-`. Rejected: the pattern is a frozen Boundaries constraint (owner-approved, recorded in Design Notes), so any fix edits this build's spec — a barred route — and the harm (an awkward but functional slug; `R-…-000000` still parses) is cosmetic for an input no operator would choose.
- **BH13 — low, rejected.** Verified: the document carries no timestamps. Rejected on the step-04 spec-edit rule (the requested fix is a Design Notes record) and because the claimed tension does not hold: MongoDB documents tolerate additive fields, and the "zero schema change" AC is about the hierarchy model supporting a second Assembly — not field immutability. Assemblies are seeded-once, immutable config-like documents in v1; audit-time stamping arrives with 1.6's `mutate()` path, and a future consumer needing `createdAt` can have it added without a migration.
- **BH14 — low → patch.** Verified: the README tail line still lists "assembly scope" among the things that "arrive in Stories 1.6/1.8" after this story shipped the `assembly.ts` row directly above it — a misleading kernel index for the next reader. Fix: correct the tail to list only what remains (repositories, audit/`mutate()`, ports, messaging rail, export — Story 1.6 and later). Direct correction.
- **BH15 — false.** The wasted-query-then-fail scenario needs `input.level` to violate the `AssemblyLevel` union at runtime: `insertAssembly`'s only caller passes the literal `'assembly'`, and every typed call site is checked by `tsc` (level is a five-member union — an invalid value is a compile error). With well-typed input the trailing `schema.parse` cannot fail (code/name are pre-checked with the same rules; `_id`/`parentId` are constructed inside the module). No reachable bad outcome.
- **BH16 — low, rejected.** Verified: the probe hardcodes `__logosChmMongoClient`; db.ts L15-17 uses exactly that slot (the EC layer independently confirmed the match), so the probe is sound today. The claim's harm (a future db.ts rename silently vacating the probe) needs that refactor to happen; the fix would require db.ts to export the slot key or a fragile source-scanning test — more than a direct correction, and a rename would trip typecheck/db.ts's own tests anyway.
- **VG-1 — patch** (pre-verified layer; filed patch disposition weighed — concurs). `ensureAssemblyIndexes` is never executed by any test: dropping the `await` (fire-and-forget racing the CLI's `close(true)`) or the call itself ships undetected, and on a fresh DB the `code_unique` anchor may never exist — silently breaking the AC-3 re-run contract on the live DB. Fix as filed: a fake-collection test asserting `createIndexes` is issued with `ASSEMBLY_INDEXES` and that `ensureAssemblyIndexes` resolves only after the returned promise settles.
- **VG-2 — defer** (pre-verified layer; filed defer disposition weighed — concurs). The CLI's created/already-seeded operator-facing branches — including the `paste into .env.local: ASSEMBLY_ID=<code>` handoff line and the exit-0 re-run report — are never executed: every CLI child test dies at the arg/env/DB gates, and the core-level contract they print is pinned DB-free at `insertAssembly` per the owner decision. Closing the gap needs a collection seam on `runSeedAssemblyCli` — a refactor beyond a test-only change, with the sibling `seed-staff` carrying the identical pre-existing shape; the live path remains the spec's documented manual check. Appended to `deferred-work.md`.
- **VG-3 — low → patch** (pre-verified layer; filed defer disposition weighed — overruled). Verified: the wiring test pins only the entry path, so dropping `--experimental-strip-types` or `--env-file-if-exists` from the script ships undetected (the child tests supply their own flags). The filed defer reasoning (operator-visible on first run; mirrors the seed-staff substring-only precedent) is weighed, but defer's category requires a pre-existing issue and this test+script are new in this story; the fix is two direct assertions in a bundle already going out, and it makes the wiring test pin what actually makes the command work. Groups with BH10 (shared root cause: tests do not faithfully mirror the `package.json` command).
- **VG-4 — low, rejected** (pre-verified layer; filed defer disposition weighed — rejected instead). Verified: nothing observes elapsed time, so dropping `CONNECT_TIMEOUT_MS` would degrade fail-fast to the driver's 30s default undetected. Rejected per the low rule: the degradation is benign (same loud error, +22s, on the rare unreachable-DB path), and the natural fix — an elapsed-time bound in the child-process test — introduces exactly the timing flakiness the layer's own analysis calls a disqualifier, i.e. more than a direct correction. The code passes 8000ms correctly; the unpinned part is a test preference, not behavior.
- **VG-5 — low → patch** (same defect as BH5: circular seed guidance). Groups with BH5; "Other findings" are verified like everything else — confirmed the template echoes `${code}` verbatim into the suggested command. Evidence as filed there.
- **EC1 — low → patch.** Verified: the resolver builds the context from the raw `findOne` result with no `assemblyDocumentSchema` parse — a hand-edited or out-of-band document (the manual check's own "direct documents" route is the reachable path) with a bad level caches a poisoned context process-wide, and a string `_id` throws `TypeError` instead of the module's named `AssemblyError`, contradicting the module doctrine ("every throw from this module is an AssemblyError"). Fix: parse the raw document before `toAssemblyContext`, surfacing schema failure as `AssemblyError`. Direct, and aligns reads with the model-level pin.
- **EC2 — low, rejected.** Verified: a connection drop between the E11000 and the re-fetch propagates the re-fetch error, losing the duplicate-key context — but the state needs a mid-operation connection drop that no test or run demonstrates, the failure stays loud (the CLI names nothing-created and exits 1), and it self-heals on re-run (the second re-run's re-fetch succeeds → already-seeded). The fix (a nested try/catch rethrowing the original) guards a state that was not demonstrated — fails the patch criterion; low harm, not met in everyday use.
- **EC3 — low → patch** (same defect as BH7: shared mutable cached context). Groups with BH7; evidence as filed there.

**Routing (no `intent_gap`/`bad_spec` — no loopback; `review_loop_iteration` stays 0).** Eight patch entries: seven re-engaged to the step-03 implementer in one message — P1 circular-guidance reword (BH5+VG-5), P2 freeze the cached context (BH7+EC3), P3 pattern-bounds pin (BH8), P4 index-anchor execution test (BH9+VG-1), P5 test↔command fidelity (BH10+VG-3), P6 README tail correction (BH14), P7 resolver schema-validation on read (EC1); plus P8, an orchestrator-applied tracking sync (BH1 → sprint-status `review`). One defer (VG-2+BH11 → `deferred-work.md`). Ten rejections: BH3/BH4/BH6/BH15 (false — refuted in-row), BH2/BH12/BH13/BH16/EC2/VG-4 (low — refuted per the low rule, reasoning in-row).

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
