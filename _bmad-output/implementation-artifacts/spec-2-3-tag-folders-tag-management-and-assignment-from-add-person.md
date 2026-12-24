---
title: 'Tag folders, tag management and assignment from Add Person'
type: 'feature'
created: '2026-12-23'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
baseline_commit: '60cc9fd3456120423256359571475bc82aabbe15'
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The register has colored-label vocabulary nowhere: the handoff's `/tags` screen (folder sidebar, card grid, counts), the New Tag modal (name + 5 colors), Add Person's TAGS chips and the directory's pill column are all designed, but no tag model exists in the app — UJ-3's "announce the youth vigil" targets no list, and 2.5/2.7/2.8 all depend on tags.

**Approach:** Add `tags` + `tagFolders` collections on Story 1.6's factory (name unique per Assembly), and `tagIds` on PersonDocument — assignment lives on the person (households doctrine). `/tags` goes live per screen-tags.png (folder sidebar + card grid + live counts); the New Tag modal goes live per overlay-new-tag.png (exactly 5 handoff colors, one required); rename/recolor ride the cards' designed pencil into an edit overlay that also hosts delete (soft-delete with an affected-member-count warning); Add Person's chips and the directory's pills go live; counts derive from one indexed aggregation.

## Boundaries & Constraints

**Always:** tag and folder writes go through `mutate()` — audited, Assembly-scoped; tag names resolve case-insensitively (canonical lowercase key) with a unique `{assemblyId, nameKey}` index (partial: absent `deletedAt`) so a soft-deleted name frees for reuse; colors are exactly the 5 token-derived keys, one required at creation; ids stringified at every boundary (AD-13); token-only classes (hex ban); `features/tags` owns tags+folders and `features/people` owns `tagIds`; cross-surface reads compose at the app layer (app may import any feature's queries); the New Tag modal reuses the UX-DR6 primitive with the footer-inside-form CTA precedent; unit/e2e posture stays DB-free on fake-client seams; `NAV_ITEMS` already carries `/tags` — the route just has to exist and crawl 3xx anonymously.

**Never:** no hard deletes anywhere (factory has none; v1 doctrine) — delete is `deletedAt` + render-time pill filtering; no `core/ports/` module in 2.3 (core/README defers ports; no cross-feature runtime path is introduced — delete is features/tags-only, pills vanish at render); no feature→feature imports; no new colors or hex literals (the 5 keys map to existing tokens); no modifications to `src/core/**`, `nav.ts`, `proxy.ts`, `vitest.config.ts`, `globals.css`, `design-handoff/`, `ERROR_CODES` (totality-pinned); no new env keys; no client-side directory logic; no folder nesting; no tag delete without the affected-count warning.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Create tag | New Tag modal: name + one of 5 colors | `tag.create` audited; card appears with count 0 | Blank name or missing color → field refusal |
| Rename/recolor | Edit overlay save | `tag.update` audited; pills/chips/cards recolor on next render | Name collision in Assembly → named refusal |
| Delete tag | Confirm in edit overlay (warning shows affected count) | `tag.delete` audited with `deletedAt`; pills vanish at render everywhere; counts update; nameKey freed | Warning absent → no delete (confirm required) |
| Folder create/rename/delete | Sidebar "+ New folder" / folder pencil overlay | Folder rows + derived counts update | Delete with referencing tags → named refusal |
| Assign at Add Person | Chips toggled → save | `person.create` carries tagIds; directory pills render instantly | Garbage/unresolvable ids → no pill, no count (inert) |
| Empty tag list | No tags exist | Add Person omits the TAGS group; sidebar shows All tags only | N/A |
| Live counts | Assignments change | One indexed aggregation maps tagId→count; cards update | N/A |
| Assembly unseeded | `/tags` or an action before the seed | `resolveAssemblyContext()` throws `AssemblyError` | Honest card / named refusal carrying the seed command |
| DB failure | Mongo down at any tag write | Named non-field refusal; the promise RESOLVES | `err({ server: … })` |

**Recorded Decisions (2026-12-23 planning; owner approves with this block):**

- **The 5 colors** are token-derived from pixel-sampled overlay-new-tag.png dots: gold `#D9A22B`, indigo-700 `#2E3594`, success `#4E9F6B`, danger `#B0472F`, amber `#E4B33C` — all existing tokens, zero new hex; the picker requires one.
- **Pill/chip contrast:** dark ink on light fills (gold/amber/success), white on dark fills (indigo-700/danger) — AGENTS.md's gold+dark-ink rule extended for contrast.
- **Folders** are an owned collection (`tagFolders`, name unique per Assembly); `tags.folderId` optional; the handoff designs NO folder surface but the AC demands folder CRUD, so: create = "+ New folder" secondary button at the sidebar foot; rename/delete = folder-row pencil opening a small folder overlay; folder delete refuses while tags reference it.
- **Delete is soft** (`deletedAt` via correct-only `updateById`) because the factory has no delete and v1 carries no hard deletes; pills vanish at render (the join filters deleted tags), counts update, and the partial unique index frees the name for reuse; orphan `tagIds` on person docs stay inert (the empty-household doctrine).
- **No cross-feature runtime in 2.3:** no ports module (deferred by core/README); Add Person stores shape-validated `tagIds` (hex array, deduped, capped 50) without existence validation — unresolvable ids are inert; render paths compose at the app layer.
- **Chips** are real checkboxes styled as chips: selected = tag-color fill, unselected = card fill + line border; the TAGS group is omitted entirely when no tags exist.
- **Edit surface:** the cards' designed pencil opens the edit overlay = name + 5 dots + folder select + a delete section carrying the affected-count warning and a confirm step; the New Tag modal stays exactly as designed (name + 5 dots, "Create tag").
- **TAG ACTIONS card** renders as static copy (selection behavior belongs to 2.8/Epic 7).

</frozen-after-approval>

## Code Map

- `src/components/ui/nav.ts:16` — `/tags` already in NAV_ITEMS (frozen; nav.test.ts pins 8 labels) — the route just has to exist; crawl derives routes by walking `app/` (e2e/auth-crawl.spec.ts:52-67, inclusion-only staleness guard :70-77).
- `src/features/tags/` — greenfield; eslint.config.mjs:16-18 auto-registers its isolation zone. Clone `src/features/people/repository.ts` wholesale: collection trio, index list assemblyId-first (:44-53), unique index (:65-67), ensure-once WeakMap (:89-107); `tags`/`tagFolders` absent from PROTECTED_COLLECTIONS (core/repositories.ts:53-60) → CorrectableRepository; NO delete method exists (:126-130) — soft-delete via updateById.
- `src/features/people/schemas.ts:125-142` — PersonDocument gains `tagIds?: ObjectId[]`; personSchema gains the tagIds input (households' `absentWhenBlank`/schema precedents :54-58); copy constants beside the schema.
- `src/features/people/queries.ts:130-152` — `householdNamesById` is the exact one-indexed-read join template for the pill join; PersonRow (:53-67) gains `tagIds`.
- `src/features/people/components/directory-table.tsx:113-114` — `data-tags-slot` cell goes live (keep the attribute; people-page.test.ts:151 pins it); Tags header already renders (:79-81).
- `src/features/people/components/add-person-modal.tsx:13-14` — TAGS slot comment; no markup exists — chips added from scratch; `INPUT_FIELD_KEYS` (:88) gains the tag field; footer-inside-form CTA precedent (:285-296).
- `src/components/ui/modal.tsx` — UX-DR6 primitive reusable as-is for New Tag / edit / folder overlays (title/subtitle/footer props; Add Person's trigger mount/unmount pattern :303-313).
- `app/globals.css` — frozen; NO new tokens needed (the 5 colors are existing tokens); token→class map lives in features/tags.
- Pins to flip: `add-person-modal.test.tsx:109-112` (no-chips absence pin); `people-page.test.ts:151` stays green only if `data-tags-slot` survives on the pill cell.

## Tasks & Acceptance

**Execution:**

- [x] `src/features/tags/schemas.ts` — TagDocument (name, nameKey, color key, folderId?, deletedAt?) + TagFolderDocument + the 5 color keys + copy constants — validation mirrors the households contract
- [x] `src/features/tags/repository.ts` — tags+folder trios; tags indexes: unique partial `{assemblyId, nameKey}` (absent deletedAt) + `{assemblyId, folderId}`; people gains `{assemblyId, tagIds}` multikey (in features/people repository) — roll/counts-ready
- [x] `src/features/tags/queries.ts` — folder+tag listing with derived counts, one aggregation for member counts, tag summaries for chips/pills, DB-free on the client seam
- [x] `src/features/tags/actions.ts` — createTagAction / updateTagAction / deleteTagAction (confirm-gated, warning count) / folder create+rename+delete (refuse-while-referenced); named refusals per 2.1's gates
- [x] `src/features/tags/components/` — tags board (sidebar + card grid + TAG ACTIONS static card), New Tag modal (as designed), tag edit overlay (name+dots+folder select+delete warning), folder overlay
- [x] `app/(shell)/tags/page.tsx` — server page composing queries; crawl 3xx anonymous
- [x] `src/features/people/` — tagIds on schema/document/row + the pill join + chips in Add Person (checkbox-styled) + pills in the directory slot
- [x] tests — flip the two pins; new DB-free pins for every matrix row; counts aggregation; soft-delete pill filtering; nameKey reuse after delete

**Acceptance Criteria:**

- Given a Tag created with a name + one of the 5 colors, when saved, then it appears with count 0 and the audit carries tag.create (FR-12)
- Given a Tag delete confirmed after its affected-count warning, then pills vanish everywhere, counts update, and the audit carries tag.delete (FR-12)
- Given Add Person with chips toggled, when saved, then directory pills render instantly (FR-13 partial)
- Given the repo, when the five gates run, then lint/typecheck/unit are green, the dead-URI build exits 0, and e2e stays 10/10 with `/tags` crawled anonymously

## Implementation Notes

## Spec Change Log

## Review Triage Log

Round 1 (2026-12-23) — 36 findings: Blind Hunter 22, Edge Case Hunter 7, Verification Gap 7 (6 filed + 1 Other, pre-verified as filed). Verdicts: 6 false, 7 low rejected, 22 routed to patch in 19 groups; 0 defers, 0 loopbacks (`review_loop_iteration` stays 0).

- **BH-1** (updateTag/deleteTag lack an existence+liveness gate — a second confirmed delete re-stamps `deletedAt` and commits a duplicate `tag.delete` audit row; updating a deleted tag "succeeds"): **medium → patch G1** — verified: the factory's `updateById` filter is `{_id, assemblyId}` only, so a soft-deleted row still matches; `deleteTagAction` (:257-267) calls it bare; the audit row is the system of record, so duplication falsifies it. `deleteTagFolderAction`'s `findById` check (:391-394) also misses `deletedAt`.
- **EC-4** (same defect, the delete path): **medium → patch G1** — grouped with BH-1 (same root cause).
- **BH-2** (updateTagAction accepts `folderId` unvalidated): **medium → patch G2** — verified at :203-205: a malformed non-empty hex resolves to null and silently stores "No folder" (no refusal, while the delete paths refuse malformed ids); no existence/live/assembly check, so a dangling or foreign-assembly `folderId` can land (a stale select after another operator deletes the folder is an everyday path) — its count then rides no sidebar row and the edit overlay's select cannot display it.
- **EC-3** (same defect, the malformed case): **medium → patch G2** — grouped with BH-2.
- **EC-2** (revalidatePath sits inside the DB-failure catch in all six tag actions): **medium → patch G3** — verified (:156-157, :219-220, :262-263, :305, :353, :403): a revalidation failure on a COMMITTED write returns the DB refusal, breaking the repo's explicit doctrine at people/actions.ts:298-300 ("it must not masquerade as a save refusal"); the operator's retry then hits the collision refusal on a tag that already exists.
- **BH-8** (chips invisible to keyboard focus): **medium → patch G4** — verified: the chip input is `sr-only` with no `peer` and the span carries no focus-visible style; the ColorPicker dots have the selection ring but no focus indication either (same defect class — sibling fixed with it). WCAG 2.4.7; the fix uses existing token ring classes.
- **BH-5** (delete warning ungrammatical at 0/1 members): **low → patch G10** — verified at tag-overlays.tsx:313-314: the UNARMED copy "hides this tag from the N people carry it" is broken at EVERY count (the armed copy is fine); it is the everyday surface (every delete warning; 0 is the common fresh-tag case); the fix is a direct rephrase.
- **BH-22** ("1 tags" / "1 people" — no pluralization): **low → patch G11** — verified at tags-board.tsx:69 (subtitle) and :121 (card count); everyday on early boards; in-file precedent for the conditional: `tagFolderReferencedRefusal`'s `tag${tagCount === 1 ? '' : 's'}`.
- **EC-6** (upper/lowercase hex dedupe bypass): **low → patch G12** — verified: `OBJECT_ID_PATTERN` (core/db.ts:63) accepts A-F while `normalizeTagIdInputs` dedupes on the raw string — an upper+lower pair of the same ObjectId stores it TWICE and `tagMemberCounts` double-counts the person; crafted-POST only; the fix canonicalizes via `objectIdFromHexString(...).toHexString()` before seen/cap (the repo's canonical-key doctrine).
- **BH-19** (queries.test fake routes any unknown collection name to `foldersCollection`): **low → patch G13** — verified at queries.test.ts:173 (ternary, no throw): a typo'd collection name in production reads the wrong store in tests and stays green; the actions-test fake throws — mirror it.
- **BH-10** (deriveTagOverlayView exported but never pinned; overlay/board test gaps): **low → patch G14** — verified by grep: the definition plus 5 in-module uses, zero test references; the repo pins its pure helpers (`deriveAddPersonView` precedent). NARROWED: the interactive flows (deleteArmed, the confirm step) are untestable without repo-level interaction infrastructure (testing-library/jsdom absent — pre-existing repo constraint, not this story's defect).
- **BH-21** (/people awaits listTagSummaries only after listPeoplePage — sequential round-trips): **low → patch G15** — verified at the page; both reads depend only on the context and the /tags page already parallelizes its four reads; the fix is a direct `Promise.all`.
- **BH-15** (TAG_CHIP_UNSELECTED_CLASS dead export; the comment overclaims an adoption the zone wall forbids): **low → patch G16** — verified: zero consumers repo-wide; the people modal's duplicated literal is architecturally forced (features never import each other), so "both surfaces agree" promises a sync no mechanism enforces; fix = honest comment + drop the dead export.
- **VG-Other** (same dead export / overclaiming comment): **low → patch G16** — grouped with BH-15 (same defect; VG's zero-consumer grep re-verified against the tree).
- **BH-6** (sessionActor's unused `refusal` parameter): **low → patch G17** — verified at :106-112: the parameter is never read (callers return their own refusals); the filed lint-trip harm did not materialize (lint is green), but the dead parameter is real and misleads (it suggests per-call refusal copy flows through the helper); the fix is a direct removal across 6 call sites.
- **VG-1** (the chips half of FR-13 — page's tagOptions wiring — is observed by no test): **medium → patch G5** — pre-verified as filed (the page test pins only the pill half; the overlay is closed in static renders; zero e2e coverage); demonstration: delete the `tagOptions.push` block and every gate stays green while chips can never be toggled. Fix = extract the summaries→{pill map, chip options} mapping into a pure helper and pin it.
- **VG-2** (countPeople never executes — the tags page stubs the module): **medium → patch G6** — pre-verified as filed (all 7 symbol references are the definition, the page call, or the stub; the fake's `countDocuments` already applies the assemblyId filter, so the pin is immediately fittable); dropping the filter leaks a cross-Assembly register size into the /tags header, green — scope integrity is the repo's most-pinned invariant class.
- **VG-3** (the AssemblyError gate on all six tag actions is never exercised): **medium → patch G7** — pre-verified as filed (the resolver never rejects in tags/actions.test.ts; the people suite pins exactly this gate twice, :516-532 and :777-793); an unseeded Assembly would turn tag writes into REJECTED actions — violating the module's own "promise RESOLVES" contract — with every test green.
- **VG-4** (the E11000 collision backstop is unreachable in the suite): **medium → patch G8** — pre-verified as filed (the fake throws E11000 only when the pre-check would already find the duplicate; the update-side fake never throws duplicates at all); deleting the `isDuplicateKeyError` branch degrades a raced collision to the generic DB message, green — 2.2 pinned the households twin explicitly (people/actions.test.ts:837-883).
- **VG-5** (updateTagAction's valid-folderId branch never exercised): **medium → patch G9** — pre-verified as filed (the only folderId ever submitted is `''`; collapsing the branch to always-null makes folder assignment through the designed edit overlay silently do nothing, green).
- **VG-6** (the `connection()` boundary is pinned by no deterministic test): **low → patch G18** — pre-verified as filed (the page test mocks it; the structural pins don't assert it; the anonymous crawl never renders /tags; the sibling route pins its boundary from source at people-page.test.ts:281); the recorded load-bearing deviation rests on the only self-described flaky detector in the verification path; the fix is a one-line source pin.
- **BH-11** (11 new files ship without a trailing newline): **low → patch G19** — verified against the diff artifact: 11 `\ No newline at end of file` markers map one-to-one onto the 11 new files (git-generated from the blobs; the implementer's "every touched file ends with LF" report was wrong for these — the write-tool trailing-newline strip went unverified). Repo byte convention (last byte = 10) violated; lint does not enforce eol-last (the gate was green); the fix is mechanical.
- **BH-3** (deleteTagFolderAction reports a missing folder as the DB refusal; the referenced-count check and the delete are non-atomic) + **EC-5** (a tag assigned between the count read and the delete write slips the gate): **low, rejected** — (a) the conflation is declared deliberate at :406-407 (malformed/missing id and DB failure share one named refusal so the promise RESOLVES); the refusal is correct for every failure class, only the message is imprecise, and only for crafted/stale ids; G1's liveness gate gives the deleted-folder case its named refusal anyway. (b) The race window is milliseconds on a single-laptop staff system and the consequence is display-only and self-healing (a dangling folderId rides no sidebar row; the next edit re-nulls it); the only real fix — re-checking inside mutate()'s transaction — would require editing `src/core` (Never rule). Both halves' fixes add guards/branches beyond a direct correction.
- **BH-4** (name schemas have no maximum length; the display name is not NFC-normalized): **low, rejected** — max length: crafted-POST only, the households precedent (householdNameSchema) ships with no max (repo-consistent), and any limit is a number invented outside the spec (a guard beyond direct). The NFC-display half names no harm: browsers render both compositions identically and uniqueness keys on the NFC nameKey, which the suite pins.
- **BH-7** (the 50-cap is silent; the tagIds FieldError channel is unreachable in production; the pinned 'Pick at most 50 tags.' copy is emitted by no code path) + **EC-7** (selections past the cap vanish silently; the same pin unreachable): **false** — the pin is refuted: add-person-modal.test.tsx:146-151 feeds SYNTHETIC FieldErrors through deriveAddPersonView — a routing-whitelist pin (INPUT_FIELD_KEYS completeness), the established repo pattern (the household channel pin does the same); it never claimed production emits the copy. The silent cap is the spec's chosen crafted-POST bound ("dedupes + caps 50"; the inertness doctrine); triggering it needs a >50-tag vocabulary and 51+ toggles — unreachable in v1 — and EC-7's proposed refusal guard contradicts the spec's recorded inertness decision.
- **BH-9** (the affected-count warning is render-time and never recomputed — a long-open overlay confirms on a stale count): **low, rejected** — the count is informational; the confirm gate is the control; board counts are render-derived and refresh on every /tags visit (person writes not revalidating /tags is inherent to any PPR surface, tolerable in v1); the fix adds an aggregation read plus warning/audit wiring — beyond a direct correction.
- **BH-12** (/tags performs two identical full reads per request — listTagFolders and listTags each call listLiveTags): **low, rejected** — real but imperceptible (one extra indexed find on a tiny collection per view); the fix restructures the public queries surface (signature change or shared-read plumbing) — more than a direct correction.
- **BH-13** (spec `in-review` vs sprint-status `in-progress` disagree; `review_loop_iteration: 0` mid-review): **false** — the same refutation as 2.2's BH-1: the house pattern syncs sprint-status at the review-round commit (2.2's review commit did exactly this); `in-progress` is the correct interim state mid-review, and `review_loop_iteration: 0` is correct absent a loopback.
- **BH-14** (## Implementation Notes empty — the recorded deviations live under Design Notes): **low, rejected** — cosmetic; the house pattern records deviations under Design Notes (2.2 did the same); the fix would edit this build's spec (barred).
- **BH-16** (the folder sidebar is inert — no folder selection; "All tags" statically active; cards never show folder membership): **false** — prototype_graph.json defines NO folder-selection interaction (folders appear exactly once in the whole handoff: AGENTS.md:30's "Folder sidebar"); the spec's Recorded Decisions define the folder surface as create/rename/delete only; the statically-active "All tags" row matches screen-tags.png; implementing selection would add undesigned interaction — the slot doctrine forbids exactly that.
- **BH-17** (update/delete funnel every repository failure — including a malformed-id RepositoryError — into the DB refusal): **low, rejected** — the refusal is correct for every failure class; only the message misdirects, and only for crafted/stale ids (the overlays submit real ids); the conflation is declared deliberate at :406-407; the fix adds a branch beyond direct. (G1's gate independently improves the missing/deleted case with a named refusal.)
- **BH-18** (render paths index TAG_COLOR_FILL_CLASS unguarded — a corrupted color key renders 'undefined' into the class attribute): **false** — the only write path is zod-gated (tagColorSchema, per-field refusal); a corrupted key requires an out-of-band DB edit, a situation never shown the program can reach; and the impact would be a no-op class string (an unknown class styles nothing; nothing crashes).
- **BH-20** (TagFieldErrors exported but referenced nowhere): **false** — verified dead (grep: the definition only) but no named harm attaches: types are erased, there is no runtime surface, and no caller diverges — vague messiness with no named harm is not a severity grade.
- **EC-1** (a listTagSummaries failure 500s the whole /people directory instead of rendering without pills): **low, rejected** — verified at the page (:85, unguarded await): the bad outcome is the uniform page-read failure behavior — listPeoplePage is equally unguarded, the AssemblyError gets its honest card, and any other throw reaches the error boundary (honest failure, the repo's doctrine); a tags-only outage on the same cluster is practically impossible; the spec's DB-failure row covers WRITES; the fix is a try/catch degrade-guard the repo has nowhere else.

## Design Notes

- Counts: one `$unwind`+`$group` aggregation over people (`{assemblyId, tagIds}` multikey index) maps tagId→count for the whole grid — no stored counters (AD: derived, never denormalized).
- Soft-delete + render-time filtering keeps one writer per collection with zero cross-feature runtime; the orphan-tagId inertness matches 2.2's empty-household doctrine and v1's no-hard-deletes floor.
- Folder counts derive from tag.folderId grouping; "All tags" is the virtual aggregate; header subtitle reads "N tags · M people".
- Chips submit repeated `tagIds` form fields (checkbox inputs); the action dedupes + caps 50 (crafted-POST bound) — existence validation waits for the ports epic (core/README).
- Edit overlay hosts delete so the /tags grid stays pixel-faithful (the pencil is the only designed per-card affordance); the folder overlay mirrors the pencil language for folders.
- **`await connection()` in TagsBoardSection (implementation deviation, recorded)**: /people defers its boundary via `await searchParams`; /tags has no params, and Next's cacheComponents tried to prerender the Mongo reads at build time — the driver's internal clock tripped the blocking-prerender-current-time gate (surfaced by the e2e webServer's fresh build, timing-dependent). `connection()` makes the request-time boundary deterministic; commented in the page and stubbed in the page test. The dead-URI build posture holds (build exits 0; /tags ◐ PPR).
- **The handoff's "Edited 3d ago" card line is OMITTED (slot doctrine)**: TagDocument's frozen schema is name/nameKey/color/folderId/deletedAt — no updatedAt — and the factory's mutate() does not stamp one. Rendering the line would require faking data (a slot-doctrine violation), so cards carry pill + pencil + live count only; the omission is commented in tags-board.tsx. Revisit only if a later story adds an honest updatedAt source.

## Verification

**Commands:**

- `corepack pnpm lint` — expected: 0 errors
- `corepack pnpm typecheck` — expected: 0
- `corepack pnpm test` — expected: all green (420 existing + the new tag pins)
- `corepack pnpm build` (dead URI) — expected: exit 0
- `corepack pnpm test:e2e` — expected: 10/10 (`/tags` joins the anonymous crawl as 3xx)

**Manual checks:**

- Operator (live Atlas, Assembly seeded): /tags → create a tag with a color → card shows count 0; Add Person toggles its chip → save → directory pill renders; delete the tag after its warning → pill gone, count gone.
- Operator: rename/recolor a tag → pills update; folder create + assign → sidebar counts update; folder delete while referenced refuses with the named message.
