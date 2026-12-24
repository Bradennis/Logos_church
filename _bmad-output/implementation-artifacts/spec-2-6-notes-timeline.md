---
title: 'Notes timeline'
type: 'feature'
created: '12-24-2026'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
context: []
baseline_commit: '79c8f90cbeca4228d3e411a918d06d6505db7eec'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** the profile's Notebook section is 2.5's honest-empty placeholder with a disabled `+ New note` slot — pastoral memory lives on paper, so "what did we tell Grace?" has no shared, attributed answer; FR-9 and the story AC demand a timestamped, attributed, newest-first, append-only notes timeline whose storage can hold a system actor today (Epic 7's logCall and Epic 5's walk-ins write system notes later).

**Approach:** a notes aggregate INSIDE `features/people` (epic-2-context.md:36 — no new feature area): an append-only `notesCollection` riding the factory's protected overload (insert/findById only — structural append-only), ONE Assembly-scoped timeline read (`{assemblyId, personId}` sorted `createdAt:-1`), ONE audited `addNoteAction` stamped `note.create` with the author name denormalized from the session (no users read surface exists), the PNG-shaped timeline render (bold author line, right-aligned UTC time, body, gold accent on the newest entry), and a live `+ New note` trigger opening a composer on the shared UX-DR6 primitive (the repo's first textarea).

## Boundaries & Constraints

