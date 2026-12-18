---
title: '1.7 Money, time and domain primitives'
type: 'feature'
created: '2026-12-18'
status: 'in-progress'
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
- 2026-12-18 (step-03 verification, orchestrator): trailing LF restored on the six new kernel files (write-tool stripping habit; 1.3-1.5 precedent). All five gates re-run green on the final tree: lint 0, typecheck 0, unit 158/158 (16 files), build 0 with dead-URI posture (/ui + Proxy intact), e2e 10/10 anonymous. I/O matrix rows 1-7 each map to a committed covering test that ran and passed in that suite.

## Spec Change Log

## Review Triage Log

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
