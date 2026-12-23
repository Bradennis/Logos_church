---
title: 'Households'
type: 'feature'
created: '2026-12-23'
status: 'in-progress'
route: 'dispatch'
review_loop_iteration: 0
baseline_commit: '7ce0cce44aebcf26321677db7687a1916a18d846'
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The register has people but no grouping: two "Asare" Members are indistinguishable in the directory (UJ-1's edge case) and Sunday's roll has no tick-unit (one row per home). The handoff names a household field on Add Person and a household token on the profile header card, but no household model exists anywhere in the app.

**Approach:** Add a `households` collection on Story 1.6's factory (name unique per Assembly) plus an optional `householdId` on PersonDocument — at most one household per Member is structural. Add Person's household field goes live per overlay-add-person.png (a text input): a typed name resolves-or-creates the household on save; moves are audited `person.household.assign` updates; the directory subline appends the household name to disambiguate same-surname Members; people grouped by assembly+household are the roll-ready contract Story 5.2 consumes.

## Boundaries & Constraints

**Always:** household and person writes go through `mutate()` — audited, Assembly-scoped; household names resolve case-insensitively (canonical lowercase key) with a unique `{assemblyId, nameKey}` index backstop — one household per Assembly per name; assignment is resolve-or-create then `householdId` on the person (insert at creation; `updateById` for moves, audited `person.household.assign` with before/after snapshots); the directory subline keeps the frozen status-first copy and appends ` · <Household>` only when a household exists; ids stringified at every boundary (AD-13); token-only classes (hex ban); `features/people` owns households; proxy matcher, `NAV_ITEMS` and `src/core/**` untouched; unit/e2e posture stays DB-free on fake-client seams.

**Never:** no household CRUD screen, route or modal (the handoff has none — inventing one is fiction); no `memberIds` array on households (membership lives on the person; one optional field IS the ≤1 enforcement); no clear/unassign surface in 2.2 (not in the AC — 2.5's profile may own it); no attendance/roll fields or tick semantics (Story 5.2); no fuzzy household matching (exact canonical equality, 2.1's duplicate doctrine); no modifications to `src/core/**`, `nav.ts`, `proxy.ts`, `vitest.config.ts`, `globals.css` or `design-handoff/`; no new env keys; no client-side directory logic.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Happy assign | Add Person: name + typed household "Mensah Family" (new) | Household created (`household.create`), person inserted carrying householdId (`person.create` snapshot carries it); subline ends "… · Mensah Family" | N/A |
| Assign existing | Typed name canonical-matches an Assembly household (case differs) | Reused — no `household.create`; person carries the existing id | N/A |
| No household | Field blank / whitespace-only | No household write; subline stays 2.1's formula | N/A |
| Move member | Assign action on an existing person | `updateById` audited `person.household.assign`; before/after snapshots; directory reflects | N/A |
| Concurrent create | Two saves type the same new name | Unique-index refusal on the loser; re-resolve lands on the same household | Named refusal only if re-resolve still fails |
| Assembly unseeded | `/people` or the action before the seed | `resolveAssemblyContext()` throws `AssemblyError` | Honest card / named refusal carrying the seed command (2.1's shape) |
| Directory join | Page rows with and without households | One indexed lookup maps householdId→name; household-less rows get no subline segment | N/A |
| DB failure | Mongo down at resolve/create/insert | Named non-field refusal; the promise RESOLVES (2.1's gate contract) | `err({ server: … })` |

**Recorded Decisions (2026-12-23 planning; owner approves with this block):**

- **Control shape:** text input per overlay-add-person.png — the PNG renders a typed value, not a dropdown; 2.1's disabled select was the inert placeholder treatment and is replaced.
- **Creation:** typed name resolves-or-creates on save — the handoff has no household-creation surface (no modal, no `/households` route), so type-to-create is the only reading that satisfies "assignable from Add Person".
- **Move surface:** the audited assign/move action ships in 2.2, DB-free tested, awaiting 2.5's profile mount — no designed UI surface exists in 2.2 to hang a move control on; inventing one would violate the frozen handoff and the slot doctrine.
- **Subline placement:** household appends after the frozen status-first copy — prepending would break the handoff's visible "Member · Joined …" copy.

</frozen-after-approval>

## Code Map

- `src/features/people/schemas.ts` — the pattern to extend: `personSchema`/`PersonDocument` (household field + `HouseholdDocument` on the DomainDocument floor); `absentWhenBlank` reuse; copy constants beside the schema ('use server' export rule).
- `src/features/people/repository.ts` — `PEOPLE_INDEXES` shape + the ensure-once WeakMap trio to clone for households (`HOUSEHOLDS_INDEXES`, unique `{assemblyId, nameKey}`); add `{assemblyId, householdId}` to `PEOPLE_INDEXES` for roll grouping.
- `src/features/people/queries.ts` — `personSubline` (:256) gains an optional household segment; `listPeoplePage` (:114) joins household names for the page's distinct ids; `PersonRow.householdName`; `requireScopedAssemblyId` + `client` seam reuse.
- `src/features/people/actions.ts` — `addPersonAction` gate order (session→parse→assembly→duplicates→persist): resolve-or-create slots between parse and persist; new `assignHouseholdAction` (the move surface); `ISSUE_FIELDS` += 'household'.
- `src/features/people/components/add-person-modal.tsx` — household slot (:244-259): disabled select → live text input (`name="household"`); `INPUT_FIELD_KEYS` (:84) += 'household'; FieldError channel.
- `src/features/people/components/directory-table.tsx` — subline render (:105-107) passes `row.householdName`.
- `src/core/repositories.ts` — `CorrectableRepository.updateById` (:131-140, :311-378) IS the audited move mechanism: zero core changes; households absent from `PROTECTED_COLLECTIONS` (:53-60) → correctable by default.
- `src/core/audit.ts` — `mutate()` + the `collection.verb` action-string convention; `tx.bound` noted but NOT needed (two sequential mutate() calls — see Design Notes).
- `design-handoff/screens/overlay-add-person.png` — frozen ground truth: HOUSEHOLD renders as a text input beside PHONE.
- Pins to flip: `add-person-modal.test.tsx:83-90` (inert slot), `:47-59` (labels), `queries.test.ts:219-223` (subline formula).

## Tasks & Acceptance

**Execution:**

- [ ] `src/features/people/schemas.ts` — add `HouseholdDocument` + the optional household field on `personSchema` (trim, blank=absent) + household copy constants — the validation contract mirrors `personSchema`
- [ ] `src/features/people/repository.ts` — households collection trio + `HOUSEHOLDS_INDEXES` (unique `{assemblyId, nameKey}`); `{assemblyId, householdId}` added to `PEOPLE_INDEXES` — roll-ready grouping
- [ ] `src/features/people/queries.ts` — `PersonRow.householdName` + the `listPeoplePage` join; `personSubline` household segment; household lookup by name key — DB-free on the client seam
- [ ] `src/features/people/actions.ts` — resolve-or-create between parse and persist (audited `household.create` on new); `assignHouseholdAction` move surface (`person.household.assign`); named refusals per 2.1's gates
- [ ] `src/features/people/components/add-person-modal.tsx` — live text input per the PNG (`name="household"`, placeholder "No household yet"), error channel, `INPUT_FIELD_KEYS`
- [ ] `src/features/people/components/directory-table.tsx` — subline carries `householdName`
- [ ] `src/features/people/*.test.ts` — flip the three pins above; new DB-free pins: resolve-or-create (new / existing / race), move audit row, subline with/without, the join, the DB refusal — every matrix row covered

**Acceptance Criteria:**

- Given a Household typed at Add Person that does not exist, when saved, then a household row is created audited and the person carries its id; the directory subline shows it (FR-10, UJ-1)
- Given an exact canonical match, when saved, then the existing household is reused with no second row
- Given an existing member, when the assign action runs, then the change commits audited with before/after snapshots (the move AC)
- Given the repo, when the five gates run, then lint/typecheck/unit are green, the dead-URI build exits 0, and e2e stays 10/10 with the crawl unchanged

## Implementation Notes

## Spec Change Log

## Review Triage Log

## Design Notes

- Subline formula: `<Status label> · Joined <Mon YYYY>` + ` · <Household>` when present — appending preserves the handoff's frozen status-first visible copy; UJ-1's disambiguation reads "Member · Joined Mar 2019 · Mensah Family".
- Two sequential `mutate()` calls (household.create, then person.create carrying householdId): mutate audits one entity per call; a failure between them leaves an empty household — harmless (v1 has no deletes; 5.2's roll filters empty groups). `tx.bound`'s multi-collection headroom exists but would break mutate's one-audit-row shape.
- memberIds-array rejected: membership on the person keeps ≤1 structural and moves single-document; an array would demand cross-document updates plus a race surface for zero gain.
- Clear/unassign omitted: not in the AC, and it sidesteps `$set`-cannot-express-removal; 2.5 may own it if the profile design demands.
- Placeholder "No household yet" reuses 2.1's honest slot copy (blank = none).

## Verification

**Commands:**

- `corepack pnpm lint` — expected: 0 errors
- `corepack pnpm typecheck` — expected: 0
- `corepack pnpm test` — expected: all green (390 existing + the new household pins)
- `corepack pnpm build` (dead URI) — expected: exit 0
- `corepack pnpm test:e2e` — expected: 10/10 (crawl unchanged)

**Manual checks:**

- Operator (live Atlas, Assembly seeded): sign in → `/people` → Add Person → type a household → save → the row's subline ends with the household; inspect `auditLogs`: `household.create` + `person.create` rows, actor = the Staff User id, same assemblyId.
- Operator: add a second person with the same household name → no second household row; both sublines match.
- Move: pinned DB-free in the suite; the live move check lands with 2.5's profile mount (2.2 ships no move UI).
