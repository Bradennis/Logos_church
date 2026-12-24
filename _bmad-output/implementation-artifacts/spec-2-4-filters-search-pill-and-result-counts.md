---
title: 'Filters, search pill and result counts'
type: 'feature'
created: '12-24-2026'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
context: []
baseline_commit: 'bfe6bef91081407df2cd0d7258d8d4e055cba820'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** /people lists the whole register with no way to narrow it — no search, no filters, no counts that reflect a narrowed set — so answering "who is X?" or "who are all Y?" means scrolling 2,384 rows; the shell's search pill is a frozen static field that accepts no input.

**Approach:** URL-driven filter state on /people (`q`, `status`, repeated `tag`, `joined`, plus `page`) parsed server-side into ONE shared Mongo filter that feeds both countDocuments and find; a server-rendered toolbar (native `<details>` dropdowns whose options are links, plus a GET search form) and a working top-nav pill (plain GET form to `/people`) drive that state; header count, range text and pagination hrefs all derive from the filtered set. The Age pill renders per handoff but stays inert with an honest affordance — no birthDate data exists anywhere (Recorded Decision below).

## Boundaries & Constraints

**Always:**
- One shared filter object feeds countDocuments and find — total, range and pageCount never desync from the rows.
- Every param parses garbage→default (parsePageParam precedent, queries.ts:407): unknown status/joined values and invalid tag ids are ignored; `q` is always applied as an escaped case-insensitive substring; empty `q` and garbage `page` default.
- Features never import each other: tag vocabulary (`listTagSummaries`) and selected tag ids are composed at the app layer and passed down; people queries receive tag ids only.
- `components/ui` imports no feature code: the top-nav pill is a dumb `<form action="/people" method="get">` with `name="q"`.
- Tokens only — keep `bg-search-pill` / `--color-search-pill` (e2e/search-pill-css.spec.ts:29-32 pins them); no new hex anywhere.
- Pagination, toolbar-option and Clear hrefs carry every active filter param (pure `buildDirectoryHref`); Clear is `/people`.
- DB-free tests: the fake client records filters; the live query shape and the ≤500ms scale claim are operator manual checks.

**Never:**
- No fuzzy matching, no Atlas text index, no new collection, field or index (birthDate capture is out of scope — Recorded Decision).
- No client-side filtering, no keystroke-streaming search: server-rendered links and forms only (no new client components).
- No touching NAV_ITEMS/isActive/8-label active pins (top-nav.test.tsx:49-94), `data-tags-slot` pins (people-page.test.ts:174,182-188), thin-Suspense default-export pins (:324-336), or anything in design-handoff/.
- No dead buttons: every rendered control does something or is honestly disabled.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Name search | `/people?q=osei` | rows whose firstName/lastName contain "osei" (case-insensitive, regex-escaped); header count + range reflect it; pagination hrefs keep `q` | N/A |
| Phone + household search | `/people?q=0244` · `/people?q=ofor` (household name substring) | phone-substring rows; household-name matches pull their members via a householdId `$in` OR branch | N/A |
| Stacked filters | `status=member&tag=<id>&tag=<id2>&joined=30d&q=osa` | intersection across dimensions; tags ANY-of within the dimension; count/range/hrefs stay consistent | N/A |
| Clear | `/people` (no params) | full register, total back to the assembly count, Clear affordance inactive | N/A |
| Garbage params | `status=zzz&joined=nonsense&tag=notanid&q=%5C` | unknown status/joined ignored, invalid tag id ignored; `q=%5C` renders as a literal escaped substring, no crash | silent default per parsePageParam doctrine |
| Regex metacharacters | `q=.*(` or `q=a|b` | literal substring match only — escaped, no wildcard semantics, no 500 | N/A |
| Zero results | filters matching nobody | honest empty row ("No members match these filters") + Clear link; pagination renders its disabled state | N/A |
| Pill from any route | top-nav form submitted from /tags with text | GET `/people?q=<text>` loads and filters; empty submit → /people full list | N/A |

</frozen-after-approval>

## Code Map

