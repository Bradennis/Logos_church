---
title: 'Tag folders, tag management and assignment from Add Person'
type: 'feature'
created: '2026-12-23'
status: 'in-progress'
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