**Always:**
- Every read is Assembly-scoped in-query; a malformed personId yields an EMPTY timeline, never a throw (the profile's honest not-found card owns person-level failure).
- One audited write: `mutate()` insert stamped `note.create`; the author is denormalized at write (`authorKind` / `authorName` / `authorId?`); the system-actor marker exists in storage TODAY with a visibly distinct render branch pinned now — its write path arrives via logCall (7.8) / walk-ins (E5).
- Append-only is structural: notes ride the factory's protected overload (`PROTECTED_COLLECTIONS`, repositories.ts:53-60 — insert/findById only); no edit or delete affordance exists in UI or schema.
- Zone wall: the composer receives serializable props only; the timeline is a server component; no cross-feature imports (7.8's logCall reaches notes through `core/ports/`, AD-16 — never by importing people).
- Tokens only; zero-JS interactions beyond the shared modal primitive's client seam; timestamps persist UTC (`utcIso`), ids stringify at the boundary (AD-13).
- `revalidatePath('/people/<id>')` sits OUTSIDE the DB guard; the action's promise never rejects — named refusals ride field keys or the named non-field arms (ERROR_CODES totality untouched).
- DB-free tests through the fake-client seam (the fakes are TAUGHT the notes collection before any pin); the live path is operator manual checks.

**Never:**
- No edit/delete/update surface anywhere — not in the schema, not in the UI (deletion is OQ-5, out of v1); the notes repository's frozen shape IS the guarantee.
- No new core time primitive (epic-2-context.md:39): a feature-local hand-rolled UTC formatter following `formatJoinedMonYear`'s precedent; `Intl`/`toLocaleString` stay lint-banned.
- No subject/title field on a note (the PRD glossary defines a Note as free text, prd.md:102; FR-9/AC require author + time only) — the PNG's subject prefix is a recorded omission; the bold line carries the author.
- No notes pagination in v1 (the handoff designs none; a person's notes are few) — render all, newest-first.
- No users read surface invented to resolve author names later; no touching frozen pins: the `PROTECTED_COLLECTIONS` enumeration and its core test, the modal primitive, `ERROR_CODES` totality, the `'Nothing recorded yet'` copy (kept as the zero-notes state), and no story numbers in user-facing text.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Compose save | valid body on /people/:id | note appears at the timeline top (newest-first) with bold author name + time; ONE `note.create` audit row (before null, after carries author + body + createdAt); `/people/<id>` revalidates; composer closes | empty/over-cap body → field error on `body`; missing session → named refusal; missing/malformed person → PERSON_NOT_FOUND_REFUSAL; DB failure → named refusal, never rejects |
| Timeline load | person with notes | entries newest-first (`createdAt` desc); newest entry carries the gold left accent, older ones the line accent; each entry: bold author line, right-aligned time, body below | zero notes → "Nothing recorded yet"; malformed personId → empty timeline, no 500 |
| System-actor storage | a note doc with `authorKind: 'system'` | renders visibly system-styled (fixed System label, distinct token treatment), time + body as a staff note | (write path arrives 7.8; storage shape + render branch pinned now) |
| Append-only | any edit/delete attempt | structurally impossible: the notes repository exposes findById + insert only (frozen); no affordance exists in the UI | the factory's protected overload refuses (core test pins the enumeration) |
| Composer open | `+ New note` click | shared-primitive modal (centered, scrim, close trio), its OWN titleId (2.5's enforced dialog disambiguation), a textarea, pending-state Save CTA | refusal channels: field errors per input, everything else form-level |
| Directory untouched | /people | notes never surface in the directory (profile-only); `/people` is NOT revalidated by the note write | N/A |

</frozen-after-approval>

## Code Map

- `src/core/repositories.ts:53-60` — `PROTECTED_COLLECTIONS` ALREADY enumerates `'notes'` (C-10 gap fill, pinned by repositories.test.ts:154-165); `:235-256` the protected overload ALWAYS yields the frozen append-only ScopedRepository (findById + insert, :102-122); `:278-306` insert audit shape (before null, after snapshot, assemblyId/_id force-injected). Reuse as-is — ZERO factory change.
- `src/features/people/repository.ts:44-57,93-111` — index-spec pattern (assemblyId-first compound, named) + the WeakMap ensure-once pattern — clone for `NOTES_INDEXES` `{assemblyId:1, personId:1, createdAt:-1}` named `assembly_personId_createdAt_desc` + `notesCollection` + `ensureNotesIndexesOnce` + `notesRepository()`; ensure NEVER inside mutate() (DDL-illegal-in-transaction, audit.ts:8-10).
- `src/features/people/schemas.ts:237-242` — the named-refusal copy-constants pattern (`ADD_NOTE_SESSION_REFUSAL` joins it); `PERSON_NOT_FOUND_REFUSAL` (2.5) is reused for the action's person gate; `normalizeTagIdInputs`'s shape-gate precedent for the body schema.
- `src/features/people/queries.ts:595-709` — `formatJoinedMonYear` + MONTH_NAMES: the feature-local UTC formatter precedent (core has NO display formatter — 1.7 owns only todayAccra/startOfWeekAccra/utcIso, core/time.ts); `:624-649` the collection-find + sort-chain pattern; client seam `PeopleQueryOptions`.
- `src/features/people/actions.ts:374-460` — 2.5's gate spine is the clone template (session fail-closed → shape gate → AssemblyError arm → guarded block → named refusals → revalidate outside the guard); `repository.insert(context, actor, action, doc)` rides the person.create precedent (:293); `'note.create'` is NEW audit vocabulary (the 9 existing strings confirmed; validateAction demands only a non-empty string, audit.ts:365-375).
- `src/features/people/components/add-tag-overlay.tsx:204-243` — the live-trigger pattern (open state + exported titleId constant + conditional mount); `add-person-modal.tsx:171,98-105,128-148,193-198` — useActionState / INPUT_FIELD_KEYS / derive-view / close-on-success; NO textarea exists anywhere in src/ — 2.6 introduces the first.
- `app/(shell)/people/[id]/page.tsx:212-226` — the Notebook section + disabled `+ New note` slot (comment :80-84 marks the replacement point); `:174-177` the Promise.all gains the notes read; `'Nothing recorded yet'` (:78) stays the zero-notes copy.
- `src/features/people/actions.test.ts:105-282` — fakeWorld needs an explicit `notes` branch (default falls through to the people fake); the audit capture + session mock (:309) ride as-is; `queries.test.ts:162-414` — fakePeopleWorld's collection routing (:397-399) needs a notes branch (else notes reads silently hit the people fake); throw-on-unhandled-key discipline kept.
- `src/people-profile-page.test.ts:49-87,258-281` — the mock holder (extend the `@/features/people/queries` mock with the notes read) and the two pins to flip: honest-empty ×4 survives as the zero-notes state; the disabled-button pin becomes the live-trigger pin. e2e has ZERO notes pins (baseline 10/10 unchanged).

## Tasks & Acceptance

**Execution:**

- [ ] `src/features/people/repository.ts` — NOTES_INDEXES + notesCollection + ensureNotesIndexesOnce + notesRepository()
- [ ] `src/features/people/schemas.ts` — note body schema (required, trimmed, ≤2000 chars) + the author shape (authorKind union / authorName / authorId?) + ADD_NOTE_SESSION_REFUSAL + note copy constants
- [ ] `src/features/people/queries.ts` — NoteView + listNotesForPerson (scoped find, createdAt:-1, ensure-once, malformed → []) + pure formatNoteTime (UTC; <24h → "Xm/Xh ago", else "Mon D")
- [ ] `src/features/people/queries.test.ts` — teach the fakes the notes collection (find honors sort; honest-throw discipline kept); pin newest-first order, the scoped filter keys, malformed → [], formatNoteTime boundaries
- [ ] `src/features/people/actions.ts` — addNoteAction(personId, body): gate-spine clone; author denormalized (name ?? email ?? 'Staff user'); insert stamped note.create; revalidate /people/<id> outside the guard
- [ ] `src/features/people/actions.test.ts` — notes fake branch + pins: the note.create audit row (before null; after carries author + body + createdAt), body field errors, session/assembly/server/not-found refusals, never rejects
- [ ] `src/features/people/components/notes-timeline.tsx` — server component: entries (bold author line; system-styled branch; right time; body; newest gold accent / older line accent) + the zero-notes honest copy, all props-driven
- [ ] `src/features/people/components/add-note-modal.tsx` — live `+ New note` trigger (full-width primary per PNG) + composer modal on the shared primitive (textarea, own titleId, derive-view, close-on-success, pending CTA)
- [ ] `src/features/people/components/add-note-modal.test.tsx` — render pins: dialog semantics + threaded titleId, textarea field name, pending CTA, refusal channels
- [ ] `app/(shell)/people/[id]/page.tsx` — Promise.all += listNotesForPerson; Notebook section → timeline + live trigger; disabled slot replaced (comment updated, honest copy kept)
- [ ] `src/people-profile-page.test.ts` — timeline pins: order, author + time render, the system-styled branch via a fake system note, zero-notes copy survives, live trigger replaces the disabled pin

**Acceptance Criteria:**

- Given + New note saved on /people/:id, when the write commits, then the note appears at the timeline top newest-first with the author Staff User name + time, through mutate() as a note.create audit row (epics.md:428-430)
- Given any person's notes, then no edit or delete affordance exists and the notes repository structurally exposes findById + insert only (epics.md:431; FR-9 append-only)
- Given a note doc carrying a system actor marker, when rendered, then it is visibly system-styled — storage supports the actor today; the write path arrives via logCall (7.8) (epics.md:432)
- Given zero notes or a malformed person id, when loaded, then the section renders "Nothing recorded yet" / an empty timeline honestly — no 500
- Given the five gates one at a time, then lint/typecheck/unit/build are green and e2e stays 10/10

## Implementation Notes

## Spec Change Log

## Review Triage Log

| # | Layer | Finding | Verdict | Evidence → Route |
|---|-------|---------|---------|------------------|
| 1 | BH | Multi-line note bodies lose their line breaks (no whitespace handling on the timeline body) | medium | Verified: BODY_CLASS (notes-timeline.tsx:35) has no whitespace utility and the body renders in a plain `<p>` (:70) — the composer's rows=5 textarea invites multi-line input the renderer collapses; every structured note (lists, paragraphs) loses its shape. → PATCH: add `whitespace-pre-wrap` + a multi-line render pin. |
| 2 | BH | The "staff user" gate is not actually a role gate | false | Refuted: AD-9 makes it unreachable — `role` is `defaultValue: 'staff'`, `input: false` (never client-settable, core/auth/index.ts:50-61), `/sign-up/email` sits in `disabledPaths` (:68-73), and the HTTP handler is permanently unmounted (:82-89). The only account-creation surface is the in-process staff seed → every valid session IS a staff session; a role check would guard a user type v1 cannot produce (RBAC is OQ-1's future). |
| 3 | BH | A notes-read failure 500s the whole profile for a valid person | medium | Mechanism verified: `ensureNotesIndexesOnce` propagates its rejection to the awaiting caller (repository.ts:219-230 — "the awaiting caller still receives the rejection"), the page's `Promise.all` has no per-leg catch (page.tsx:132-136), and the resolver catch rethrows everything but AssemblyError (:124). But the shape is identical to every read leg repo-wide and the 2.5 defer entry already names this exact page ("unguarded Promise.all") as pre-existing precedent. → DEFER, grouped with EC-1. |
| 4 | BH | addNoteAction's bare catch conflates DB failures with code bugs and logs nothing | medium | Verified: actions.ts:572-590 wraps ensure+findById+ensureNotes+insert in a blanket catch resolving the same named refusal; no breadcrumb. But all 8 sibling domain actions carry the identical shape (grep: console.* only in seeds, guard.ts, the auth action) and the 2.5 defer entry cites "identical blanket catch" as precedent; the operator-safe breadcrumb precedent exists (features/auth/actions.ts:89-96 — JSON level/event/route/kind, never credentials). → DEFER: instance entry; the fix belongs to the repo-wide error-propagation pass, not a one-action divergence. |
| 5 | BH | deriveAddNoteView silently swallows code-shaped failures | false | Refuted: AddNoteResult's refusal vocabulary is field-keyed only — session/body/server/assembly (actions.ts:531-589) — and no path emits a `code` key (notes have no unique index and no capacity; ERROR_CODES totality is CONFLICT_DUPLICATE/CAPACITY_SOFT, core/domain.ts:79-121, neither applicable). The `!('code' in failure)` guard is verbatim add-person-modal.tsx:138 defensive symmetry, where :134 needs it for a code this action cannot emit. Every reachable failure rides a visible channel. |
| 6 | BH | No deterministic tie-break for same-millisecond notes | false | Refuted: v1's ONLY writer is addNoteAction over an HTTP round-trip (createdAt = utcIso() at insert, ms precision); no batch/system writer exists until 7.8's logCall port. Same-millisecond notes for one person are not producible by any current path — the nondeterminism is latent and the tie-break rides with 7.8 when it demonstrates batch state. |
| 7 | BH | "Mon D" without a year is ambiguous across year boundaries | low | The recorded decision explicitly owns the format (spec Design Notes: "no year in v1 — the PNG shows none"); at launch-scale operation every note shares the current year, so the ambiguity is not an everyday-use meeting in v1's operating window; the fix (conditional year branch + formatter-pin rewrite) adds branches and re-decides a settled design choice. → REJECT (low rule: fix is more than a direct correction). |
| 8 | BH | The append-only guarantee rests on core code not in this diff | false | Refuted by the baseline itself: PROTECTED_COLLECTIONS enumerates `'notes'` (core/repositories.ts:53-60, direct-read verified this triage; C-10 comment records the gap fill), pinned by the core test (repositories.test.ts:154-165); the protected overload hands back the frozen ScopedRepository (findById + insert only, no update/delete at type or runtime). Zero factory change was the spec's intent — the diff correctly does not touch it. |
| 9 | BH | The spec artifact diff records none of the decisions the code claims | false | Refuted: all nine Recorded Decisions were committed at the baseline itself (79c8f90 — the approval commit; spec:95-103 direct-read verified), so the diff-since-baseline correctly shows frontmatter-only churn. The reviewer saw the diff but not the baseline; every decision the code cites (body cap, no-pagination, author-not-subject, composer-on-primitive, revalidate-scope) is present verbatim in the committed spec. |
| 10 | BH | The 2000-char cap is enforced only server-side (no maxLength/counter) | low | Verified (textarea, add-note-modal.tsx:136-144, no maxLength) but the recorded decision owns the channel — the cap "rides the body field-error channel" (spec:102); a >2000-char note is not an everyday pastoral entry; and maxLength would SILENTLY truncate pasted content — strictly worse than the honest error that tells the user exactly what happened. → REJECT (low rule). |
| 11 | BH | Cancel button relies on the shared Button's default type | false | Refuted: Button FORCES `type = 'button'` as its default prop (button.tsx:27,33) — Cancel (add-note-modal.tsx:161) cannot submit; SaveCta passes `type="submit"` explicitly (:85). The described outcome (Cancel closes AND submits) is impossible. |
| 12 | BH | The live trigger lost its accessible-name coverage | false | Refuted: the trigger's accessible name is its text content ("+ New note", TRIGGER_LABEL) — announced correctly by every screen reader; the removed slot's aria-label/title carried the DISABLED REASON (NOTE_DISABLED_REASON), which no longer exists because the button is live; the mounted dialog carries role/aria-modal/aria-labelledby via its own titleId. aria-haspopup is an optional ARIA enhancement, not a defect. |
| 13 | BH | Empty-state copy is duplicated, not shared | low | Verified (EMPTY_NOTES_COPY notes-timeline.tsx:22 + HONEST_EMPTY_COPY page.tsx:84, both 'Nothing recorded yet') but divergence is test-caught: the page pins assert the literal string with occurrence counts through the real component render — a copy change fails them; users never meet it; the fix (constant move + app↔feature import rewiring for one string) is more than a direct correction and inverts the app→feature dependency. → REJECT (low rule). |
| 14 | BH | Test coverage gaps: foreign-assembly action pin, memoization pin, StoredNote duplication | low | (a) Foreign action pin: refuted by composition — the factory's scoped findById is foreign-pinned → null (queries.test.ts:1455), the null→named-refusal wiring is pinned missing+malformed (actions.test.ts:1239-1244), and read-side foreign/other-person exclusion is pinned (queries.test.ts:1645, :1712); the action delegates existence to the factory, so a dedicated seed re-tests the factory through the action. (b) Memoization: TRUE — the notes ensure is pinned single-read (:1715-1730) with no cross-read churn twin like the households one (:1239-1265, whose comment names the exact regression: per-read createIndexes churn vs the M0 ops budget); deleting the notes WeakMap would ship green. (c) Fixture duplication: cosmetic, no named harm. → PATCH (b): clone the household churn twin for notes. |
| 15 | BH | Unbounded timeline render | low | The outcome requires a scale the frozen intent designs out — the Never block: "No notes pagination in v1 (the handoff designs none; a person's notes are few) — render all, newest-first." The row-volume concern is real only when system writers (7.8/E5) start producing rows automatically — it travels with that story's demonstrated state. → REJECT (out of scope: the intent itself excludes it). |
| 16 | EC | Notes DDL/find rejection 500s the profile for a valid person; proposed guard `.catch(() => [])` | medium | Verified like BH-3 (same mechanism, same citations): ensure propagates rejection, the Promise.all is unguarded, the resolver rethrows non-AssemblyError. Shares the root cause with BH-3 → grouped. The proposed fix is recorded as a LYING fix: `.catch(() => [])` would render the frozen honest-empty copy ("Nothing recorded yet") for a FAILED read — the future pass needs section-level honest error cards (or error.tsx), settled repo-wide at once. → DEFER with BH-3. |
| 17 | VG | The composer's save chain (form → action → close) and the trigger's personId wiring are exercised by no test | medium | Pre-verified by the layer (trusted as filed), three mutation demos: body-key drift from the textarea's name ships every production save failing with all 606 green; a close-on-success regression ships the I/O matrix's "composer closes" unmet; a wrong-personId trigger ships notes PERMANENTLY on the wrong member (append-only, no delete in v1). The structural source-text pin (people-profile-page.test.ts:473) is satisfied by the tag overlay's identical string (page.tsx:182 and :225 alike). Filed disposition defer, concurred: the repo has no execution path (no renderer/jsdom/testing-library; e2e anonymous-only by its zero-DB design) and the spec deliberately assigns the live path to operator manual checks. → DEFER: the owner's authenticated-e2e credential-contract decision (gates the 1.3/1.4/1.5/1.7/2.1 defers); the 2.1 modal-close-triad entry is the direct precedent; interim verification = the spec's manual checks. |

Triage summary (12-24-2026): 17 findings (BH 15 · EC 1 · VG 1) — 7 false · 4 rejected (3 by the low rule, 1 out-of-scope by frozen intent) · 2 patch entries routed to ONE implementer re-engagement (findings 1, 14b) · 3 defer entries appended to deferred-work.md (3+16 grouped, 4, 17) · no intent_gap/bad_spec → no loopback; review_loop_iteration stays 0.

## Design Notes

- **Recorded Decision — notes live in features/people:** epic-2-context.md:36 assigns the notes aggregate (and the future logCall port impl) to features/people; no new feature area or eslint zone; cross-feature reach goes through core/ports (AD-16) so 7.8 never imports people.
- **Recorded Decision — author denormalized at write:** no users read surface exists (sweep §2) and the session carries name + email today, so the note doc carries authorKind/authorName/authorId? at write (the audit after-snapshot carries it for free). The system arm: authorKind 'system' renders a fixed System label — the audit Actor guard (audit.ts:100-113) refuses undeclared system: prefixes, so future system writers carry the marker on the NOTE doc while the audit actor stays the triggering staff id (7.8's problem; epic-2-context.md:29,56 requires storage to support the actor TODAY).
- **Recorded Decision — no subject/title field:** the PRD glossary defines a Note as free text (prd.md:102) and FR-9/AC require author + time only; the PNG's "Pastoral note — Pastor Awuah" bold line is a recorded omission — the entry keeps the PNG's structure (bold line + right time + body + left accent) with the bold line carrying the author.
- **Recorded Decision — timeline time format:** feature-local hand-rolled UTC formatter (formatJoinedMonYear precedent; core owns no display formatter — 1.7; epic-2-context.md:39 bars new core primitives; Intl/toLocaleString banned): <24h → "Xm/Xh ago", else "Mon D" per the PNG's mixed display; no year in v1 (the PNG shows none).
- **Recorded Decision — no pagination:** the handoff designs none and a person's notes are few; render all newest-first (createdAt desc on UTC iso strings — the joinedAt doctrine).
- **Recorded Decision — composer on the shared primitive:** no New Note overlay PNG exists and prototype_graph's + New note dest is "Overlay — New Follow-Up" (a prototype quirk — its fields are follow-up fields, not note fields); the AC owns the behavior and the UX-DR6 primitive owns the appearance (close trio); the repo's first textarea; its own titleId per 2.5's enforced dialog disambiguation (two dialogs can coexist on the profile).
- **Recorded Decision — append-only is structural:** the factory's PROTECTED_COLLECTIONS overload (insert/findById only, frozen) IS the guarantee plus absence-of-affordance; no schema-level immutability machinery invented.
- **Recorded Decision — body cap 2000 chars:** unbounded free text is an abuse vector; the cap mirrors tagIds' 50 precedent and rides the body field-error channel.
- **Recorded Decision — revalidate /people/<id> only:** notes are a profile-only surface; the directory never shows them.

## Verification

**Commands:**
- `corepack pnpm lint` -- expected: 0 errors, 0 warnings (hex ban + zones intact)
- `corepack pnpm typecheck` -- expected: 0 errors
- `corepack pnpm test` -- expected: all green including the new notes query/action/timeline/composer pins
- `corepack pnpm build` -- expected: exit 0, /people/[id] ◐ PPR unchanged
- `corepack pnpm test:e2e` -- expected: 10/10 (zero notes pins in e2e; baseline unchanged)

**Manual checks (live path, operator):**
- Sign in → a seeded profile: + New note → compose → Save → the note appears at the top with your name + time; reload persists it; a second note lands ABOVE the first (newest-first)
- Scan the timeline: NO edit/delete control anywhere; the newest entry carries the gold accent, older ones the line accent
- /people is unaffected by the note write (no directory surface, no extra churn)
