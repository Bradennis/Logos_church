---
title: '1.7 Money, time and domain primitives'
type: 'feature'
created: '2026-12-18'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
baseline_commit: '3a4973efb5bbfe9ba7c89ea737e93031f06bceca'
context: ['design-handoff/AGENTS.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Every later epic writes money, dates and domain state through its own ad-hoc code today: the only money string in the repo is a hand-typed constant on the /ui page, and the epic-1 spine pins `core/money.formatCedis` as the sole renderer, `core/time` as the sole source of "today/this week", and deferred-capture enums pre-declared in `core/domain` — none of which exist yet.

**Approach:** Add the three kernel modules the spine names — `src/core/money.ts` (branded integer-pesewas type + the sole money renderer), `src/core/time.ts` (Africa/Accra calendar math over UTC-persisted instants), `src/core/domain.ts` (capture-source enums + labels, the shared follow-up transition table, the ErrorCode enum) — with unit tests pinning integer exactness, the Accra/UTC midnight boundary, and enum totality; wire the /ui page's money KPI to the live renderer as its first consumer.

## Boundaries & Constraints

**Always:**

- `Pesewas` is a branded non-negative safe integer; `formatCedis` is the only money renderer: `GH₵ ` + U+2009 thin space + comma-grouped cedis (owner override of the handoff's `$ ` prefix), two decimals only when pesewas are not a whole cedi.
- Africa/Accra is a fixed UTC+0 year-round (no DST): calendar math uses UTC accessors only; timestamps persist UTC; `core/time` is the sole source of "today"/"this week" (week starts Monday).
- Domain enums pre-declared verbatim per the epic spine: `AttendanceRecord.source` / `Contribution.source` = `'staff-marked' | 'kiosk' | 'public-give' | 'clocking'` plus a total `sourceLabel` map; ErrorCode includes `CONFLICT_DUPLICATE` and `CAPACITY_SOFT`.
- Kernel conventions hold: core never imports features (existing lint); explicit `.ts` import specifiers (seed-CLI type-stripping); no new dependencies.

**Never:**

- No floating-point money math, no `Intl.NumberFormat` in features, no `$` anywhere in rendered money.
- No timezone-database dependency (Accra's +0 offset is a constant); no date library.
- No repositories, `mutate()`, AssemblyContext or audit code — that is Stories 1.6/1.8; no consumers beyond the /ui wiring.
- No compact money notation (`1.24M`) in this story; ObjectId stringification lands with the first repository (1.6/1.8), where the first boundary exists.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| formatCedis whole cedis | `Pesewas` 12854000 | `GH₵ 128,540` (U+2009 after the symbol, comma groups) | N/A |
| formatCedis fractional | `Pesewas` 12854050 | `GH₵ 128,540.50` | N/A |
| Pesewas guard | negative, non-integer, or non-safe-integer value | named throw from the constructor guard; branded type never forged silently | N/A |
| Accra/UTC midnight boundary | instants 23:59 and 00:00 UTC on a crafted day | correct Accra calendar day on both sides, independent of process timezone (UTC accessors only) | N/A |
| Week start | crafted instant mid-week | Monday of that Accra week as an ISO date | N/A |
| Source labels | every enum source value | a non-empty label exists for each; unknown value fails the lookup | N/A |
| Transition table | follow-up from/to pairs | guard allows exactly the declared kanban transitions (New/Assigned/Waiting/Done) and nothing else | N/A |

</frozen-after-approval>

## Code Map

- `src/core/README.md` -- kernel table currently lists only `env.ts`; gains money/time/domain rows.
- `src/core/db.ts` L7-8 -- import convention: explicit `.ts` specifiers (`./env.ts`) for seed-CLI type-stripping.
- `src/components/ui/kpi-card.tsx` L4-5 -- comment reserves the money-string contract for `core/money.formatCedis` in 1.7; `value: string` prop stays.
- `app/(shell)/ui/page.tsx` L9-13 -- the hand-typed `GH₵ ` constants (codepoint-verified U+2009) are the static demo this story replaces on the money KPI.
- `package.json` L20-43 -- no money/time/date library pinned; zod 4 + mongodb 7.9.1 are the only relevant deps.
- `_bmad-output/implementation-artifacts/epic-1-context.md` L39-40 -- the spine: Pesewas brand, sole renderer, Accra/UTC rule, source enums, ErrorCode members.

## Tasks & Acceptance

**Execution:**

- [x] `src/core/money.ts` + `money.test.ts` -- branded `Pesewas` type, non-negative safe-integer guard, `formatCedis` (thin space, comma grouping, conditional decimals), integer-sum exactness test (pesewas addition stays exact).
- [x] `src/core/time.ts` + `time.test.ts` -- injectable-`now` Accra calendar math on UTC accessors: `todayAccra`, `startOfWeekAccra` (Monday), `utcIso`; tests craft instants straddling UTC midnight and mid-week.
- [x] `src/core/domain.ts` + `domain.test.ts` -- source unions + total `sourceLabel` map, follow-up transition table + guard, ErrorCode enum (`CONFLICT_DUPLICATE`, `CAPACITY_SOFT`); totality and table-exactness tests.
- [x] `app/(shell)/ui/page.tsx` -- money KPI value comes from `formatCedis` (first live consumer per the kpi-card comment); trend KPI keeps its compact static string with a comment naming the Epic 6/8 display concern.
- [x] `src/core/README.md` -- add the three rows to the kernel table.
- [x] Implementation Notes -- append verification notes before review handoff.

**Acceptance Criteria:**

- Given a `Pesewas` value, when `formatCedis` renders, then output is `GH₵ ` + U+2009 + comma-grouped cedis (decimals only when fractional) and no other module formats money (grep-pinnable: the sole `$`-free renderer).
- Given crafted instants around UTC midnight, when `todayAccra`/`startOfWeekAccra` run, then Accra-calendar answers are correct and the implementation reads UTC accessors only.
- Given any declared source value, when `sourceLabel` is looked up, then a label exists; given a follow-up from/to pair, when the guard runs, then it matches the declared table exactly.

## Implementation Notes

Appended by the implementer (subagent run), pre-review-handoff.

**Delivered:**

- `src/core/money.ts` — branded `Pesewas` (non-negative safe integer; the `pesewas()` constructor guard throws a named error on negative / non-integer / non-safe-integer input, so the brand is never forged silently), `addPesewas` (exact sum, re-guarded so overflow past `MAX_SAFE_INTEGER` throws instead of wrapping), and `formatCedis` — the sole money renderer: `GH₵` (U+20B5) + U+2009 (written as a `\u2009` escape, codepoint-verified in source) + hand-rolled comma grouping; two decimals only when fractional. The cedi/pesewas split runs on BigInt, so no floating-point value touches money at any magnitude. No `Intl.NumberFormat`, no new dependencies.
- `src/core/time.ts` — `todayAccra`, `startOfWeekAccra` (Monday-start), `utcIso` (the single UTC persistence format), all injectable-`now` (default `new Date()`). UTC accessors only (`getUTC*`, whole-day shifts); Accra == UTC+0 is a constant — no tz database, no date library.
- `src/core/domain.ts` — `CAPTURE_SOURCES` = `'staff-marked' | 'kiosk' | 'public-give' | 'clocking'` with `AttendanceRecordSource` / `ContributionSource` aliases, the total `sourceLabel` map (Design-Notes labels verbatim: `Staff marked`, `Kiosk`, `Public giving`, `Clocking`), `FOLLOW_UP_STATUSES` (new/assigned/waiting/done) + `FOLLOW_UP_TRANSITIONS` + `canTransitionFollowUp` guard, and `ERROR_CODES` (`CONFLICT_DUPLICATE`, `CAPACITY_SOFT`). Declared transition set: new→{assigned,done}, assigned→{new,waiting,done}, waiting→{assigned,done}, done→{new}; self-loops and every other pair are refused. The module documents the Epic 5/6 extension point for contribution/attendance state machines.
- `app/(shell)/ui/page.tsx` — the giving KPI now renders `formatCedis(pesewas(12_854_000))` (first live consumer); the trend KPI keeps its compact static string with a comment naming the Epic 6/8 display concern and warning against adding a local formatter.
- `src/core/README.md` — three kernel rows added (money/time/domain); the closing sentence now lists only what remains (repositories, audit/`mutate()`, assembly, ports, messaging, export).
- `src/components/ui/kpi-card.tsx` — comment-only refresh of the stale "until core/money.formatCedis arrives in 1.7" note; the `value: string` prop is untouched.

**Verification (all green on this box — Node 22.22.2, pnpm 12.25.1):**

- `corepack pnpm lint` — 0 errors.
- `corepack pnpm typecheck` — exit 0.
- `corepack pnpm test` — 16 files / 158 tests green, including the three new spec files (36 tests: money matrix rows 1–3 + integer exactness; time rows 4–5 + timezone independence; domain rows 6–7 + ErrorCode members).
- `corepack pnpm build` — exit 0; /ui and the Proxy intact.
- `corepack pnpm test:e2e` — existing 10 green (no e2e surface changes).
- Manual pin (programmatic): `formatCedis(pesewas(12854000))` is byte-identical — `47 48 20b5 2009 31 32 38 2c 35 34 30` — to the hand-typed constant it replaces at HEAD.

**Notes for review:**

- The timezone-independence test sets `process.env.TZ` (Pacific/Kiritimati UTC+14, Pacific/Niue UTC-11) and first asserts via `toLocaleDateString` that the local date genuinely disagrees with UTC for the crafted instants — if the runtime ignored the TZ assignment the probe fails loudly, so the test cannot go vacuous; `afterEach` restores the original TZ.
- One test expectation was corrected mid-run (100 000 000 pesewas = 1,000,000 cedis, not 10,000,000): the renderer was right, the test typo was fixed — flagging it because the first full-suite run showed 1 failure.
- A shell-quoting mishap briefly replaced the trend constant's U+2009 with U+0020 in page.tsx; it was restored byte-exactly and re-verified (codepoint `2009`). The giving constant is gone (replaced by the renderer), so only the trend constant carries a literal thin space.
- The transition-table pair set is this module's declaration — the spec names the four columns and guard-exactness, not the pairs; the chosen set (forward / direct-close / un-assign / resume / reopen) is documented in the module comment.
- Not committed — the tree is left dirty for the review round.
- 2026-12-18 (step-03 verification, orchestrator): trailing LF restored on the six new kernel files (write-tool stripping habit; 1.3-1.5 precedent). All five gates re-run green on the final tree: lint 0, typecheck 0, unit 158/158 (16 files), build 0 with dead-URI posture (/ui + Proxy intact), e2e 10/10 anonymous. I/O matrix rows 1-7 each map to a covering test present in that suite, which ran and passed (the implementer's "Not committed" line above is the pre-commit state at writing; the implementation landed at `b63a962` and this verification round at `505d330`).
- 2026-12-22 (review-round verification, orchestrator): all eight patch bullets verified in tree. Two orchestrator corrections during verification: (1) `LOCALE_MONEY_BAN` extended into the `app/(ops)/layout.tsx` override block — the implementer flagged that 1.5's carve-out (which re-declares the rule with `HEX_BAN` only) would have left that single file exempt from the new ban; the override now steps aside only the data-theme ban. (2) `src/ui-page.test.ts` strict-null fix — the implementer ran tests + lint but not typecheck, and `tsc` caught `line` possibly-undefined / `prefix` possibly-null (vitest transpiles without typechecking); fixed with optional chaining, runtime behavior unchanged. Trailing LF restored on the new pin file. Gates on the final tree: lint 0, typecheck 0, unit 162/162 (17 files — +4: invalid-Date ×2, year padding, trend byte pin), build 0 with dead-URI posture, e2e 10/10. Observation: theming pin (b) ran 54.7s against its 60s test timeout (five ESLint child loads ≈ 10.9s each on a machine ~2x slower than the 1.5 baseline, post-suspend) — recorded in `deferred-work.md` as a hardening candidate, not a gate failure.

## Spec Change Log

- 2026-12-22: Review round 1 applied (17 findings → 8 patch bullets: invalid-Date RangeError guard + year padding in `time.ts`, deterministic default-now assertion, exact-array `ERROR_CODES` pin, locale-money ESLint ban across all three lint blocks, `MONEY_TREND` byte pin, README money row, JSDoc codepoint discipline; 1 defer — the /ui wiring pin, gated on the owner's authenticated-e2e test-infra decision; 6 rejections: 1 false, 4 low, 1 spec-edit rule). Two orchestrator corrections during verification: the locale-money ban extended into the `(ops)/layout.tsx` override (1.5's carve-out would have exempted that file), and a strict-null fix in `src/ui-page.test.ts` (the implementer ran tests + lint but not typecheck). No frozen-section changes. No `intent_gap`/`bad_spec` — no loopback; `review_loop_iteration` stays 0.

## Review Triage Log

**Round 1 — post-implementation review (2026-12-18).** Three fresh-context layers over the staged diff (`c14187d..505d330`, 32.8 KB; blind-hunter floor N = min(⌊√32.1⌋ + 1, 10) = 6): BH = blind hunter (10 findings), EC = edge-case hunter (4), VG = verification-gap (1 regression-gap filed with a defer disposition + 2 "Other findings"). All three layers reported cleanly this round (no gateway losses). 17 rows below — every finding gets one row; overlapping claims (BH5/EC1, BH6/EC4, BH9/EC3) keep separate rows and group at routing. No `intent_gap`/`bad_spec`: no loopback; `review_loop_iteration` stays 0.

- **BH1 — false.** Claim: `formatCedis` has no runtime guard on cast-forged input and no comment states the trust boundary. Refuted on both halves: the boundary is documented verbatim in the `Pesewas` JSDoc ("never forge it with a cast; mint every value through `pesewas()` so the guard runs"), and the nonsense render requires a deliberate double-cast the declared contract excludes — no consumer exists outside TypeScript, and no reachable site forges the brand.
- **BH2 — low, rejected.** `-0` passes `Number.isSafeInteger` and the `< 0` check, but renders correctly (`BigInt(-0)` → `0n` → `GH₵ 0`) and behaves as `0` in every arithmetic path; the only divergence is `Object.is`/serialization identity, which no v1 surface observes. The fix (a normalization branch) adds complexity for a state users and developers will not meet — rejected per the low rule.
- **BH3 — low → patch.** Byte-verified, and stronger than filed: the `formatCedis` JSDoc examples (money.ts L62-64) quote the prefix with U+0020, misquoting the real U+2009 — a developer copying an example from the docs reintroduces the exact drift this story already hit once (the trend constant's U+2009 → U+0020 incident, caught only by manual inspection). The module's own discipline (the MONEY_PREFIX escape comment; page.tsx "deliberately never quotes that space") is the fix model. Comment-accuracy bullet.
- **BH4 — low → patch.** Verified: `domain.test.ts` L90-91 pins `ERROR_CODES` membership with `toContain` ×2, while the sibling `sourceLabel` test pins "no extras" — a third member would land silently against an AC that names exactly two. Fix: exact array equality. Direct assertion correction.
- **BH5 — medium → patch.** Verified: `todayAccra(new Date('x'))` returns `"NaN-NaN-NaN"` (no NaN check in time.ts L17-20) and `startOfWeekAccra` propagates the NaN through the day shift — while `utcIso` fails loudly, the two functions that mint date keys from the declared "sole source of 'today'/'this week'" fail silently, so a garbage key could persist looking valid. The invalid-Date state is one line to demonstrate; the fix (`Number.isNaN` guard + built-in `RangeError` + test) is trivial and adds no surface.
- **BH6 — low → patch.** Verified: `time.test.ts` L68 compares `todayAccra()` against a second `new Date()` oracle read; the two reads can straddle UTC midnight (the test's own comment concedes the window). A latent CI flake — tiny probability, but flakes erode suite trust. Fix: accept either adjacent day or inject a fixed clock. Direct test correction.
- **BH7 — rejected (step-04 rule: a fix that edits this build's spec).** The "Not committed" line (implementer, accurate at writing) and the step-03 "committed covering test" sentence (orchestrator) read as contradictory to a reviewer hunting for a commit. Orchestrator bookkeeping, not a patch: the ambiguous orchestrator sentence is reworded in this round's commit; the implementer's historical line stays as written.
- **BH8 — low, rejected.** Verified: `pesewas()` throws a plain `Error` whose message names the constraint ("Pesewas must be a non-negative safe integer…"); the frozen matrix's "named throw from the constructor guard" reads as satisfied by a message-naming throw. The stricter reading (a `PesewasError` class for catch-by-type) adds public surface for a need no v1 consumer demonstrates — zero catch sites exist. Rejected per the low rule.
- **BH9 — low, rejected.** Verified: `FOLLOW_UP_TRANSITIONS[from].includes(to)` throws `TypeError` on a `from` outside the enum. But zero callers exist in this story (the follow-ups feature is unbuilt), the typed API excludes forged inputs, and the failure is loud, not silent. The reviewer's stale-DB-string scenario arrives with a later epic's repository — revisit then, if DB-sourced statuses go live. The fix adds a branch — rejected per the low rule.
- **BH10 — low → patch.** Verified: the README money row lists only the `Pesewas` type + `formatCedis`, omitting the `pesewas()` guard and `addPesewas` the task item names, and "integer math only, no floats" glosses over the BigInt split the story's own Delivery note states precisely. Fix: row update — direct correction.
- **EC1 — medium → patch** (same defect as BH5: unguarded invalid `Date` in `todayAccra`/`startOfWeekAccra`; a silently malformed date key persists as a valid-looking one). Groups with BH5 into one patch entry; evidence as filed.
- **EC2 — low → patch.** Verified: `todayAccra` interpolates the year without zero-padding — a year below 1000 renders `1-01-01`, not the documented ISO `YYYY-MM-DD` (breaks lexicographic sort and date parsing); years above 9999 (Date reaches 275760) render five digits. Fix: `padStart(4, '0')` + boundary test — direct formatting correction.
- **EC3 — low, rejected** (same defect as BH9: forged `from` → `TypeError`). Rejected with the same refutation: no callers in this story, loud failure, fix adds a branch.
- **EC4 — low → patch** (same defect as BH6: two clock reads can straddle UTC midnight). Groups with BH6 into one patch entry.
- **VG-1 — medium → defer** (pre-verified layer; filed defer disposition weighed). No test executes the /ui `formatCedis` wiring: a one-digit figure typo or a re-hand-typed constant at `page.tsx` passes all five gates; the only backstop is the one-time manual byte pin, which goes stale at the next page edit. Severity medium — the harm is real but future-facing (Epic 2's real dashboard KPIs are where the pattern gets copied and where the auth fixture must exist anyway). Route: the missing pin is an authenticated-render infrastructure gap that predates this story — the same owner test-infra decision that gates the 1.4 shell-composition and 1.5 literal token-diff defers. Appended to `deferred-work.md`.
- **VG-2 — medium → patch.** Verified: `eslint.config.mjs` carries the hex ban, the data-theme ban and the import-x zones — no formatter rule — while `money.ts`'s header comment claims `Intl.NumberFormat` is "banned in features" and the frozen Never rule declares the ban. The AC's "no other module formats money" currently holds by convention only; the architecture review recommended exactly this rule. Fix: a `no-restricted-syntax` ban (`Intl.NumberFormat` construction, `.toLocaleString(` calls) following the DATA_THEME_BAN pattern across both lint blocks — money.ts hand-rolls, so no override file is needed; a lint run confirms no legitimate site trips it (the e2e TZ oracle uses `toLocaleDateString` — a different property name — and must stay clean).
- **VG-3 — low → patch.** Byte-verified: the `MONEY_TREND` prefix is correct today (₵-space = U+2009) but nothing pins it, and the Implementation Notes record that this very constant drifted to U+0020 during this story, caught only by manual inspection — the "unlikely to meet in everyday use" prong fails (it happened once, on this branch). Fix: a small byte-level pin (a unit test asserting the `20B5 2009` sequence is acceptable; mechanism is the implementer's call, unit suite preferred to keep the e2e surface unchanged).

**Routing (no `intent_gap`/`bad_spec` — no loopback; `review_loop_iteration` stays 0).** Eight patch entries re-engaged to the step-03 implementer in one message: P1 invalid-Date guard (BH5+EC1, medium), P2 year padding (EC2), P3 deterministic default-now assertion (BH6+EC4), P4 ErrorCode exactness (BH4), P5 sole-renderer lint rule (VG-2, medium), P6 trend-constant byte pin (VG-3), P7 README money row (BH10), P8 JSDoc example codepoint discipline (BH3). One defer (VG-1 → `deferred-work.md`, gated on the owner's authenticated-e2e test-infra decision). Five rejections: BH1 (false), BH2/BH8/BH9+EC3 (low — refuted per row), BH7 (spec-edit rule; the orchestrator rewords the ambiguous note as bookkeeping).

## Design Notes

- Source labels chosen as `Staff marked`, `Kiosk`, `Public giving`, `Clocking` (v1 writes `staff-marked` only; labels surface in later stories' tables).
- The transition table ships follow-ups only (the kanban the handoff names); contribution/attendance state machines arrive with the Epic 5/6 stories that name their states — the module documents the extension point.
- Week starts Monday; Accra == UTC+0 year-round makes the tz database unnecessary — the midnight tests pin the accessor discipline instead of an ICU dependency.
- Compact notation and ObjectId stringification are recorded as later-story concerns, not gaps: their first consumers are Epic 6/8 and the first repositories.

## Verification

**Commands:**

- `corepack pnpm lint` -- expected: 0 errors
- `corepack pnpm typecheck` -- expected: 0
- `corepack pnpm test` -- expected: all green including the three new spec files
- `corepack pnpm build` (dead-URI env) -- expected: 0; /ui + Proxy intact
- `corepack pnpm test:e2e` -- expected: existing 10 green (no e2e surface changes)

**Manual checks:**

- `/ui` money KPI shows the rendered `GH₵ ` string identical in shape to the previous hand-typed constant.
