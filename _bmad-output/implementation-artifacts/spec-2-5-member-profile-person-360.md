---
title: 'Member profile — person 360'
type: 'feature'
created: '12-24-2026'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
context: []
baseline_commit: 'adebc3933d7ef526a674d1f8b82bf12c40bd1313'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** /people rows dead-end — there is no screen that shows one member's full picture, so a desk question ("what do we know about Grace?") means scrolling the register or paper; the handoff specifies a person-360 profile at /people/:id with a header card, tags, groups, notes, giving and attendance sections.

**Approach:** a new /people/:id route (thin Suspense shell + boundary component, the people-page pattern) reading ONE Assembly-scoped person document: header card (initials avatar, "<Status> since <Mon YYYY>" subline, tag pills, household-mate chips, membership % placeholder 0 per the AC, gold Tag Person CTA), then stacked sections — Tags live with an Add-tag overlay, Groups/Contributions/Attendance/Notebook honest-empty — and "< People" restoring the prior directory href via a validated `?back=` param that /people row links now carry.

## Boundaries & Constraints

**Always:**
- Every read is Assembly-scoped in-query (requireScopedAssemblyId first); a malformed, missing or foreign-Assembly id renders the honest role="alert" not-found card (the AssemblyError-card doctrine) — never a 500, never notFound() (no precedent in the repo).
- One audited write for tag changes: mutate() updateById stamped `person.tag.assign`; refusals named; revalidatePath OUTSIDE the DB guard (people/actions.ts:298-300 doctrine), revalidating both `/people` and `/people/<id>`.
- Zone wall: tag chrome and vocabulary travel as props from the app layer (buildTagJoin + tagChipSelectedClassName precedents); profile components import no features/tags.
- Tokens only — no new hex; zero-JS interactions (links, the 2.3 modal-overlay pattern); no client-side data fetching.
- The `back` param is validated to a /people-prefixed relative href only (open-redirect guard); anything else falls back to `/people`.
- DB-free tests through the fake-client seam; the live path is operator manual checks.

