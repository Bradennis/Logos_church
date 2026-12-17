---
title: '1.4 Admin shell — top nav, wordmark, search pill presence'
type: 'feature'
created: '2026-12-17'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
baseline_commit: '39ab58cc5a4f0a27972901321cf9264cec9041ce'
context: ['design-handoff/AGENTS.md', 'design-handoff/screens/screen-dashboard.png']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The app has no admin chrome: a placeholder dashboard, no `(shell)` layout, no nav, wordmark, or search pill, and no `components/ui` button/KPI system — FR-2 / UX-DR2–DR4 are unbuilt, so nothing is one click away anywhere.

**Approach:** A new `app/(shell)/layout.tsx` server layout composes a token-only top nav (64px `--color-indigo-900`; wordmark "Logos" left → `/dashboard`; 8 items in handoff order; active = white text + 4px `--color-gold` underline via a `usePathname` client component; right: static search-pill field `#322C6B` + 40px avatar with best-effort session-user initials), a new `src/components/ui/` (buttons primary/gold/secondary/danger + KPI-card per UX-DR3/DR4), and a guarded `/ui` visual test page under `(shell)`.

## Boundaries & Constraints

**Always:**

- Token-only styling: every color/geometry via `@theme` tokens + existing CSS vars. The single new hex is `--color-search-pill: #322C6B` added to `app/globals.css` @theme — a documented handoff exception (no token file contains it).
- Nav item order per the handoff PNG: Dashboard, People, Tags, Groups, Events, Contributions, Follow-Ups, Forms. (The epics' prose list orders Contributions earlier; the handoff is the frozen ground truth per root AGENTS.md.)
- Wordmark reads "Logos" (root override of the handoff's "Logo") and links to `/dashboard`.
- `(shell)` covers admin light routes only; `/ops` and `/login` stay chrome-less per their groups; no `data-theme` is ever set here (1.5 owns dark).
- Search pill is presence only: a static "Search…" field, no behavior, no handler (Story 2.4).
- Nav targets: all 8 items carry correct hrefs to their Epic 2+ routes; until those stories land, a click reaches Next's authenticated 404 — no placeholder pages (owner decision 2026-12-17).
- Avatar is decorative best-effort: a failed session read → neutral placeholder, never blocks render, never a security gate (1.3's guard remains the only auth gate).
- KPI money demo text on the test page is a static `GH₵ ` string (root currency override); `core/money.formatCedis` arrives in 1.7 — no money-render logic here.

**Never:**

- Edit `design-handoff/` (frozen ground truth).
- Place hex literals outside `app/globals.css` (eslint bans them, arbitrary values included).
- Build search behavior, modals, real data fetching, or Epic 2+ route pages.
- Set `data-theme`, dark styles, or Space Grotesk in the shell (1.5's territory).
- Weaken or wrap the 1.3 guard/proxy/crawl files.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Active state — exact | pathname `/dashboard` | Dashboard item white + 4px gold underline; other 7 inactive | N/A |
| Active state — nested | pathname `/people/123` (future route) | People item active via segment-prefix match | N/A |
| Active state — unrelated | pathname `/ui` | No nav item active (test page is not one of the 8) | N/A |
| Avatar — valid session | layout render, session present | 40px avatar, session user initials (name → email local-part fallback) | N/A |
| Avatar — read fails | getSession throws/absent in layout | Neutral placeholder avatar; page renders fully; no 500 | catch → placeholder; guard already gated the route |
| Pill | any admin route | Static `--color-search-pill` field, "Search…" placeholder, no interaction | N/A |
| Wordmark | click "Logos" | Client-navigates to `/dashboard` (graph: all 9 admin screens) | N/A |
| /ui crawl | anonymous GET `/ui` | Auto-derived by the 1.3 crawl → 3xx `/login` | N/A |

</frozen-after-approval>

## Code Map

- `app/layout.tsx` — root layout: Sora/Space Grotesk fonts, `body.bg-page`; do not change.
- `app/(shell)/dashboard/page.tsx` — placeholder; L1 comment reserves the shell for 1.4; its `main.mx-auto max-w-[var(--content-max)]` wrapper moves to the new layout (page keeps placeholder content as children).
- `app/(ops)/ops/page.tsx`, `app/(auth)/login/page.tsx` — chrome-less; do not change.
- `app/globals.css` — @theme L19–50 (`--color-indigo-900` #211C4F, `--color-gold` #D9A22B, page/card/line, radius set), `:root` `--topbar-h: 64px` / `--content-max: 1440px` L53–57; add `--color-search-pill` here (only hex-legal file).
- `src/features/auth/components/login-form.tsx` — the repo's only `'use client'`; hoisted class-string consts (L24–26), primary button `rounded-control bg-indigo-700 hover:bg-indigo-900` (L34) — mirror this pattern.
- `eslint.config.mjs` — hex rule L20–55 (all non-test TS/JS, unanchored — catches arbitrary values); zones L64–83 cover `src/core|features|migration` only → `src/components/ui/` is unrestricted.
- `vitest.config.ts` — src-only include (component tests colocate under `src/`), `@` alias present (added in 1.3).
- `e2e/auth-crawl.spec.ts` — `deriveRoutes()` L52–67 strips `(groups)` → `/ui` auto-joins anonymous coverage; staleness guard L70–77 unaffected.
- `design-handoff/AGENTS.md` — L53–56 shell chrome, L57 buttons, L59 KPI pattern, L66–70 type scale. `design-handoff/screens/screen-dashboard.png` — visual ground truth (nav order, "Search…" placeholder, "PA" avatar, indigo money figures — the KPI accent; gold appears only in the chart bars and the serving-needs line). `design-handoff/prototype_graph.json` — wordmark → /dashboard on all 9 admin screens; no pill/avatar interactions (static per graph).
- `design-handoff/tokens.css` — L12 indigo-900, L16 gold, L24–25 geometry vars. `#322C6B` exists in NO token file (nearest: brand indigo-800 #2A2560 — not the spec'd value).
- `ARCHITECTURE-SPINE.md` L190 `(shell)/` = admin light layout; L199 `src/components/ui/` = shell + modal primitives + kpi-card; L222 maps Shell/nav/theming → `app/(shell)` + `components/ui` (AD-12, NFR-X1).
- Next 16 docs: `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/layout.md` (group conventions L143), `.../02-components/link.md`, `.../04-functions/use-pathname.md` (+ `use-selected-layout-segment(s).md`).
- 1.3 carry-overs: the guard fronts all routes (nav renders post-auth only); prefetch amplification (8-item nav × `getSession`) is recorded in 1.3's Design Notes — hardening is 9.4; the layout's avatar read adds one more `getSession` per authenticated navigation — same accepted posture.
- `reconcile-design-handoff.md` L8 + L48–68 — shell chrome spec + per-screen nav order (People, Tags, Groups, Events, Contributions, Follow-Ups, Forms).

## Tasks & Acceptance

**Execution:**

- [x] `app/globals.css` — add `--color-search-pill: #322C6B` to @theme with a one-line handoff-exception comment.
- [x] `src/components/ui/nav.ts` + `nav.test.ts` — `NAV_ITEMS` (label+href, handoff order) + pure `isActive(pathname, href)` segment-prefix matcher; unit tests: exact, nested prefix, unrelated, case-sensitivity, root.
- [x] `src/components/ui/top-nav.tsx` — `'use client'` (`usePathname`): 64px indigo-900 bar; wordmark "Logos" → `/dashboard`; 8 items (active = white text + 4px gold underline); right: static pill field + 40px avatar (initials prop from the layout).
- [x] `src/components/ui/button.tsx` — UX-DR3 variants: primary (indigo-700/white), gold (#D9A22B + dark ink), secondary (card fill + line border), danger (danger text); token classes only; variant→class map pure + colocated test.
- [x] `src/components/ui/kpi-card.tsx` — UX-DR4: 12px/600 uppercase letterspaced label → 28px/700 number (tabular-nums, accent for money) → 13px delta (success/warning/danger).
- [x] `app/(shell)/layout.tsx` — server layout: best-effort `getSession` → initials (name → email local-part → neutral); `TopNav` + content wrapper `mx-auto max-w-[var(--content-max)]`; never throws on avatar-read failure; no `data-theme`.
- [x] `app/(shell)/dashboard/page.tsx` — reduce to placeholder content (wrapper moves to the layout).
- [x] `app/(shell)/ui/page.tsx` — visual test page: all four button variants, KPI-card examples (static `GH₵ ` money string, delta lines), card-styled surface (`bg-card rounded-card border-line`); guarded route.
- [x] Implementation Notes — append the live-verification checklist (authenticated: nav on every admin route, active state, wordmark, pill, avatar initials; PNG side-by-side vs `screens/screen-dashboard.png`; `/ops` + `/login` unchanged) before review handoff.

**Acceptance Criteria:**

- Given any admin route renders authenticated, when the shell mounts, then the top nav shows wordmark "Logos" + all 8 items in handoff order + search pill + 40px avatar; the active item shows white text + 4px gold underline.
- Given nav/wordmark clicks, when the target exists (`/dashboard`), then client navigation lands correctly; the 7 not-yet-built items reach their Epic 2+ routes' authenticated 404 until those stories land (owner decision).
- Given `/ui`, when rendered, then all four button variants + the KPI-card pattern render token-only per UX-DR3/DR4; PNG side-by-side fidelity is logged in Implementation Notes.
- Given the avatar session read fails, when the layout renders, then a neutral avatar shows, the page renders fully, and no 500 occurs (guard remains the gate).
- Given the 1.1/1.3 gates, when `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm test:e2e` run, then all exit 0 (the crawl now includes auto-derived `/ui`).

## Implementation Notes

- **2026-12-17 — implementation landed.** Files: `app/globals.css`
  (`--color-search-pill: #322C6B` in @theme + handoff-exception comment);
  `src/components/ui/nav.ts` + `nav.test.ts`; `src/components/ui/top-nav.tsx`;
  `src/components/ui/button.tsx` + `button.test.ts`; `src/components/ui/kpi-card.tsx`;
  `src/components/ui/initials.ts` + `initials.test.ts` (ADDED beyond the task list:
  the avatar derivation is pure so the I/O matrix's name → local-part → neutral
  chain is unit-pinned under the src-only vitest include; the layout consumes it);
  `app/(shell)/layout.tsx`; `app/(shell)/dashboard/page.tsx` (reduced);
  `app/(shell)/ui/page.tsx`.
- **cacheComponents wiring:** the layout's session read sits behind its own
  `<Suspense>` boundary (layout.md's requirement under `cacheComponents`), fallback
  `<TopNav initials={null} />`. Build output confirms the contract: `/dashboard` and
  `/ui` prerender as `◐ Partial Prerender` — the static shell (full nav) streams
  first and the session-driven avatar swaps in after hydration. Observed live:
  neutral avatar at first paint, initials after the stream swaps.
- **Gates (final tree, 2026-12-17):** `pnpm lint` 0 · `pnpm typecheck` 0 ·
  `pnpm test` 0 (109 tests / 11 files; new: nav, initials, button) · `pnpm build` 0
  with MONGODB_URI reachable AND 0 with a dead URI override (1.1 boot gate posture) ·
  `pnpm test:e2e` 0 in both postures (6 tests; `/ui` auto-derived into the anonymous
  crawl, first hop 3xx → `/login`).
- **PNG-read values (text-unspecified; logged per spec):** wordmark 24px/700
  (scale lg) white — first pass used 20px and was corrected after side-by-side;
  inactive nav `text-indigo-200`, active white + `border-b-4 border-gold` +
  `aria-current="page"`; search pill `rounded-control` (PNG shows a ~10px-radius
  field, not a full stadium), 36px tall × 208px wide, `placeholder:text-indigo-200`;
  avatar bg `bg-indigo-500` (PNG circle matches the indigo family — reused, no
  second hex), neutral state `bg-indigo-700`.
- **Live verification (real Chromium vs `next start`, authenticated as
  `story14-verify@logoschm.dev` — a verification staff user created via
  `pnpm seed:staff` during this run; owner may prune):**
  - [x] `/dashboard`: wordmark "Logos" → `/dashboard`; 8 items in handoff order;
        Dashboard active (white + 4px gold underline), other 7 inactive; computed
        bar 64px `rgb(33,28,79)`; pill static (`readOnly`, out of tab order) on
        `rgb(50,44,107)` = `--color-search-pill`; 40px avatar with initials.
  - [x] `/ui`: all four button variants + KPI cards (success/warning/danger deltas,
        accent money) render token-only; no nav item active; money strings static
        `GH₵ ` with the thin space (U+2009, verified by codepoint).
  - [x] Wordmark click from `/ui` client-navigates to `/dashboard`.
  - [x] `/ops` authenticated: no shell chrome (no Primary nav, no wordmark link);
        `/login` anonymous: unchanged 200.
  - [x] Anonymous `/ui`: 3xx → `/login` (crawl first-hop pin + browser follow-through).
  - [x] PNG side-by-side vs `design-handoff/screens/screen-dashboard.png` at 1440px:
        nav order, active underline, pill geometry and avatar match; remaining
        deltas are nav item spacing (slightly wider than the PNG, within reasonable
        fidelity) and the avatar initials (session data, not design data).
- **Observations (pre-existing, out of scope):** every HTML page logs a
  `/favicon.ico` 404 in the console (no icon file in `app/`; the AD-10 crawl does
  not cover it). The live-check driver scripts are throwaways in the OS temp dir,
  not part of the repo e2e suite.
- **2026-12-17 — step-03 verification gaps closed (review round 0).**
  - **Render pin:** added `src/components/ui/top-nav.test.tsx` — `renderToStaticMarkup`
    from the already-pinned react-dom with `next/navigation`/`next/link` mocked
    (no new dependencies; vitest's src-only include already covers `.tsx`). Pins the
    rendered HTML for: wordmark "Logos" → `/dashboard`; the 8 labels in handoff
    order; exact-match AND nested-prefix active item = white + gold-underline classes
    + `aria-current="page"` with the 7 idle items on idle classes; `/ui` leaves every
    item idle; pill `readOnly` + `tabindex="-1"` + placeholder "Search…" +
    `bg-search-pill`; avatar renders the given initials and the neutral variant on
    null. Closes committed pins for the matrix rows wordmark / pill /
    avatar-valid (previously only the throwaway live script proved them).
  - **Fail-path live force (matrix row "Avatar — read fails"):** forced twice against
    fresh `next start` instances. (1) Valid session cookie + dead `MONGODB_URI`:
    first hop **307 → /login** after the guard's ~30s mongo server-selection stall
    (server log carries 1.3's `guard_session_validation_failed` breadcrumb),
    follow-through 200 at `/login`, **no 500**. (2) Dangling user doc (session +
    account alive, user deleted, scoped by ObjectId): same **307 → /login**.
    Conclusion: better-auth's `getSession` resolves null when the user row is
    missing, and the guard re-validates with the same `getSession` milliseconds
    before the layout's read — a layout-side read failure cannot slip past the
    1.3 guard (frozen fail-closed). The layout's `catch → neutral` is therefore
    defense-in-depth for mid-request transients (e.g. the `MongoTopologyClosedError`
    shape the dead-URI server logged), exactly the ordering the matrix's
    error-handling column encodes ("guard already gated the route"). The
    neutral-avatar render behind an authenticated 200 IS verified live — as the PPR
    first paint (the static shell streams the Suspense fallback
    `<TopNav initials={null} />` at 200 before the initials swap in) — and is
    pinned deterministically by the render test. The literal "200 + neutral avatar
    at `/dashboard` with a dead DB" is unreachable without weakening the frozen
    guard (spec Never rule), so it is documented instead of asserted.
  - **Trailing newlines:** all 12 code/spec files added or edited by this story
    shipped WITHOUT a trailing LF (byte-verified: last byte `}`/`)`), including the
    regression on `app/(shell)/dashboard/page.tsx`. Appended LF to every one and
    re-verified last byte = LF. Root cause: the writing tool strips trailing
    newlines; every file written afterwards is byte-checked for the same.
  - **Atlas hygiene:** transient verification staff artifacts deleted, scoped
    strictly by userId (ObjectId — better-auth's adapter stores `_id`/`userId` as
    ObjectIds): 6 session docs + 1 account doc; the user doc fell in the
    dangling-user experiment above. Post-delete counts for the id are 0 in
    user/session/account/verification. The 1.2 accounts are untouched for the
    owner's own viewing.
  - Gates on this tree: `pnpm test` exit 0 (117 tests / 12 files). Full gates
    re-run by the reviewer on their side.
- **2026-12-17 — orchestrator typecheck repair (step-03).** The first commit's
  `top-nav.test.tsx` link mock typed its props `Record<string, unknown>`, so
  `children` reached `createElement` as `unknown` — vitest (esbuild, no typecheck)
  and eslint passed, but `tsc --noEmit` failed (TS2769). Fixed with a type-only
  `ComponentProps<'a'>` annotation; typecheck/lint/test re-ran green (117/117),
  trailing LF re-verified. Full gates on the final tree (orchestrator run):
  lint 0 · typecheck 0 · test 0 · build 0 with the dead-URI posture (`/dashboard`
  and `/ui` register as `◐ Partial Prerender`, `ƒ Proxy (Middleware)` intact) ·
  test:e2e 0 (6/6; `/ui` auto-derived into the anonymous crawl).

## Spec Change Log

- 2026-12-17: Review round 1 applied (21 findings: 4 patch groups, 1 defer group, 7 rejected, 3 disproved, 1 orchestrator sync): built-CSS token↔utility probe (`e2e/search-pill-css.spec.ts`), kpi-card render pin, bar-chrome pin, code-point-safe initials extraction, comment-space fix; Code Map money-accent erratum (the PNG's KPI accent is indigo, not gold — the implementation was correct); tracking synced to review. No frozen-section changes. No `intent_gap`/`bad_spec` — no loopback; `review_loop_iteration` stays 0.

## Review Triage Log

**Round 1 — post-implementation review (2026-12-17).** Three fresh-context layers over the staged diff (`39ab58c..ffe4bf2`): BH = blind hunter (14 findings), EC = edge-case hunter (3), VG = verification-gap (2 filed + 2 "Other findings"). First pass on this spec — no prior rows, no `carried`. Verdicts rendered against the committed code; the PNG money-accent and comment-space facts settled by direct PNG read + byte-check (2026-12-17).

| # | Finding (layer) | Verdict | Evidence & route |
|---|-----------------|---------|------------------|
| BH1 | Code Map calls the PNG's KPI money figures "gold", so the implementation's indigo accent looks like a bug to a future reader | true, low → rejected (spec-edit fix) + orchestrator erratum | Verified by reading `screen-dashboard.png` directly: $128,540 / $1.24M render indigo (indigo-700 family); gold appears only in the chart bars and the "8 servers needed" line. Implementation matches ground truth; the Code Map line is the error. Rules reject findings whose fix edits this build's spec → Code Map corrected as an orchestrator erratum + Spec Change Log entry. Group A (BH1+BH2+VG-O1). |
| BH2 | PNG-read log omits the money-accent decision it was created to capture | true, low → rejected | Fix = Implementation Notes edit (spec edit → rejected per rule); `kpi-card.tsx`'s own comment documents the accent; the Code Map erratum removes the misleading line. Group A. |
| BH3 | `kpi-card.tsx` is the only primitive without a colocated test (tone map, money toggle, delta-absent unpinned) | true, low | **Group D → patch** (render-pin via the existing `renderToStaticMarkup` precedent, no new deps). |
| BH4 | `text-[28px]`/`text-[13px]`/`leading-9` breach the token-only Always rule, undocumented | false | The rule targets color/geometry drift (AD-12 bans re-derived colors); 28/700 and 13px are the handoff type-scale values verbatim (handoff AGENTS.md "28/700 big numbers"; UX-DR4's 13px delta) — not re-derived; Tailwind's scale has no 28/13 step, so arbitrary values are the faithful realization; leading-9 is the standard 36px line-height for a 28px face. No drift, no harm. |
| BH5 | No committed e2e of the authenticated shell; live checks ran through throwaway scripts | true, medium | **Group B → defer** with VG1 (see VG1 row). |
| BH6 | Render pin doesn't pin the bar chrome / wordmark styling (bar color, 64px height, 24/700 wordmark) | true, low | **Group D → patch** (three assertions in `top-nav.test.tsx`). |
| BH7 | Pill a11y: `focus:outline-none` with no replacement; readOnly + tabIndex -1 announced as an interactive control that does nothing | true, low → rejected | Transient presence-only state (2.4 owns behavior); the control matches what is visible on screen; no strictly better fix (dropping the label or aria-hidden-ing a visible field is worse; focus-ring work on a decorative non-focusable field is complexity). Mild SR confusion until 2.4. |
| BH8 | Avatar fully absent from the a11y tree with no documented rationale | true, low → rejected | Decorative best-effort posture is recorded (Design Notes); initials are ambiguous identity, not information; AT suppression of a decorative chip is standard practice; reaching AT with the user's name is a product/branding decision for 2.4+. No fix strictly better. |
| BH9 | No responsive/overflow story: non-wrapping bar clips at narrow widths; no matrix row; no story owns it | true, low | **Group E → reject** with EC1 (see EC1 row). |
| BH10 | Nav inner `px-6` vs content `px-8`: left edges misalign | true, low → rejected | Cosmetic 8px offset visible only below the 1440px design width; the PNG records no nav padding; any change is a guess without ground truth. |
| BH11 | Process drift: frontmatter/sprint-status still `in-progress` during review; triage/change logs empty | partly true, low | Frontmatter `in-review` flip is uncommitted by design (step-04 no-`git add`); logs fill from this step. Real part: `sprint-status.yaml` not synced to `review` before review ran (yaml header: Dev moves first) → orchestrator syncs now (working tree; rides the round commit). |
| BH12 | `initials.ts`: unreachable `?? ''` after `split('@')[0]`; `charAt(0)` yields non-letter initials for digit/symbol tokens | true, low | **Group F → patch** with EC2 (code-point-safe extraction + dead-code removal + fixture; letter-type guard NOT added — branch complexity, worst case an exotic glyph in a decorative chip). |
| BH13 | Hover treatments (`hover:bg-amber`, `hover:bg-frost-100`) are unlogged design decisions | false | No bad outcome: hovers are token-only and follow the repo's established hover pattern (login-form's `hover:bg-indigo-900`); the handoff is silent on hover; `--color-amber` == `--color-warning` value duplication is pre-existing in the frozen 1.1 token file, not introduced here; the proposed logging fix is a notes edit (spec edit → rejected per rule). |
| BH14 | Code Map/PNG placeholder "Search…" vs PNG's "Search..." (three periods) | false | U+2026 renders as three dots — visually indistinguishable from three periods at any practical size; handoff acceptance is "reasonable fidelity", not glyph identity; no functional or visual harm; the Code Map wording fix would be a spec edit (rejected per rule). |
| EC1 | Viewport narrower than the bar row: pill/avatar pushed off-screen or text wraps out of the 64px bar | true, low | **Group E → reject**: estimated row width (~1010px) fits NFR-A1's target devices (church laptops ≥1280px); the handoff has no narrow-width spec and no story owns responsive nav repo-wide; fix = product-level breakpoint/collapse decision, more than a direct fix. |
| EC2 | Name token starting with an astral code point: `charAt(0)` yields a lone surrogate → replacement glyph in avatar | true, low | **Group F → patch** with BH12 (`Array.from` code-point-safe first char + surrogate fixture). |
| EC3 | `Button` appends caller `className` after variant classes; conflicts resolved by stylesheet order, not prop order | true, low → rejected | No caller demonstrates conflict (the /ui page passes none); append-after-variant is standard Tailwind practice; `twMerge` would add a dependency (public surface); a doc comment fixes nothing the code gets wrong. |
| VG1 | Shell layout's TopNav mount + session→avatar wiring execute under no repo test; demos: dropping the Suspense block ships without a top bar, `sessionInitials(session)` miswire typechecks to a permanently neutral avatar, dropping try/catch 500s every shell route — all gates green | true, medium | Filed pre-verified. **Group B → defer**: pre-existing harness constraints (vitest src-only; e2e anonymous-only by zero-DB design; layout is an async server component) exposed by this story; reachable pins (`top-nav.test.tsx`) cover the component, not the composition; closing needs a repo-level test-infra decision (authenticated-e2e credential contract — first filed as an owner option in the 1.3 review, not adopted). Settling decision recorded in deferred-work. |
| VG2 | Pill token→utility mapping pinned only by class-string assertion: renaming `--color-search-pill` makes Tailwind silently emit no `.bg-search-pill` (unknown utilities are not build errors); invisible pill on every admin route, every gate green | true, medium | Filed pre-verified. **Group C → patch**: DB-free anonymous build-output probe (crawl's static-asset precedent) asserting the served global CSS contains the utility/variable. |
| VG-O1 | Code Map "gold money numbers" vs PNG indigo (matches implementation) — pre-verified | true, low | Same fact as BH1 → **Group A** (erratum handling above). |
| VG-O2 | `ui/page.tsx` comment quotes the money prefix with a regular space (byte-verified U+0020 after the UTF-8 ₵) while the constants carry U+2009 — copying from the comment reintroduces the wrong space | true, low | **Patch** (direct: fix the quoted space or reword to avoid the quote). |

**Groups & routes:** A = BH1+BH2+VG-O1 (money-accent documentation) → rejected per the spec-edit rule + orchestrator Code Map erratum + change-log entry (no code change). B = BH5+VG1 (layout composition unpinnable) → defer, medium. C = VG2 (token→CSS silent break) → patch, medium. D = BH3+BH6 (UI pin asymmetry) → patch, low. E = BH9+EC1 (responsive bar) → reject, low. F = BH12+EC2 (initials extraction) → patch, low. Single: VG-O2 → patch, low. Rejected: BH4, BH7, BH8, BH10, BH13, BH14, EC3. BH11 → orchestrator tracking sync (no code). No `intent_gap`/`bad_spec` → no loopback; `review_loop_iteration` stays 0.

## Design Notes

- **Nav-order tie-break:** epics.md L280's prose lists Contributions before Tags; the handoff PNG + the reconcile's per-screen listings agree on …Tags, Groups, Events, Contributions…. Root AGENTS.md: the app is built to match the handoff → PNG order wins; review must not "fix" it back to the prose order.
- **#322C6B token:** the handoff names a color no token file contains; globals.css @theme is the only hex-legal mechanism (eslint rule), so `--color-search-pill` is this story's single sanctioned hex addition. Avatar bg: read from the PNG during implementation; if it matches an existing indigo-family token, reuse it — no second hex.
- **Avatar best-effort:** a decorative read only; 1.3's guard stays the sole auth gate; the extra `getSession` per authenticated navigation extends 1.3's recorded prefetch-amplification posture (hardening 9.4).
- **Test page at `/ui`:** under `(shell)` → authenticated + auto-joined by the crawl (no public surface); dev-facing, not in the nav.
- **Money demo strings:** static `GH₵ ` text on the test page; 1.7's `formatCedis` becomes the renderer for real data later — do not pre-build money logic.

## Verification

**Commands:**

- `pnpm lint` -- expected: exit 0 (no hex outside globals.css; zones clean)
- `pnpm typecheck` -- expected: exit 0
- `pnpm test` -- expected: exit 0 incl. new nav/button unit tests (vitest stays src-only)
- `pnpm build` -- expected: exit 0 with `MONGODB_URI` unreachable (1.1 boot gate)
- `pnpm test:e2e` -- expected: crawl green against fresh build+start; `/ui` auto-derived → 3xx `/login`; the existing 6 tests unchanged

**Manual checks (live, Atlas — appended to Implementation Notes):**

- Sign in as seeded staff → `/dashboard` + `/ui` render with the full nav; active item white + 4px gold underline; wordmark "Logos" → `/dashboard`; pill static; avatar shows initials
- `/ops` and `/login` render unchanged (no chrome leakage)
- Side-by-side PNG comparison vs `design-handoff/screens/screen-dashboard.png`; deviations logged (wordmark size/weight, pill radius/height, avatar bg are read from the PNG — unspecified in text)
