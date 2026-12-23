---
title: 'Add Person and the Member Directory'
type: 'feature'
created: '2026-12-23'
status: 'in-progress'
route: 'dispatch'
review_loop_iteration: 0
baseline_commit: '85d23f380ae2a2eb9d2fa0475961a0231d78eca5'
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The paper register is still the system of record — zero person records exist and no Staff User can add a member or see the directory. Epic 2's register starts with its first domain writes, and those must be audited and Assembly-scoped from day one.

**Approach:** Build the `people` collection as the first domain schema on Story 1.6's `mutate()`/repository factory, with the Add Person modal (the shared UX-DR6 primitive for all ten handoff modals), a warn-not-block duplicate step (`CONFLICT_DUPLICATE`, pre-declared in 1.7 for exactly this), and a server-side paginated `/people` directory per the frozen handoff. Status defaults to Visitor; last-seen renders an honest "—" until Epic 5 attendance data exists.

## Boundaries & Constraints

**Always:** every person write goes through `mutate()` via `createRepository('people')` — force-injected `assemblyId`, domain change + audit row in one transaction; ids stringified at every boundary (AD-13); token-only classes (hex ban; `globals.css` frozen); server actions return `ActionResult` with per-field `FieldErrors` or coded errors; `/people` stays behind the existing guard (proxy matcher untouched — AD-10's crawl auto-covers the new route); one modal primitive (UX-DR6: centered overlay + scrim, closes on Cancel/CTA/outside click) is the only modal mechanism; new records default to `status: visitor`; duplicates warn and never block; the directory is server-side paginated with the "1–N of T" pattern (en dash), joinedAt-descending sort, page size 25 (PRD delegates size); duplicate matching is exact equality — email case-insensitive, phone normalized to digits — against any existing person record in the current Assembly (the scoped repository is the only read surface; handoff vocabulary: "Member" is the user-facing word for a person record).

**Never:** no dead interactive controls — forward-owned handoff elements follow the slot doctrine (OQ-2), never rendered as fiction; no runtime driver imports in feature code (Story 1.6's ban); no modifications to `src/core/**`, `nav.ts` NAV_ITEMS, `proxy.ts`, `vitest.config.ts`, `globals.css`, or `design-handoff/`; no fuzzy search in v1; no client-side pagination; no new env keys; `people` is NOT added to PROTECTED_COLLECTIONS (correctable — status changes arrive with 2.7); no money/giving surfaces (Epic 6).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Happy save | name + optional valid email/phone, no exact match | Persists via `mutate()` — status `visitor`, joinedAt `utcIso()`; `person.create` audit row (actor = Staff User id) commits in the same transaction; directory shows them | N/A |
| Invalid input | missing name, or malformed email/phone when present | Per-field FieldErrors; nothing persists; no transaction opens | `err({ error: fieldErrors })` |
| Exact duplicate | phone/email exactly equals an existing person's | Warn-not-block step names the matched record(s); "Save anyway" persists; both writes audited | Acknowledge flag persists the person |
| No session | action invoked without a valid session | Refused fail-closed; no write | Named refusal; no mutation |
| Assembly unseeded | `/people` loaded before the Assembly seed | `resolveAssemblyContext()` throws `AssemblyError`; the page renders an honest error card naming the seed command (its message already carries the seed hint) | No crash, no fake data |
| Pagination | page N of T | "1–25 of T" range (en dash), prev/next state, joinedAt desc | Out-of-range page → honest empty state, no crash |
| Scale | 5,000 seeded members | First page ≤2s cold; count + page queries index-backed (assemblyId first field of every compound index) | Operator manual check on live Atlas |
| Modal close | Cancel / Save CTA / scrim click | Modal closes — the primitive contract; the e2e trio defers per Recorded Decisions, structural pins ship now | N/A |

## Recorded Decisions

- **Modal-close verification (OQ-1, decided 2026-12-23):** the e2e trio defers to the owner's authenticated-e2e credential-contract decision; this story ships `renderToStaticMarkup` structural pins (scrim/centering/close-affordances exist and are wired) + action-wiring pins. The deferral is appended to `deferred-work.md` at implementation time.
- **Slot doctrine (OQ-2, decided 2026-12-23):** mixed per surface — household = disabled select with tooltip (layout fidelity); tag chips, toolbar, checkboxes, bulk bar, row chevron + row click = omitted until their owning story (2.2–2.8). Full slot table recorded in Design Notes at implementation time.
- **Third status value (OQ-3, decided 2026-12-23):** `inactive` — matches the handoff's visible copy; the PRD treats departed and lapsed as one state. Vocabulary: `visitor` (default), `member`, `inactive`.

</frozen-after-approval>

## Code Map

- `src/core/audit.ts` — `mutate()` the only write path; `MutatePayload`/`MutateStamp`/`MutateTransaction`; `AuditError`.
- `src/core/repositories.ts` — `createRepository`; `people` is unprotected → Correctable surface (`findById`/`insert`/`updateById`); force-injected `_id`/`assemblyId`.
- `src/core/assembly.ts` — `resolveAssemblyContext()` (module-cached, lazy; **2.1 is its first route-side consumer**); `AssemblyContext {assemblyId, code, name, level}`; `AssemblyError`.
- `src/core/domain.ts` — `ActionResult`/`ok`/`err`/`FieldErrors`; `ERROR_CODES` already contains `CONFLICT_DUPLICATE` (totality-pinned list — do not touch).
- `src/core/db.ts` — `getDb`/`getMongoClient`/`OBJECT_ID_PATTERN`/`newObjectId`/`objectIdFromHexString`/`isObjectId` — the only sanctioned runtime driver surface.
- `src/core/time.ts` — `utcIso()` for joinedAt. Money module untouched by this story.
- `src/core/auth/index.ts` + `guard.ts` — `auth`, `STAFF_ROLE`; `PUBLIC_PATHS = ['/login']` frozen; `/people` auto-guarded (fail-closed `requireSession`).
- `src/features/auth/{actions,schemas}.ts` + `components/login-form.tsx` — server-action template: `'use server'`, Zod `safeParse` → first-message-wins FieldErrors mapping, `'use client'` form via `useActionState`, `'code' in error` discrimination. Mirror this split.
- `src/components/ui/` — `button.tsx` (variants primary/gold/secondary/danger, pure `buttonClasses`), `top-nav.tsx`/`kpi-card.tsx` (class-constants pattern; the search pill stays readOnly presence-only — 2.4 owns it), `nav.ts` (`NAV_ITEMS` already lists `/people`; `isActive` supports `/people/:id` — do not modify), `initials.ts` (pure `sessionInitials` — the pattern for person-initial avatars). NO modal/table/pagination/pill component exists — all greenfield.
- `app/(shell)/layout.tsx` — `/people` lands in `(shell)` → guarded, light theme, TopNav automatically. `app/globals.css` — frozen tokens; the only hex home.
- `eslint.config.mjs` — the feature wall auto-discovers `src/features/people`; driver + hex bans apply there.
- `vitest.config.ts` (include `src/**/*.test.{ts,tsx}`) + `playwright.config.ts` + `e2e/auth-crawl.spec.ts` — anonymous-only, zero-DB; the crawl derives the route tree from `app/`, so `/people` is auto-crawled and must stay guarded.
- `src/core/audit.test.ts` (`fakeMongo`) + `src/core/repositories.test.ts` (`fakeWorld`) — the DB-free fake-client seams to mirror for action/query tests.
- `design-handoff/` (READ ONLY) — `screens/overlay-add-person.png` (fields: FIRST+LAST NAME pair, EMAIL full-width, PHONE + HOUSEHOLD side-by-side; TAGS preset chips; Cancel + "Save member" indigo CTA; header "Add person"), `screens/screen-people.png` (header "People" + count + gold "+ Add Person"; columns checkbox/NAME/TAGS/LAST SEEN/chevron; pagination "1–7 of 2,384" en-dash + prev/next; active page indigo-700 pill), `prototype_graph.json` (interactions: "+ Add Person" → open-overlay, `ov-cancel`/`ov-cta` → close-overlay, row×7 → Person Profile, "Email People" → Message All; no entries for household/tags/toolbar — acceptance = every interactions[] entry works), `AGENTS.md` (vocabulary: "Members" in copy; UX-DR3 gold key CTA), `tokens.css` (`--color-gold`, `--color-indigo-700/900`, `--color-ink-900/600/400`, `--color-frost-200`, `--color-line`, `--radius-control/pill/card`, state success/warning/danger).
- `src/migration/seed-assembly.ts` — prerequisite: the operator must have seeded the Assembly (`ASSEMBLY_ID`) before `/people` resolves a context.

## Tasks & Acceptance

**Execution:**

- [x] `src/features/people/schemas.ts` — `personSchema` (Zod): firstName+lastName required, email/phone optional format-validated when present, status enum `visitor`/`member`/`inactive` defaulting to `visitor` (per Recorded Decisions); `PersonDocument` on the `DomainDocument` floor + field-errors type — the validation contract; auth's schemas.ts is the naming template
- [x] `src/features/people/repository.ts` — `createRepository<PersonDocument>('people')` + `PEOPLE_INDEXES` (assemblyId first field of every compound index: the directory page query and the duplicate lookup) + `ensurePeopleIndexes` + audit.ts-style WeakMap once-wrapper — the factory ensures nothing, so the story owns its ensure
- [x] `src/features/people/queries.ts` — paginated directory query (page → people slice + total + range), duplicate lookup (exact email/phone), and pure range/pagination math as testable helpers — DB-free testable; `app/**` imports queries per the README convention
- [x] `src/features/people/actions.ts` — `'use server'` `addPersonAction`: session → actor id, `resolveAssemblyContext()`, Zod parse, duplicate check → `CONFLICT_DUPLICATE` warn-not-block step with an acknowledge flag, persist via the repository (mutate), then `revalidatePath('/people')` — thin action over testable helpers, mirroring features/auth
- [x] `src/components/ui/modal.tsx` — the UX-DR6 primitive: centered overlay + scrim, closes on Cancel/CTA/outside click; `'use client'`; class-constants pattern — all ten handoff modals share it from here
- [x] `src/features/people/components/add-person-modal.tsx` — handoff field layout (first/last pair, email, phone [+ household per OQ-2]), the duplicate warning interstitial, `useActionState` wiring, "Save member" primary CTA — FR-4
- [x] `src/features/people/components/directory-table.tsx` — handoff row pattern (initials avatar, name + subline "Status · Joined <Mon YYYY>", tag-pill slot, last-seen "—"), pagination controls with the en-dash range, prev/next — FR-5 + NFR-P1
- [x] `app/(shell)/people/page.tsx` — server component: `resolveAssemblyContext()` (AssemblyError → honest error card naming the seed command), header ("People" + total count + gold "+ Add Person" CTA mounting the modal), table, pagination; guarded via the existing proxy (no matcher change) — the /people route
- [x] `src/features/people/*.test.ts` + `src/components/ui/modal.test.tsx` — schema validation, duplicate logic (normalization, case-insensitivity), pagination/range math, action wiring pins, modal structural pins via `renderToStaticMarkup` (the repo's no-renderer pattern) — every matrix row unit-tested DB-free with the fake-client seams
- [x] `e2e/` — no additions: the trio defers per the recorded decision (authenticated infra is a separate owner decision); the structural pins above ship in the unit suite

**Acceptance Criteria:**

- Given `/people` is behind the guard, when an anonymous request hits it, then it 3xx-redirects to `/login` (the AD-10 crawl auto-covers the new route; matcher untouched)
- Given a Staff User saves Add Person with a valid name (+ optional valid email/phone) and no exact match, when the action runs, then the person persists through `mutate()` with status `visitor` and joinedAt now, its `person.create` audit row commits in the same transaction, and the directory reflects it (revalidation)
- Given an exact phone/email match against an existing person record, when Save is pressed, then the warn-not-block `CONFLICT_DUPLICATE` step identifies the match and "Save anyway" persists it — both writes audited
- Given the modal primitive, when Cancel, the Save CTA, or the scrim is activated, then the modal closes — the e2e trio defers per the recorded decision; structural pins ship now
- Given the directory, when a page renders, then it is server-side paginated with the "1–N of T" en-dash pattern, joinedAt-descending default sort, and out-of-range pages give an honest empty state
- Given 5,000 seeded members, when the first page loads cold, then it renders in ≤2s (operator manual check; the query shape is unit-pinned DB-free)
- Given the repo, when the five gates run, then lint/typecheck/unit are green, the dead-URI build exits 0, and e2e stays 10/10 with the crawl covering `/people`

## Implementation Notes

- **cacheComponents reshaped the page (Next 16.4.6):** the first `/people` shape — the page body awaiting `searchParams` and resolving the Assembly context — failed the dead-URI build with "uncached or runtime data during prerendering" (Cache Components makes PPR the default: runtime access outside `<Suspense>` blocks prerendering). Restructured to the `(shell)` layout's own `ShellNav` pattern: a thin sync default-export shell + `<Suspense fallback={<DirectoryFallback />}>` around the exported async `PeopleDirectory`, which owns the route's WHOLE runtime surface (searchParams → page, context, directory query). The build now renders `/people` as ◐ Partial Prerender, and "never resolves a context at build" (Verification) holds structurally. `src/people-page.test.ts` pins the shell composition from source (thin default export, boundary + non-empty fallback, searchParams pass-through by direct invocation) and the directory section functionally (mocked resolver/query, real render).
- **The duplicate step is derived, not effect-synced:** `react-hooks/set-state-in-effect` (eslint-config-next 16's React Compiler rule) refuses setState in an effect body, so the interstitial derives from the action result (`CONFLICT_DUPLICATE` + a dismissal flag re-armed in the submit event handler — "Edit details" dismisses the CURRENT answer only). The overlay's single remaining effect is the close-on-success prop call. The acknowledge hidden field mounts only while the interstitial shows (value `'1'`); the action treats its absence as "re-check" — the same contract the Design Notes pin above, without a controlled-input-without-onChange shape.
- **The modal primitive is hook-free by contract** (class-constants pattern), so `modal.test.tsx` pins the close wiring by direct invocation: the scrim's own `onClick` closes only when `target === currentTarget`; a click inside the panel never closes. The a11y contract (`role="dialog"` + `aria-modal="true"` + header as accessible name) is markup-pinned via `renderToStaticMarkup`.

## Spec Change Log

## Review Triage Log

## Design Notes

- Duplicate interstitial (undesigned in the handoff — UX-DR12's named design-pass surfaces do not include 2.1, and FR-4 fixes the behavior): inside the modal, a warning-toned step (state warning tokens) naming the matched record(s) — name, status, and the matched contact — with "Save anyway" (primary) and "Edit details" (back to the form). The acknowledge flag travels as a hidden form field; the action re-checks only when the flag is absent.
- Subline formula: `<Status label> · Joined <Mon YYYY>` from the record (honest; "First seen"/"last seen" data arrives with Epic 5 — last-seen renders "—" per the AC). Sort default joinedAt desc (newest first — the register shows fresh entrants immediately; 2.4 owns sort/filter expansion). Page size 25 (PRD: "real page size is an architecture choice"; the handoff's 7-row mock is not binding).
- Avatar: initials circle from the person's name (pure helper mirroring `initials.ts`); pills: the slot renders empty until 2.3 (no fictional chips).
- Empty state (undesigned in the handoff): token-consistent muted card (ink-600 on card, `rounded-card`) — "No people yet" with an Add Person invitation; out-of-range pages reuse it with page-honest wording.
- Modal a11y contract: `role="dialog"` + `aria-modal="true"` + the header as its accessible name — pinned in the structural tests alongside the close trio.
- Header count ("2,384") renders through a pure thousands-separator helper — `.toLocaleString()`/`Intl.NumberFormat` are lint-banned in every non-test source file (the 1.7 locale ban is syntactic and repo-wide).
- Slot table (per the recorded slot-doctrine decision, filled at implementation time):

  | Element (handoff surface) | Owning story | Treatment |
  |---------------------------|--------------|-----------|
  | HOUSEHOLD select (overlay) | 2.2 Households | Disabled slot + tooltip "Households arrive with Story 2.2" (layout fidelity; inert, never fictional) |
  | TAGS preset chips (overlay) | 2.3 Tags | Omitted (a rendered-but-dead chip set would be fiction) |
  | TAGS column (directory) | 2.3 Tags | Column header renders; cells empty (`data-tags-slot`) until pills exist |
  | Checkbox column + bulk bar | 2.8 Bulk bar | Omitted |
  | Row chevron + row click → profile | 2.5 Profile | Omitted (a row here is plain data, never a dead link) |
  | Filter toolbar / search field | 2.4 Filters & search | Omitted |
  | Numbered page pills + active-page pill | 2.4 Result counts | Omitted — 2.1 pins the en-dash range + prev/next only |
  | Last-seen value | Epic 5 (attendance) | Renders "—" (honest per the AC; no faked data) |

## Verification

**Commands:**

- `corepack pnpm lint` — expected: 0 errors
- `corepack pnpm typecheck` — expected: 0
- `corepack pnpm test` — expected: all green (existing 297 + the new people/schema/duplicate/pagination/modal pins)
- `corepack pnpm build` (dead URI) — expected: exit 0 (no boot-time DB; `/people` never resolves a context at build)
- `corepack pnpm test:e2e` — expected: 10/10 (auth-crawl now derives and guards `/people`)

**Manual checks:**

- Operator (live Atlas, Assembly seeded): sign in → `/people` → Add Person → save a valid person → the directory shows them; inspect `auditLogs`: one `person.create` row, actor = the Staff User id, entity.collection `people`, entity.assemblyId = the seeded Assembly id.
- Operator: add a person whose phone exactly matches the first person's → the warn-not-block step appears; "Save anyway" persists; both rows audited.
- Operator (scale): seed ~5,000 test members (one-off import), load `/people` cold → first page ≤2s; page through to the last → the range pattern stays honest ("4,976–5,000 of 5,000").
- Modal-close trio: deferred per the recorded decision — structural pins run in the unit suite; the e2e trio awaits the authenticated-infra decision.