**Never:**
- No membership-% formula, and no groups/contributions/attendance/notes data model — Epics 3/5/6 and Story 2.6 own that exactness; sections render honest-empty, and membership % renders the AC's placeholder 0 until 2.7.
- No Edit or Text▾ affordances (no story owns them; dead-button ban); + New note renders disabled-with-tooltip until 2.6 wires it.
- No invented relationship/age suffixes on household chips, no Address row, no tab strip (handoff PNG surfaces with no data source or no interaction in prototype_graph.json — Recorded Decisions).
- No touching frozen pins: NAV_ITEMS/8-label nav pins, `data-tags-slot`, thin-Suspense + searchParams-identity pins, `bg-search-pill`, or ERROR_CODES totality (core/domain.ts:79-121 — refusals ride field keys, never new codes).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Row click | /people row while filtered (`q=osa&page=2`) | row anchor → `/people/<id>?back=<encoded directory href>`; name cell + stretched-link chevron make the whole row the target | N/A |
| Profile load | valid id, seeded person | header card: initials avatar, "<Status label> since <Mon YYYY>", phone/email rows when present, live tag pills, household-mate chips (name-only), membership 0%; Groups/Contributions/Attendance/Notebook sections honest-empty | N/A |
| Back link | profile opened with `?back=/people?q=osa&page=2` | "< People" href is that directory href verbatim (filters + page intact) | `back` not /people-prefixed (crafted) → falls back to `/people` |
| Not found | malformed id, or id of another Assembly | honest role="alert" card ("No member matches this link") + ‹ People; no 500, no notFound() | named honest card |
| Add tag save | overlay chips toggle +Youth / −Choir, then save | tagIds REPLACED via `person.tag.assign` audit row; directory pills + tag counts update after revalidate; overlay closes on success | person not found → named refusal; DB failure → named refusal, promise never rejects |
| No tag vocabulary | zero live tags at render | no dead Add-tag affordance (button omitted; the PNG's two triggers appear only with a vocabulary) | N/A |

</frozen-after-approval>

## Code Map

- `app/(shell)/people/page.tsx` — the clone template: thin Suspense default export :183-189, AssemblyError honest card :103-117, Promise.all reads :122-125; `await searchParams` is the dynamic boundary the dead-URI build accepts (no connection() needed — the [id] page's `await params` is the same shape; connection() is the recorded fallback if the build trips).
- `app/(shell)/people/[id]/page.tsx` — greenfield route; the anonymous crawl derives `/people/sample` from it and asserts 3xx (e2e/auth-crawl.spec.ts:42-44, :85-98) — zero crawl changes; the (shell) layout mounts it automatically.
- `src/features/people/components/directory-table.tsx` — plain `<tr>` rows :148-189 with the reserved chevron slot :13-14; avatar chrome :41-43; `next/link` already imported :24; rows carry `row.id`.
- `src/features/people/queries.ts` — requireScopedAssemblyId :309-317; householdNamesById :343-365 (a one-doc array works); toRow :319-333; PersonRow :61-83; buildDirectoryHref :260-272 (the row href base); personInitials :620; formatJoinedMonYear :595; client seam :109-113. NO single-person read exists — greenfield.
- `src/features/people/repository.ts:44-57,79` — findById rides the `_id` primary key (factory core/repositories.ts:263-276, filter `{_id, assemblyId}` — wrong Assembly is a plain not-found).
- `src/features/people/actions.ts` — save path :274-294 (normalizeTagIdInputs + insert), assignHouseholdAction :326-367 is the write-spine clone (session fail-closed, zod, AssemblyError arm, guarded DB → named refusal, revalidate), revalidate doctrine :298-300.
- `src/features/people/schemas.ts` — PERSON_STATUSES/LABELS :31-44; normalizeTagIdInputs :124-139; copy constants live here (PERSON_NOT_FOUND_REFUSAL joins TAG_NOT_FOUND_REFUSAL's 2.3 pattern).
- `src/features/tags/queries.ts:153-164` — listTagSummaries (live-only, nameKey-ascending); `src/features/tags/components/tag-styles.ts:57-59` — tagChipSelectedClassName; `src/features/people/components/add-person-modal.tsx` — chips pattern :336-354 (sr-only checkbox + peer-focus-visible ring), the TAG_CHIP_BASE_CLASS duplication NOTE :56-57, derive-view pattern :128-148, close-on-success :193-198; `src/components/ui/modal.tsx:36-70` — the overlay primitive.
- `src/features/people/queries.test.ts:145-340` — fakePeopleWorld: the people fake has NO findOne (:250-311) and THROWS on unhandled keys (:180-188) — teaching it findOne is mandatory; households' findOne pattern :339-340; `actions.test.ts:100-250` — the write-fake with audit capture to clone.
- `src/people-page.test.ts:129-133,34-79,370-395` — the render/mock harness and identity+source pins to clone for the profile page test, which must sit at `src/` root (vitest globs `src/**`).

## Tasks & Acceptance

**Execution:**

- [ ] `src/features/people/queries.ts` — `getPersonProfile(ctx, personId, options)` (scoped findOne via requireScopedAssemblyId + factory findById shape; malformed/foreign → null; household join + household-mates-excluding-self name-only chips) + `peopleBackHref(back)` pure validator + export the row/householdMates view shapes
- [ ] `src/features/people/queries.test.ts` — teach the people fake findOne (honest throw discipline kept); pin scoped read, null on foreign/malformed, mates-exclude-self, name-only chips
- [ ] `src/features/people/schemas.ts` + `src/features/people/actions.ts` — `assignPersonTagsAction(personId, tagIds)`: normalizeTagIdInputs, `person.tag.assign` audit stamp via updateById, PERSON_NOT_FOUND_REFUSAL named refusal, revalidate `/people` + `/people/<id>` outside the guard
- [ ] `src/features/people/actions.test.ts` — clone the write-fake: audit stamp + before/after snapshots, not-found refusal, DB-failure named refusal (never rejects), revalidate placement
- [ ] `src/features/people/components/directory-table.tsx` — row anchor on the name cell with the stretched-link chevron (zero JS), href `/people/<id>?back=<encoded directoryHref>` from a new `directoryHref` prop
- [ ] `src/people-page.test.ts` — pin row hrefs carry id + encoded back; pagination/toolbar pins untouched
- [ ] `src/features/people/components/profile-header.tsx` + `add-tag-overlay.tsx` — header card (avatar, subline, pills, household chips, membership 0%, Tag Person CTA) and the overlay (chips pre-selected from current tags, vocabulary-empty omission, close-on-success); tag chrome/labels ride as props
- [ ] `app/(shell)/people/[id]/page.tsx` — boundary component: scoped read → honest not-found card OR header + stacked sections (Tags live+count, Groups/Contributions/Attendance/Notebook honest-empty with the AC's "nothing recorded yet", disabled-with-tooltip + New note); thin Suspense default export
- [ ] `src/people-profile-page.test.ts` — clone the people-page harness: header fields, honest-empty copy, back-href verbatim + crafted-back fallback, not-found card, overlay chips reflect current tags
- [ ] `src/features/people/components/add-tag-overlay.test.tsx` — render pins: pre-selected chips, empty-vocabulary omission, focus-visible ring on chips

**Acceptance Criteria:**

- Given a /people row click, when opened, then /people/:id shows the header card per handoff (avatar, status-since subline, pills, household chips, membership 0%) with honest-empty Groups/Contributions/Attendance/Notebook sections (epics.md:414-417)
- Given "< People" on a profile reached from a filtered directory, when clicked, then the directory returns with prior filters and page intact; a crafted back falls back to /people (FR-8)
- Given Add-tag chips toggled, when saved, then tagIds replace through a `person.tag.assign` audit row and pills + counts update; not-found and DB failures return named refusals, never rejections
- Given a malformed or foreign-Assembly id, when loaded, then the honest not-found card renders with no 500
- Given zero live tags, when rendered, then no dead Add-tag affordance appears
- Given the five gates, when run one at a time, then lint/typecheck/unit/build are green and e2e stays 10/10 with /people/sample crawled anonymously → 3xx

## Implementation Notes

## Spec Change Log

## Review Triage Log

Round 1 (2026-12-24) — 25 findings: Blind Hunter 14, Edge Case Hunter 6, Verification Gap 4 gap findings (pre-verified as filed) + 1 other (verified like everything else). Verdicts: 10 false, 2 low rejected, 9 patched in 8 groups, 4 deferred as one repo-wide-doctrine entry; 0 loopbacks (`review_loop_iteration` stays 0).

- **BH-1** (spec `in-review` vs tracker `in-progress` disagree): **false** — the house pattern syncs sprint-status at the review-round commit (2.2's and 2.3's review commits set `review` in exactly that commit; 2.4's BH-1/EC-2 refuted the same claim); `in-progress` is the correct interim state mid-review. `review_loop_iteration` stays 0 by definition — it increments only on a loopback, and none exists.
- **BH-2** (`peopleBackHref` prefix check accepts `/peopleabc`, `/people/../other`): **false** — the frozen Always specifies "validated to a /people-prefixed relative href only", and the implementation matches that wording exactly; `/peopleabc` IS a /people-prefixed relative href. Same-origin and behind the same proxy guard, so no open redirect; the I/O matrix defines the fallback trigger as "back NOT /people-prefixed". A stricter "followed by end/?/#" reading would renegotiate frozen wording.
- **BH-3** (household-mates read is unbounded, unsorted, unprojected): **low → patch G6** — the one real harm is nondeterministic chip order: the find has no sort, and Mongo's natural order is not a contract (the fake preserves insertion order, so the suite never observes a reorder). Unbounded/unprojected are negligible at family scale (households are single-digit members; docs are small). Fix = deterministic sort + teach the fake cursor to honor it + a non-alphabetical seed so the pin proves the sort applied.
- **BH-4** (sole-member fallback drops the chips row when the household doc is missing/empty-named): **low → patch G7** — real doc/code mismatch: `PersonProfileView.householdMates`'s comment promises "the chips row stays honest and never empty for a household-bearing Member", but the fallback fires only when `householdName` resolves; an orphan `householdId` leaves the row absent. The orphan state is unreachable via v1 UI (assign validates existence; no household delete exists), so the code's behavior is honest — the comment over-promises. Fix = align the comment.
- **BH-5** (pre-read/update race maps the not-found abort to the DB refusal; the blanket catch masks programming errors): **false** — identical to the shipped 2.2 spine (actions.ts:366-373), whose doc comment (:329-331) explicitly documents that updateById's not-found abort resolves as a named non-field refusal; 2.5's pre-read makes the COMMON not-found case honest (strictly better than shipped 2.2, where every not-found hit the DB refusal), and the comment's "backs it up" claim is the safety backstop (no commit, no audit row), which is true. Blanket-catch error masking is repo-wide doctrine — a repo-wide hardening story, not a 2.5 defect.
- **BH-6** (no tag-vocabulary existence check on assign): **false** — shape-only normalization is the shipped 2.3 save-path house pattern (`normalizeTagIdInputs`); dead ids render inert per the recorded decision (pills vanish; counts ride live tags only); the "stale vocabulary erases correct assignments" scenario can only erase assignments for DELETED tags, which is correct behavior; the spec explicitly defers existence validation to the ports epic.
- **BH-7** (two independent `AddTagTrigger`s can both be open — duplicate `modal-title` id): **low → patch G5** (merged with VG-other, same root cause) — real and keyboard-reachable: the scrim blocks the mouse but Tab reaches the other trigger, yielding two stacked scrims, a duplicate `id="modal-title"` (invalid HTML) and an ambiguous `aria-labelledby` binding. The Modal primitive sanctions the fix (modal.tsx:23-24 "pass `titleId` if two dialogs ever coexist"; the `titleId?` prop at :45). The focus-trap absence is a pre-existing primitive property (a pending owner item — modal focus-management hardening); do not touch modal.tsx.
- **BH-8** (`useEffect` close-on-success depends on an unstable `onClose`): **false** — the effect fires per (state, onClose) pair change; onClose changes only on trigger re-renders, and the trigger's only re-render source is its own open-state toggle, which unmounts the overlay; `setOpen(false)` is idempotent. No repeated-call loop exists.
- **BH-9** (the AssemblyError card's `<h1>` is just "Member"): **false** — the shipped /people card uses the identical route-name heading (`<h1>People</h1>`, people/page.tsx:112, same ERROR_CARD_CLASS/ERROR_TITLE_CLASS constants, reviewed since 2.1); the section's `role="alert"` plus the resolver's full message carries the failure; 2.5 is consistent with frozen precedent.
- **BH-10** (`ProfileFallback` fakes a breadcrumb that isn't a link): **false** — the skeleton's purpose is structural honesty; its classes are NOT the real link's (no `hover:underline`, no `inline-flex`); the window is sub-second (the streaming shell); clicking a placeholder is a harmless no-op.
- **BH-11** (`instant = false` has no structural pin): **false** — the build gate fails LOUDLY on removal: CLIENT_HOOK_DYNAMIC is the exact trip that produced the export (the first build proved the loud failure); a unit pin guards a state the build already demonstrates cannot regress silently.
- **BH-12** (pill-rendering logic duplicated three times): **low, rejected** — no present harm (all three loops resolve identically today: header map, section map, count flatMap); meeting the drift requires a future pill-rendering change, at which point a grep of `tagPillsByTagId` shows all three sites; the fix adds an abstraction (new helper + rewiring three sites) beyond a direct correction.
- **BH-13** (household-mates include all statuses): **false** — household chips are residence, not status; the frozen recorded decision is name-only chips with no status filter; showing an inactive co-resident as a household-mate is honest (household = who lives there); adding status indication would contradict the name-only decision.
- **BH-14** (chip `id` key space is ambiguous — person id vs household id): **false** — the dual meaning is documented at the interface itself (`HouseholdMateView.id`'s comment — which BH acknowledges); React keys are scoped to one list render; no consumer mixes the two lists; misuse would need a future deep-link feature that does not exist.
- **EC-1** (unguarded `Promise.all` → 500 during a DB outage): **defer** (grouped with EC-2/EC-3/EC-6) — identical to the shipped /people (people/page.tsx:123-126, unguarded) and /tags; the repo-wide doctrine handles AssemblyError → card and propagates everything else; 2.5's frozen Always scopes "never 500" to id shapes. Pre-existing, not caused by this story.
- **EC-2** (resolver's non-AssemblyError → 500 on the profile route): **defer** (same group) — identical to shipped /people:104-118 (rethrow at :117) and /tags.
- **EC-3** (the action's resolver rethrow makes the promise reject on a resolver DB failure): **defer** (same group) — identical to shipped 2.2 (actions.ts:355-364, rethrow at :363); the AC's "never rejects" has been demonstrated since 2.2 for the directory-DB guarded block; a resolver infra failure is an unmatrixed class repo-wide.
- **EC-4** (stale seed when `currentTagIds` changes while the overlay stays mounted): **low → patch G8** — real mechanism (the useState initializer does not re-run; a prop change under a mounted overlay does not re-seed); v1 reachability is near-zero (no background revalidation while a modal is open — Next refreshes on router events, not timers), but the fix is one line and future-proofs it: key the mounted overlay on `currentTagIds` at the trigger site.
- **EC-5** (vocabulary exceeding TAG_ID_CAP drops overflow selections silently): **low, rejected** — requires a 50+ live-tag vocabulary (the cap is 50 in `normalizeTagIdInputs`; today's vocabulary is a handful); surfacing the cap adds UI/guard complexity beyond a direct correction; the identical cap behavior ships in 2.3's Add Person.
- **EC-6** (claim, medium confidence: the resolver's findOne is unguarded, so a driver error rejects the action): **defer** (same group as EC-3) — the rethrow branch is confirmed identical to shipped 2.2; the driver-error-at-resolver class is pre-existing repo-wide.
- **VG-1** (the pre-selection pin never observes the page): **patch G1** — pre-verified as filed: the test re-mounts `AddTagOverlay` directly with hand-built props; dropping `currentTagIds` (or `personId`) at EITHER trigger site ships a tag-WIPING overlay (REPLACE semantics) with the suite green, and the pin's comment claims coverage it does not provide.
- **VG-2** (the row `<tr>`'s `relative` — the load-bearing half of the whole-row click — is pinned nowhere): **patch G2** — pre-verified as filed: dropping the token keeps every pin green while each anchor's `::after` resolves against the wrong containing block, so row clicks land on the wrong row's profile or a dead zone — the geometry breaks silently.
- **VG-3** (the mates read's Assembly scoping is recorded by the fake but asserted by no test): **patch G3** — pre-verified as filed: removing `assemblyId` from the mates filter (queries.ts:642) keeps every test green (the fake enforces a key only when present; single-Assembly worlds are identical); a cross-Assembly doc sharing a `householdId` would render as a household chip — the doctrine's guarantee is pinned for the main findOne but not this read. (The existing last-filter-shape pin holds only for a household-less person — the new pin must assert via the RESULT, not the last filter.)
- **VG-4** (the header's "when present" contract is pinned only on the present side): **patch G4** — pre-verified as filed: the only seeded profile carries email + phone + mates; inverting the email/phone/mates guards (profile-header.tsx:104,110,133) ships empty labeled rows with the suite green — an honest-empty violation the page enforces (and pins) everywhere else.
- **VG-other** (two triggers with independent open states; keyboard opens a second overlay; duplicate `modal-title`; no focus trap): **low → patch G5**, merged with BH-7 (same root cause: independent open states + the shared default title id). The focus-trap absence is a pre-existing primitive property and already a pending owner item (modal focus-management hardening).

Routing: 8 patch groups (G1–G8, dispatched to the step-03 implementer), 1 defer entry appended to deferred-work.md (EC-1/2/3/6 — the repo-wide error-propagation doctrine: non-AssemblyError resolver failures and unguarded read failures propagate as 500s/rejections on every route and action since 1.6/2.2; 2.5 applies it faithfully; honest-card-everywhere is a repo-wide hardening story), 10 false rejected on refutation, 2 low rejected (fix adds complexity beyond a direct correction for a rarely-meet defect). No intent_gap or bad_spec — no loopback.

## Design Notes

- **Recorded Decision — PNG surfaces omitted for want of data or interaction:** the tab strip (Overview/Attendance/Giving/Notebook/Files) has ZERO interactions in prototype_graph.json and the AC stacks the sections as page content; Edit and Text▾ have no owning story anywhere in the 59-story map (dead-button ban); the Address row and the PNG's right-column annotations ("Primary · receives newsletter") have no field/semantics in the model. Each omission is commented in the component (the 2.3 "Edited 3d ago" precedent).
- **Recorded Decision — household chips are name-only:** the PNG's "(husband)" / "(son, 9)" suffixes would need relationship + age data that exists nowhere; the chips list household-mates excluding self by name (a real indexed read), falling back to a single household-name chip when the member set is empty.
- **Recorded Decision — back-link mechanics:** zero-JS restoration rides `?back=` (the encoded directory href the row link carries), validated to /people-prefixed relative hrefs — no history API, no session storage; `buildDirectoryHref(filters, {page})` already produces exactly the href the rows carry.
- **Recorded Decision — membership % renders the AC's placeholder 0** (epics.md:415) as a compact label+value in the header card; the Tags-backed formula is Story 2.7's (OQ-6).
- **Recorded Decision — audit stamp `person.tag.assign`:** the repo's vocabulary (person.create, person.household.assign, tag.create…) leaves person-tag writes unstamped today; updateById is the vehicle and its not-found abort backs the named refusal.
- **Recorded Decision — + New note is a disabled-with-tooltip slot** (the 2.8 bulk-bar pattern for unowned actions); honest copy, no story numbers in user-facing text.
- **Row click as a stretched link:** one anchor per row (the name cell) with an `::after` stretched over the row gives whole-row click in zero JS; the chevron cell renders "›" aria-hidden per the PNG.

## Verification

**Commands:**
- `corepack pnpm lint` -- expected: 0 errors, 0 warnings (hex ban + zones intact)
- `corepack pnpm typecheck` -- expected: 0 errors
- `corepack pnpm test` -- expected: all green including the new profile/query/action/overlay pins
- `corepack pnpm build` -- expected: exit 0, /people/[id] dynamic under the dead-URI posture
- `corepack pnpm test:e2e` -- expected: 10/10, /people/sample crawled anonymously → 3xx

**Manual checks (live path, operator):**
- Sign in → /people: click a row → profile header matches screen-person-profile.png's structure; "< People" returns to the filtered directory with page intact
- Add tag on the profile: chips pre-selected, toggle + save, pills and /tags counts update; reopen overlay to confirm persistence
- Crafted /people/notanid and a foreign-Assembly id → honest not-found card, no 500
- Crafted ?back=https://evil.example → "< People" lands on /people
