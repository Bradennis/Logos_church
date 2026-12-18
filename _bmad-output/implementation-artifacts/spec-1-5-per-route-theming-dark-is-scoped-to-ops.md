---
title: '1.5 Per-route theming — dark is scoped to /ops'
type: 'feature'
created: '2026-12-17'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
baseline_commit: 'c7f39ea1b993b7873a24ce472c3d6c7d615dcebd'
context: ['design-handoff/AGENTS.md', 'design-handoff/screens/screen-ops-center-remix.png']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** FR-3 requires /ops to render dark "Electric Ink" and every other route light "Midnight Frost", always. The frozen token file has carried the dark block and `@custom-variant dark` since Story 1.1 ("wired in Story 1.5"), but nothing sets `data-theme` — the dark theme is dead CSS and /ops is an unthemed placeholder.

**Approach:** Create the missing `app/(ops)/layout.tsx` that wraps its subtree in `data-theme="dark"` (re-declaring the root body's surface classes so the swapped custom properties resolve inside), reduce the /ops page to a token-only dark probe render, and enforce the scope invariant — `data-theme` only in that one layout — via a lint rule plus CI pins that run anonymously.

## Boundaries & Constraints

**Always:**

- FR-3: /ops dark, every other route light, always; tokens only — zero hex outside `app/globals.css` (existing lint).
- `data-theme="dark"` appears in exactly one file: `app/(ops)/layout.tsx`.
- The frozen `[data-theme="dark"]` block and `@custom-variant dark` in `app/globals.css` are read-only here (1.1 freeze).
- Root layout stays theme-agnostic: no `data-theme` knowledge above the route groups.
- The /ops probe render is token-only and minimal; Epic 8 (8.3) replaces its content and owns the ops chrome bar seen in the handoff PNG.
- Owner decision (2026-12-17): epic-1's computed-token-diff e2e obligation is satisfied by anonymous spirit-level pins — DOM-injected token flip + layout source-scan + lint probe; the literal route-vs-route diff defers to the owner's test-infra decision (deferred-work entry).

**Never:**

- No hex literals or eye-derived colors anywhere (AD-12); no editing the frozen dark block.
- No `data-theme` in `(shell)`, `(auth)`, the root layout, or any page file.
- No /ops content build-out (timeline, ledger, heatmap, prayer wall) — Epic 8.
- No shell TopNav on /ops — the PNG's ops bar is separate dark chrome (8.3).
- No app-wide dark mode or theme toggle; dark is route-scoped in v1.
- No DB or credentials in CI e2e (1.3 zero-DB posture).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Authenticated /ops render | (ops) layout wraps subtree with `data-theme="dark"` | dark tokens live: page `#0A0C12`, card `#151A24`, Space Grotesk via the `--font-ui` swap, lime/violet accents resolvable | N/A |
| Any non-(ops) route | `(shell)/*`, `(auth)/login`, unknown path | no `data-theme` anywhere in the rendered DOM; light Midnight Frost tokens | N/A |
| `data-theme` outside the (ops) layout | any app tsx/js sets the attribute | ESLint error (same mechanism as the hex ban) | N/A |
| Dark-block liveness | browser computes `--color-page` / `--font-ui` with and without `data-theme="dark"` on an element | values flip `#E9EFF7` ↔ `#0A0C12` and Sora ↔ Space Grotesk — proof the frozen CSS is live, not dead | N/A |

</frozen-after-approval>

## Code Map

- `app/globals.css` L17, L65-78 -- `@custom-variant dark` + frozen `[data-theme="dark"]` Electric Ink block ("wired in Story 1.5"); read-only.
- `app/layout.tsx` L31-33 -- root: both fonts loaded; body carries `bg-page font-ui text-ink-900` (light values resolve here); stays untouched.
- `app/(ops)/ops/page.tsx` -- placeholder; its comment already delegates `data-theme` to the (ops) layout; becomes the probe render.
- `app/(shell)/layout.tsx` -- light shell (1.4); must gain no data-theme.
- `eslint.config.mjs` L40-55 -- hex-ban `no-restricted-syntax` block + test-file exemption: precedent for the new data-theme scope block (and its (ops) override).
- `src/core/env.test.ts` L64-90 -- `new ESLint().lintText` probe precedent for proving flat-config rules.
- `e2e/auth-crawl.spec.ts` L76 -- /ops is a known guarded route; the suite is anonymous + zero-DB by design (do not weaken).
- `e2e/search-pill-css.spec.ts` -- served-asset fetch precedent, if a CSS-side pin is wanted.
- `design-handoff/screens/screen-ops-center-remix.png` -- /ops ground truth: near-black ops chrome bar (wordmark, OPS CENTER, live dot, violet avatar), NOT the indigo shell nav; content is Epic 8.

## Tasks & Acceptance

**Execution:**

- [x] `app/(ops)/layout.tsx` (new) -- wrapper `<div data-theme="dark">` around children, re-declaring the root body's surface classes (`min-h-screen bg-page font-ui text-ink-900`) so swapped custom properties resolve inside the subtree.
- [x] `app/(ops)/ops/page.tsx` -- replace the placeholder with a token-only dark probe: `font-ops` heading, card surface with `border-line`, ink-900/ink-600 text, lime + violet accent chips, success/warning/danger samples; no hex, no ops content.
- [x] `eslint.config.mjs` -- add a `no-restricted-syntax` block banning `data-theme` (JSXAttribute name + string literal) across `app/**`; an override block for `app/(ops)/layout.tsx` re-declares only the hex selectors so the ban survives there.
- [x] `e2e/theming.spec.ts` (new, anonymous + DB-free) -- (a) source-scan: among `app/**/layout.tsx` only `(ops)` contains `data-theme`; (b) lint probe (env.test.ts precedent): a virtual `app/(shell)/layout.tsx` carrying the attribute lints error, `app/(ops)/layout.tsx` does not; (c) computed-token flip: fetch served `/login`, read `getComputedStyle` for `--color-page`/`--card`/`--font-ui`, set `data-theme="dark"` on documentElement, re-read, assert the frozen dark values.
- [x] Implementation Notes -- append the live-check checklist (authenticated: /ops dark surfaces + Space Grotesk, /dashboard + /login light unchanged, no nav regression) before review handoff.

**Acceptance Criteria:**

- Given an authenticated staff session, when visiting /ops, then the render is dark Electric Ink (near-black surfaces, Space Grotesk) while every light route keeps Midnight Frost.
- Given the zero-DB CI posture, when `pnpm test:e2e` runs, then all theming pins pass with no database and no credentials.
- Given a future layout that sets `data-theme` outside `(ops)`, when lint or the e2e suite runs, then it fails loudly.

## Implementation Notes

- 2026-12-17 (Story 1.5 implementation): all five execution tasks landed.
  - `app/(ops)/layout.tsx` (new): `<div data-theme="dark">` wrapper re-declaring the root body's `min-h-screen bg-page font-ui text-ink-900`; the only `data-theme` in the app.
  - `app/(ops)/ops/page.tsx`: token-only dark probe (font-ops heading, card + border-line surfaces, ink-900/600/400 text, lime/violet chips, success/warning/danger samples). The accent chips use arbitrary-value `var()` references (`bg-[var(--color-accent-lime)]` and `bg-[var(--color-accent-violet)]`): those tokens exist only in the frozen dark block (no `@theme` key), so no plain utility is generated — the var() reference stays token-only (AD-12) and flips with the theme.
  - `eslint.config.mjs`: hex selectors factored into `HEX_BAN` (single source); new `app/**` block adds `DATA_THEME_BAN` (JSXAttribute + Literal selectors); `app/(ops)/layout.tsx` override re-declares only `HEX_BAN`.
  - `e2e/theming.spec.ts`: three anonymous, DB-free pins (source-scan / lint probe / computed-token flip) per the 2026-12-17 owner deferral.
- Live-check checklist (authenticated session, performed 2026-12-17 by the orchestrator with a throwaway driver against the real Atlas env; the driver is not committed — same pattern as 1.4's live force):
  - [x] `/ops`: dark Electric Ink — the wrapper `data-theme="dark"` is the DOM's only themed element; computed `--color-page` #0A0C12; card bg rgb(21,26,36) = #151A24; card border rgb(35,42,56) = the dark `--color-line`; h1 computed family "Space Grotesk" (the `--font-ui` swap live in Chromium). Full-page screenshot: %TEMP%/opencode/story15-ops-dark.png.
  - [x] `/dashboard` and `/login`: light Midnight Frost — computed `--color-page` #E9EFF7 on both; zero `[data-theme]` elements in either DOM (anonymous `/login` and authenticated `/dashboard` alike).
  - [x] No nav regression: `(shell)` TopNav present on `/dashboard` (nav element rendered); `/ui` renders light; `/ops` carries no TopNav.
  - Sign-in went through the UI form's Server Action (better-auth's HTTP handler is permanently unmounted, AD-3), so the driver fills `input[name=email/password]` and submits.
  - Matrix rows 1-2 have no repo test by the frozen anonymous/zero-DB posture (the same structural gap as 1.4's deferred shell-composition pin); this live evidence is the documented cover while the anonymous pins in `e2e/theming.spec.ts` guard cascade + scope in CI.
- 2026-12-17 (step-03 verification): trailing LF restored on `app/(ops)/layout.tsx`, `app/(ops)/ops/page.tsx`, `e2e/theming.spec.ts` (write-tool stripping habit; the 1.3/1.4 review precedent). All five gates re-run green on the final tree: lint 0, typecheck 0, unit 122/122, build 0 with dead-URI posture (/ops + Proxy intact), e2e 10/10 anonymous.

## Spec Change Log

- 2026-12-18: Review round 1 applied (22 findings → 9 patch bullets in 5 groups, 4 false, 1 rejected, 1 orchestrator tracking sync): scope ban extended to `src/**` with an app-wide + src-wide comment-aware source scan, severity-pinned lint probes with a hex positive control on the (ops) path, retry scoped to EPERM/EBUSY with the first error as cause, the token flip re-anchored to `design-handoff/tokens.css` and parsed in `beforeAll`, wrapper surface-class pin, comment-accuracy fixes. No frozen-section changes. No `intent_gap`/`bad_spec` — no loopback; `review_loop_iteration` stays 0.

## Review Triage Log

**Round 1 — post-implementation review (2026-12-17/18).** Three fresh-context layers over the staged diff (`c7f39ea..413222c`): BH = blind hunter (12 findings), EC = edge-case hunter (5), VG = verification-gap (2 filed + 3 "Other findings"). The first launch round of all three died on a provider gateway outage (ENOTFOUND/ECONNREFUSED, zero findings); retries completed every layer — outage treated as infra noise, not review signal. First pass on this spec — no prior rows, no `carried`. Verdicts rendered against committed code; EC5/BH6/BH7 settled by direct check (inherited-property semantics, CI workflow contents, tokens.css anchor availability).

| # | Finding (layer) | Verdict | Evidence & route |
|---|-----------------|---------|------------------|
| EC1 | Accent chips' `var()` has no fallback; chips transparent if /ops ever renders outside the dark wrapper | false | The (ops) layout is the only ancestor of every /ops route (route-group structure) — no code path renders the probe outside the wrapper; the proposed fallback (`var(--color-jade)`) is a color the frozen handoff does not assign here (re-derivation, AD-12). |
| EC2 | `data-theme` arriving via spread or from outside `app/**` evades lint and scan | true, medium | Same root as BH1/VG2 → Group SCOPE. |
| EC3 | Pin (c) uppercases the computed side only; a lowercase reformat of the frozen file would false-red | true, low | → Group PINC. |
| EC4 | Pin (b) asserts ruleId without severity on the shell probes; a warn-level ban passes vacuously | true, low | → Group PINB. |
| EC5 | Wrapper omits `antialiased` (and `min-h-screen` is not a body class) → /ops loses smoothing | false | `-webkit-font-smoothing` is inherited: body's `antialiased` reaches the wrapper subtree, no loss. The min-h-screen wording nit is a spec edit (rejected per rule). |
| BH1 | Enforcement scope (`app/**` only) is narrower than the stated boundary ("exactly one file") | true, medium | → Group SCOPE. |
| BH2 | Scan regexes match comments; a quoted prose mention in a layout would false-fail pin (a) | true, low | → Group SCOPE (comment-stripping half). |
| BH3 | Nothing pins that the wrapper carries the surface classes; dropping one ships light /ops green | true, medium | → Group COMPOSE (source-class pin slice); rendered-DOM observation stays deferred per the existing 1.5 deferred-work entry (owner test-infra decision). |
| BH4 | Pin (b) has no positive control on the (ops) side — an over-broad override passes vacuously | true, low | → Group PINB. |
| BH5 | Blanket catch-and-retry masks the genuine first failure | true, low | **Patch** (single): capture the first error and rethrow with it as cause; scope the retry to EPERM/EBUSY. |
| BH6 | Lint probe belongs in the vitest suite (faster, no subprocess workaround) | false | CI runs only `pnpm test:e2e` (`.github/workflows/e2e.yml` L41) — a vitest-resident probe would never gate CI; the e2e placement is deliberate and the subprocess cost is accepted. |
| BH7 | Pin (c) sets the attribute on `documentElement`; production sets it on a div under body | false | The `[data-theme="dark"]` attribute selector is position-independent and custom-property resolution on the element itself is identical for both shapes; the frozen block cannot change shape (read-only). |
| BH8 | Status drift: frontmatter/sprint still `in-progress` during review; logs empty | partly true, low | The `in-review` flip is uncommitted by design (step-04 no-`git add`); logs fill from this step. Real part: `sprint-status.yaml` not synced to `review` before review ran (yaml header: Dev moves first) → orchestrator syncs now (rides the round commit). |
| BH9 | Page comment's "no plain utility" is imprecise — arbitrary-value utilities do exist | true, low | **Patch** (single): reword to "no named utility". |
| BH10 | `%TEMP%` screenshot + uncommitted driver leave ephemeral evidence | true, low → rejected | The committed prose values in Implementation Notes are the durable record (1.4 live-force precedent); committing the throwaway driver adds a non-gated artifact; moving the screenshot into the repo adds a binary no story owns. |
| BH11 | Module-level throw on a broken globals.css anchor fails the whole spec file unattributed | true, low | → Group PINC. |
| VG1 | (ops) wrapper composition unobserved — drop-a-class / miswire / try-catch demos ship with gates green (filed pre-verified, defer disposition) | true, medium | → Group COMPOSE: the reachable source-class pin routes patch; the rendered-DOM half stays deferred under the existing 1.5 entry (owner decision). The filed defer disposition is weighed for the rendered half only. |
| VG2 | The data-theme ban does not cover `src/**`, where every UI component lives; no src probe (filed pre-verified) | true, medium | → Group SCOPE. |
| VG-O1 | Pin (c) parses expected values from the same globals.css it verifies — tautological; no machine anchor for the frozen literals | true, medium | **Patch** (single): re-anchor expected light/dark values to `design-handoff/tokens.css` (`:root` + `[data-theme="dark"]`, verified present in uppercase) so served CSS must equal the handoff tokens. |
| VG-O2 | The `app/**` block and the (ops) override omit the `*.test.*` ignores the generic block carries | true, low | **Patch** (single): add the ignores to both blocks. |
| VG-O3 | Comment "the hex ban does not apply outside app/**" is wrong — the hex ban is repo-wide | true, low | **Patch** (single): reword. |

**Groups & routes:** SCOPE = EC2+BH1+BH2+VG2 (invariant enforcement narrower than the stated boundary; CI hole for app non-layout files and all of `src/**`) → patch, medium. PINB = EC4+BH4 (under-asserted lint probe) → patch, low. PINC = EC3+BH11 (brittle frozen-value parse in pin (c)) → patch, low. COMPOSE = BH3+VG1 (wrapper composition unobserved) → patch for the source-class pin, medium; rendered half deferred (existing entry). FROZENANCHOR = VG-O1 → patch, medium. Singles: BH5, BH9, VG-O2, VG-O3 → patch, low. Rejected: BH10. False: EC1, EC5, BH6, BH7. BH8 → orchestrator tracking sync (no code). No `intent_gap`/`bad_spec` → no loopback; `review_loop_iteration` stays 0.

## Design Notes

- The dark block overrides custom properties on the themed element and its subtree; body's `bg-page font-ui` resolve at body with light values, and font inheritance carries the computed family (not the variable) — so the wrapper re-declares the same surface classes inside the themed subtree for the swap to take effect.
- /ops gets no TopNav: the PNG's ops bar is separate dark chrome (wordmark + OPS CENTER + live dot + violet avatar), owned by 8.3; 1.4's shell nav stays `(shell)`-only.
- Probe render minimal per the forward contract "/ops layout + probe render (Epic 8 fills content)".

## Verification

**Commands:**

- `corepack pnpm lint` -- expected: 0 errors (new block fires only on violations)
- `corepack pnpm typecheck` -- expected: 0
- `corepack pnpm test` -- expected: all green
- `corepack pnpm build` (dead-URI env) -- expected: 0; /ops + Proxy intact
- `corepack pnpm test:e2e` -- expected: the existing 7 plus the theming spec green, anonymous

**Manual checks:**

- Authenticated /ops: dark surfaces + Space Grotesk; /dashboard and /login visually unchanged (light).