- `src/components/ui/top-nav.tsx:59-66` — the static readOnly pill input (PILL_CLASS :25-26) becomes the GET form; already a client component but the form needs no JS.
- `src/components/ui/top-nav.test.tsx:96-104` — the "static, tab-skipped" pin (placeholder/readOnly/tabindex/bg-search-pill): the readOnly+tabindex half flips to interactive pins; placeholder + bg-search-pill assertions stay; nav-label pins :49-94 untouched.
- `e2e/search-pill-css.spec.ts:29-32` — built-CSS token pin; untouched (the class stays).
- `src/features/people/queries.ts` — listPeoplePage :176-209 (count :183, find :188, sort joinedAt:-1); parsePageParam :407-413 (garbage→default precedent); householdNamesById :142-164 (join template; households reads live inside this feature); directoryRangeText :357-363 + formatDirectoryRange :347 (pure, filter-agnostic — stay correct off the filtered total); PEOPLE_PAGE_SIZE :49.
- `src/features/people/repository.ts:44-57` — PEOPLE_INDEXES: `{assemblyId, tagIds}` multikey + `{assemblyId, householdId}` back the tag/household branches; NO new index (regex scan at 5k documented in Design Notes).
- `src/features/people/queries.test.ts` — fakePeopleWorld :130-280 records filters/sorts/limits/aggregates; pin :445-448 ("directory filter exactly ['assemblyId']") flips to assert 2.4's expansion.
- `app/(shell)/people/page.tsx` — PeopleDirectory :94-149 awaits searchParams (:95), parses page (:96), Promise.all([listPeoplePage, listTagSummaries]) (:117-120, 2.3's G15), buildTagJoin :70-85 (app-layer composition precedent); thin Suspense default export :169-174 (pins :311-336 keep).
- `src/features/people/components/directory-table.tsx:169,182` — pagination href builders `/people?page=${…}` carry filters; :15 comment marks the toolbar slot "→ Story 2.4 (omitted)".
- `src/people-page.test.ts` — pagination href pins :225-262 flip to filter-carrying hrefs; server-component + searchParams-identity pins :302-322 keep; data-tags-slot :174,182-188 keep.
- `src/features/tags/queries.ts:153-164` — listTagSummaries ({id,name,color}[]) is the Tags dropdown vocabulary; composed at the app layer, passed as prop (zone wall).
- `src/components/ui/format-count.ts` — header count formatting (2.3's zone-wall move).
- New: `src/features/people/components/directory-toolbar.tsx` (+ `.test.tsx`) — the server toolbar: search form + five pills + Clear; links-as-options via buildDirectoryHref.

## Tasks & Acceptance

**Execution:**

- [x] `src/features/people/queries.ts` — PeopleFilters type + parseDirectoryFilters(searchParams) + buildDirectoryHref(filters, patch) + buildPeopleFilter (shared object: escaped `q` $or over firstName/lastName/phone + householdId $in branch resolved from a households name regex; status equality; tagIds $in; joinedAt $gte windows) wired into listPeoplePage for BOTH count and find — pure helpers exported for pins
- [x] `src/features/people/queries.test.ts` — pin filter construction per matrix row through fakePeopleWorld (escaping, $or shape, $in, windows, count-filter === find-filter); flip :445-448
- [x] `src/features/people/components/directory-toolbar.tsx` — server component: GET search form (hidden inputs preserve active filters) + Members toggle + Tags/Joined/Status `<details>` link dropdowns + disabled Age + Clear; every option an `<a href>` from buildDirectoryHref
- [x] `src/features/people/components/directory-toolbar.test.tsx` — renderToStaticMarkup pins: five pills + Clear present, Age disabled with an honest title/aria, option hrefs carry/stack params, tag rows reflect selection
- [x] `src/features/people/components/directory-table.tsx` — pagination hrefs take the filter set as a prop and swap only `page`
- [x] `app/(shell)/people/page.tsx` — parse filters, pass to listPeoplePage + toolbar + table; header count = filtered total; filtered zero-state row
- [x] `src/people-page.test.ts` — flip :225-262 href pins; pin filter wiring (q/status/tag/joined reach listPeoplePage) + zero-state copy
- [x] `src/components/ui/top-nav.tsx` — the pill input becomes a GET form to /people (`name="q"`), keeping PILL_CLASS + placeholder + aria-label
- [x] `src/components/ui/top-nav.test.tsx` — flip :96-104: form action/method + input name asserted; placeholder + bg-search-pill kept

**Acceptance Criteria:**

- Given stacked filters on /people, when the page renders, then rows intersect them, header count/range/pagination derive from the filtered set, and every href preserves the active params (FR-6)
- Given any admin route, when the top-nav pill is submitted with text, then `/people?q=<text>` loads filtered with the count updated (FR-2, FR-6)
- Given a deep-linked `/people?q=…` (E8 dashboard consumption), when loaded, then the search applies and the URL is shareable (FR-37)
- Given the Age pill, when rendered, then it is visibly disabled with an honest "no age data yet" affordance — never a fake filter (slot doctrine)
- Given the five gates, when run one at a time, then lint/typecheck/unit/build are green with the flipped pins and e2e stays 10/10 (crawl unchanged: no query-string routes added)

## Implementation Notes

## Spec Change Log

## Review Triage Log

Round 1 (2026-12-24) — 18 findings: Blind Hunter 15, Edge Case Hunter 2, Verification Gap 1 (pre-verified as filed). Verdicts: 5 false, 3 low rejected, 10 patched in 10 groups; 0 defers, 0 loopbacks (`review_loop_iteration` stays 0).

- **BH-1** (spec `in-review` vs tracker `in-progress` disagree): **false** — the house pattern syncs sprint-status at the review-round commit (2.2's and 2.3's review commits set `review` in exactly that commit); `in-progress` is the correct interim state mid-review (2.3's BH-13 refutation); this story's review commit sets it. No lasting bad outcome.
- **EC-2** (same tracker-stage claim): **false** — same refutation as BH-1; grouped with it at routing.
- **BH-2** (the now-focusable pill keeps `focus:outline-none` with no replacement): **medium → patch G1** — the readOnly+tabindex removal put the input in the tab order while PILL_CLASS still kills the outline: keyboard focus is invisible (WCAG 2.4.7); 2.3's G4 patched the same defect class on the chips with existing token ring classes.
- **BH-3** (the global pill silently drops active filters): **low → patch G5** — real: the top-nav form carries no hidden inputs, so submitting from a filtered /people resets scope; the spec's stacking bullet is scoped to the toolbar form only and a global reset is defensible, but the decision is neither recorded nor pinned. Fix = comment + a pin that the pill form carries no hidden inputs.
- **BH-4** (Members toggle / dropdown summaries are active in color only): **medium → patch G2** — the anchor and `<summary>` carry no aria-pressed/aria-current; a screen-reader user cannot read the toggle state off the control itself (the option rows have aria-current; the state-bearing controls do not).
- **BH-5** (the Age pill's honest reason rides `title` alone): **low → patch G6** — disabled controls' titles are often not exposed to AT, so "No age data yet" is unreachable aurally; the task text said "title/aria" and the aria half is missing.
- **BH-6** (unbounded household `$in`, no projection): **low, rejected** — at v1 scale the array is bounded by household count (hundreds, not 5k) and a broad `q` is crafted; the only fix that bounds the array invents a cap no spec names, and the proposed projection addresses per-doc payload, not the claimed array size.
- **BH-7** ("No q → no households read" is asserted nowhere): **medium → patch G4** — the comment claims the skip but no test observes it; an always-read regression ships green as one extra Assembly-scoped households read per directory request (2.3's G5–G9 pin class).
- **BH-8** (the Tags dropdown could offer dead tags): **false** — listTagSummaries (tags/queries.ts:153-158) routes through listLiveTags, which filters `deletedAt: { $exists: false }` (:90) — the same mechanism that makes 2.3's pills and counts vanish for deleted tags; the dropdown cannot carry a dead vocabulary entry.
- **BH-9** (input and 🔍 submit share `aria-label="Search people"`): **low → patch G7** — AT hears the same name twice for two distinct controls; the submit button needs its own accessible name. (The "one vocabulary" half is false: the handoff PNG mandates "Search…" in the nav pill and "Search people..." in the toolbar respectively.)
- **BH-10** (the fake matcher silently passes unknown filter keys): **low → patch G8** — branchMatches (and `matches`) ignore unhandled keys, so a typo'd key in buildPeopleFilter would match every document in the fake and its pins stay green wrongly; 2.3's G13 patched the same fake-hygiene class (the actions fake throws on unknown collections).
- **BH-11** (brittle attribute-order regex pin): **low, rejected** — a brittle pin fails loudly at gate time and never silently ships a bad state; that is the pin doing its job; restructuring adds helper complexity for developer friction only.
- **BH-12** (five `<details>` can all stay open and cover the table): **low → patch G9** — with zero client JS the menus stack; the native `name` attribute gives mutual exclusivity for free; Escape/outside-click dismissal stays an accepted zero-JS tradeoff (client JS is barred by the spec's Never) and is commented as such.
- **BH-13** (clock-boundary flakiness in the window seeds): **false** — the load-bearing seeds sit 20–170 days outside the 30d window; only the year-window test is ms-sensitive, and only if a run straddles the Jan 1 00:00:00.000 UTC boundary between seed and window computation (sub-millisecond per run). Not a realistic flake source.
- **BH-14** (the zero-state Clear link bypasses buildDirectoryHref): **false** — the spec's own Always bullet defines Clear's target as `/people`; the builder's empty-patch output is byte-identical (`buildDirectoryHref({}) === '/people'`), so no divergence path exists; the hardcoded href IS the spec's shape.
- **BH-15** (nothing pins hidden-input absence): **low → patch G10** — the toolbar test pins active dimensions' hidden inputs but no test pins that inactive ones emit none; a stray always-rendered hidden input would silently carry a dead dimension.
- **EC-1** (a selected tag id missing from the vocabulary has no row to toggle it off): **low, rejected** — the path requires a crafted/stale URL carrying a since-deleted tag id; Clear is the escape; the fix invents a new dropdown row plus honest copy for a dead vocabulary entry — beyond a direct correction.
- **VG-1** (the Joined/Status "All" option hrefs are asserted nowhere): **medium → patch G3** — pre-verified as filed: swapping the rows' patch arg to `{}` (or dropping the rows) regresses a specified per-dimension clear affordance to a no-op with all 541 pins and every gate green; the builder-level pin tests buildDirectoryHref, not the rows' wiring.

## Design Notes

- **Recorded Decision — Age is inert:** grep across src/ and the planning artifacts finds NO birthDate/age field anywhere (PersonDocument schemas.ts:165-191, PersonRow queries.ts:54-76); the PRD names Age as a filter (prd.md:181) but defines no source. Inventing one would fake data (slot-doctrine violation) and adding birthDate to Add Person is an intake-model change belonging to a later story. The pill renders per screen-people.png but disabled with an honest affordance; surfaced to the owner at story close.
- **Recorded Decision — Members toggle + Status dropdown on one `status` param:** the handoff shows both pills (screen-people.png) with ZERO filter interactions in prototype_graph.json (129 interactions, none for search/filter/clear — behavior is 2.4-owned); the PRD names "member type" and "Status" (prd.md:181) while the data model has one vocabulary (PERSON_STATUSES, schemas.ts:31). Members = one-tap toggle for status=member (the roll distinction the PRD glossary draws); Status = full dropdown (All / New Visitor / Member / Inactive per STATUS_LABELS). Stacking both intersects per AC; no second field invented.
- **Joined presets:** `joined` ∈ {30d, 90d, year, last-year} → joinedAt $gte windows in UTC at request time (year = Jan 1 this year; last-year = the previous calendar year); All = absent. No date-picker UI invented (none designed).
- **Search shape decision (M4 gap):** regex `$or` over firstName/lastName/phone + household-name→ids resolution — no Atlas text index (new infra; the architecture review-rubric.md:58 records NFR-P1 as bound nowhere, so 2.4 owns the choice). At 5k members an escaped-substring scan is milliseconds; the ≤500ms claim is a live manual check, not a unit pin. Sort stays joinedAt:-1.
- **Links-as-options toolbar:** native `<details>` + `<a href>` gives dropdowns, multi-select tag toggling and deep-linkability with zero client JS (the repo has no interaction-test infra; renderToStaticMarkup is the pin surface). The search form carries hidden inputs for active filters so `q` stacks instead of replacing.
- **Tags ANY-of within the dimension, AND across dimensions** — the AC's "filters intersect" reads as across-dimension intersection; multi-select within Tags is OR (a member tagged Youth OR Choir matches).

## Verification

**Commands:**
- `corepack pnpm lint` -- expected: 0 errors (hex ban + zones intact)
- `corepack pnpm typecheck` -- expected: 0 errors
- `corepack pnpm test` -- expected: all green including flipped pins + new toolbar/query pins
- `corepack pnpm build` -- expected: exit 0, /people ◐ PPR
- `corepack pnpm test:e2e` -- expected: 10/10, /people crawled anonymously → 3xx (no query-string routes added)

**Manual checks (live path, operator):**
- Sign in (staff@logoschm.test) → /people: search "osei" → rows + count narrow; pagination page-2 href keeps `q`
- Stack status=Member + a tag + joined=30d → intersection; Clear → full register
- From /tags, type in the top-nav pill → lands on /people?q=… filtered
- Crafted URL /people?q=%5C&status=zzz&tag=bad → defaults, no 500
- Live exact-name search at seeded scale feels instant (the ≤500ms claim)
