---
title: '1.3 Zero public surface — global guard and CI crawl'
type: 'feature'
created: '2026-12-17'
status: 'in-review'
route: 'dispatch'
review_loop_iteration: 0
baseline_commit: '1fbfb0ba86521c7856ef8565215f937c9681f32d'
context:
  - '_bmad-output/implementation-artifacts/epic-1-context.md'
  - '_bmad-output/planning-artifacts/architecture/architecture-Logos-ChM-2026-11-25/ARCHITECTURE-SPINE.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Every route renders for anyone who knows its URL — the v1 conviction "staff-only, zero public surface" (AD-10, NFR-S1) is structural intent with no enforcement. Story 1.2 proved sessions; nothing yet requires them.

**Approach:** A root-level Next 16 `proxy.ts` (always-on, Node runtime) guards every request outside an allowlist of exactly `/login` + static assets, validating sessions through better-auth's in-process API — no HTTP handler mounted (AD-3). A Playwright crawl derives the route tree from `app/` and asserts the unauthenticated redirect on every non-allowlisted path, including unknown paths; it runs as a push/PR workflow against the confirmed GitHub remote. Session expiry mid-work returns to sign-in (FR-1).

## Boundaries & Constraints

**Always:**
- `proxy.ts` lives at the project root (same level as `app/`), single per project, thin: `config.matcher` as an **inline literal** — Next 16's build-time analysis ignores non-constant values (proxy.md L138: "Dynamic values such as variables will be ignored"), so an imported matcher constant would silently disable the static exclusions, redirect CSS/JS, and leave the crawl falsely green. Policy (allowlist constant, path classification, session check, redirect decision) lives in `src/core/auth/guard.ts`, unit-testable; the allowlist constant is snapshot-pinned against enumerated fixtures per architecture adversarial review U-3 (`reviews/review-adversarial.md` L110–112).
- Allowlist is exactly `/login` + static assets (`_next/static`, `_next/image`, `favicon.ico`) per the Story 1.3 AC (epics L264). The matcher must NOT exclude `/api` wholesale — the crawl pins that with an `/api` probe; the 9.3 backup route takes its allowlist entry then. **Logged deviation from AD-10 / epic-context** (which list sign-out in the allowlist): a Server-Action sign-out POSTs to the guarded page URL (1.2 precedent: sign-in POSTs to `/login`), so an Action-based sign-out needs no allowlist entry; one would only exist for a standalone sign-out route/handler, and no story's AC ships that surface yet.
- Session validation via `auth.api.getSession({ headers })` — never hardcode cookie names (better-auth owns the dev/prod `__Secure-`/`__Host-` prefixes), never mount `auth.handler` (AD-3; epics: `api/backup` is the ONLY API route; the handler stays unmounted permanently — 1.2's checklist step 6 is recorded permanently N/A).
- The redirect/pass decision is a pure function in `guard.ts`; all four quadrants are unit-pinned — an allowlisted path passes with OR without a session (authenticated `/login` renders the form; no redirect to `/dashboard`), a non-allowlisted path passes only with a validated session.
- Fail-CLOSED: a cookie that fails validation (e.g. DB unreachable) is unauthenticated → `/login`. A broken lock never becomes an open door (contrast the rate limiter's documented fail-open). The FIRST validation throw per process is logged — deduped, operator-safe JSON (1.2 breadcrumb style: never cookie values or credentials) — so persistent misconfiguration (e.g. a rotated `BETTER_AUTH_SECRET`) leaves an operator signal without a per-request log storm.
- Path-classification normalization: never percent-decode, never collapse a leading `//` — `/log%69n` and `//login` are guarded; trailing slash normalizes (except root); case-sensitive exact segment match.
- No DB connection at import/build time — the 1.1 boot gate stays green (`pnpm build` exits 0 with unreachable DB). The no-cookie zero-DB property is better-auth's verified internal (session.mjs L49: no cookie token → null before the adapter; `cookieCache` off by default) and is pinned **empirically**: the e2e suite must pass with `MONGODB_URI` unreachable.
- Redirect shape: `NextResponse.redirect(new URL('/login', req.nextUrl))`; protected content never renders ahead of the redirect.
- Crawl assertion mechanics are pinned: `APIRequestContext` with `maxRedirects: 0`, asserting the FIRST hop is 3xx + `Location: /login` (a naive `page.goto` follows redirects and would pass even if the guard regressed). `playwright.config.ts` sets `reuseExistingServer: false` unconditionally — a stray server on :3000 must fail loudly, never be silently reused (the AC requires a fresh production build).
- New devDeps exact-pinned (repo convention): `@playwright/test@1.65.2` — the spine stack table (L180) pins Playwright 1.65.x — chromium only. Browsers via explicit `pnpm exec playwright install chromium` (pnpm's `onlyBuiltDependencies` blocks unlisted postinstalls).
- E2E prerequisite: the four env keys must be PRESENT (`next.config.ts` + instrumentation fail-fast at boot); values may be unreachable. CI supplies inline dummy-but-schema-valid values — no secrets, because the crawl is unauthenticated by design.
- Vitest stays src-only (`include: src/**/*.test.{ts,tsx}`); `e2e/*.spec.ts` run only under Playwright (`pnpm test:e2e`).

**Never:**
- No sign-out surface in this story — no UI exists in the handoff or in any shell story's AC (1.4 defines an avatar circle only); it arrives with whichever story ships the sign-out surface. No `/sign-out` route, no handler mount for it.
- No `/kiosk/*` or `/give` allowlist entries — logged deviations, not built in v1; building them later renegotiates AD-10.
- No `app/api/**` routes; the exported `handler` stays unmounted (its comment gets corrected to the permanent-N/A wording).
- No authenticated→`/dashboard` redirect on `/login`, no return-to/callback param (not in the AC — the cited authentication.md example does exactly this; do not copy it — the four-quadrant pin guards the choice).
- No prefetch/RSC exclusion in the matcher: prefetches passing the guard is deliberate (a cached RSC payload could render for an expired session with no re-check). Cost is recorded in Design Notes.
- Metadata routes (`robots.ts`, `manifest.ts`, image exports) default to GUARDED if ever added — v1 has no public metadata; making one public is an explicit allowlist decision, never a side effect.
- No per-action (DAL-style) session checks yet — proxy is AD-10's enforcement point for v1; the first protected mutation surface (Epic 2) adds its own checks. No visual changes; `design-handoff/` untouched; no new hex/fonts.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Unauthenticated GET, known protected path (`/`, `/dashboard`, `/ops`) | no session cookie | 3xx `Location: /login`; no protected content | N/A |
| Unauthenticated GET, unknown path (`/nope`, deep subpaths, `/api/anything`) | no cookie | same 3xx → `/login` (proxy runs before route resolution/404; the `/api` probe pins no-exclusion) | N/A |
| Unauthenticated GET `/login` | — | 200 form; no redirect loop | N/A |
| Authenticated GET `/login` | valid session cookie | form renders — no `/dashboard` redirect (Never rule, quadrant-pinned) | N/A |
| Authenticated GET, protected path | valid session cookie | pass-through; route renders | server-side-expired/revoked session → getSession null → 3xx `/login` |
| Cookie present, validation throws | DB unreachable mid-session | fail-closed: 3xx `/login`; no 500 | first throw per process logged (deduped, operator-safe); later throws silent |
| Static asset request | `/_next/static/*`, `/favicon.ico` | guard never runs (inline-literal matcher excludes); crawl pins a real asset → 200 | N/A |
| Server Action POST to `/login` | 1.2 sign-in action | passes through (allowlisted page URL) | N/A |
| Classification edges | `/login/`, `/LOGIN`, `/login/x`, `//login`, `/log%69n` | trailing slash normalized (except root); case-sensitive; never decoded; `//` never collapsed; nested/unknown → guarded | pinned by unit fixtures |

</frozen-after-approval>

## Code Map

- `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/proxy.md` — proxy contract: root placement (L25), single file + default/`proxy` export (L60), **L138 matcher values must be constants — dynamic values ignored at build time**, Node-only runtime (L255–257), runs before filesystem/404 resolution (L240–249), without a matcher it runs on static files too (L77). `unstable_doesMiddlewareMatch` exists (L734) but is NOT adopted: vitest is src-only and the e2e probes pin the real built behavior.
- `node_modules/next/dist/docs/01-app/02-guides/authentication.md` L1026–1127 — the official optimistic-check pattern; **its L1061–1068 example redirects authenticated users off public routes — the opposite of this spec's Never rule. Cite for mechanics only, never copy its behavior.**
- `node_modules/better-auth/dist/api/routes/session.mjs` L49 — no session cookie token → null before any adapter call (the zero-DB short-circuit; dependency behavior, verified, not ours to unit-test).
- `src/core/auth/index.ts` — better-auth instance; reuse `auth` for `getSession`. `handler` export (L82–84) stays unmounted; correct its stale comment. `SESSION_EXPIRES_IN_SECONDS = 12h` is what the expiry live-check keys off.
- `app/page.tsx` — `/` → `redirect('/dashboard')`; untouched (guard fronts it). `app/(auth)/login/page.tsx` — the only public page; untouched.
- `vitest.config.ts` — src-only include → guard unit tests colocate in `src/core/auth/`; `vitest.setup.ts` already sets the four env keys.
- `eslint.config.mjs` — zones don't touch root files or core-external imports; hex ban applies to all non-test TS.
- `package.json` / `pnpm-workspace.yaml` — scripts `dev/build/start/lint/typecheck/test/seed:staff`; add `test:e2e`. `onlyBuiltDependencies: [esbuild, unrs-resolver]` — add `@playwright/test` only if its install demands it.
- `e2e/README.md` — "empty in Story 1.1" → becomes the crawl's home. `.gitignore` L24–27 already reserves `test-results/`, `playwright-report/`, `playwright/.cache/`.
- `reviews/review-adversarial.md` U-3 (L110–112) — the allowlist-constant snapshot requirement; also notes allowlisted routes get their own authz tests (9.3 scope, not ours).
- Patterns to mirror from 1.2: `actions.test.ts` (vi.mock the auth module — DB-free units), `rate-limit.ts` honest-guarantee comment style, operator-safe breadcrumb logging, deferred live-checklist pattern.
- Git remote confirmed 2026-12-17: `https://github.com/Bradennis/Logos_church.git` (empty at confirmation) — the CI workflow task targets it.

## Tasks & Acceptance

**Execution:**
- [x] `package.json` + lockfile — add `@playwright/test@1.65.2` (exact pin, spine stack table L180) + script `"test:e2e": "playwright test"` — the suite epics L1089 starts here.
- [x] `playwright.config.ts` — testDir `e2e`, chromium-only project, webServer `next build && next start` on :3000 (timeout ≥180s), `reuseExistingServer: false` unconditionally (a port conflict must fail loudly — never silently crawl a stray dev/stale server).
- [x] `src/core/auth/guard.ts` — `PUBLIC_PATHS` allowlist constant + `classifyPath(pathname)` (trailing-slash normalization; never percent-decode; never collapse `//`; case-sensitive exact segments) + pure `decide(classification, hasSession)` + `requireSession(request)` → `auth.api.getSession({ headers })`: absent/invalid → null; throw → null + one deduped operator-safe log line per process.
- [x] `proxy.ts` (root) — `config.matcher` as an inline literal excluding `_next/static|_next/image|favicon.ico` (never an imported variable); non-allowlisted + no session → `NextResponse.redirect(new URL('/login', req.nextUrl))`; else pass.
- [x] `src/core/auth/guard.test.ts` — allowlist snapshot fixtures (U-3) + classification edges (`/login/`, `/LOGIN`, `/login/x`, `//login`, `/log%69n`, unknown paths) + all four decision quadrants (authenticated+`/login` → pass is the key case) + `requireSession` with the auth module mocked: valid / expired / absent / throwing→fail-closed+single-log. DB-free.
- [x] `e2e/auth-crawl.spec.ts` — derive routes walking `app/**` for `page.tsx`, `route.ts`, and metadata files (strip `(groups)`; `[param]` → sample segment; skip `@slot`/intercepting dirs). Assert via `APIRequestContext.get(url, { maxRedirects: 0 })`: every derived non-allowlisted path + unknown probes (`/definitely-not-a-route`, `/api/definitely-not-a-route`) → first-hop 3xx + `Location: /login`; `/login` → 200; a real `/_next/static/*` asset parsed from the `/login` HTML → 200 not 3xx; derived set must contain `/`, `/dashboard`, `/ops` (staleness guard — Stories 4.5/9.3/9.5 lean on this crawl).
- [x] `.github/workflows/e2e.yml` — on push/PR to `main`: checkout → Node 24 + corepack pnpm → `pnpm install` → `pnpm exec playwright install --with-deps chromium` → `pnpm test:e2e` with inline dummy-but-schema-valid env (ASSEMBLY_ID, `MONGODB_URI=mongodb://127.0.0.1:27017/logos-chm`, 32+ char BETTER_AUTH_SECRET, AUTH_URL=http://localhost:3000) — no secrets needed. First real run happens on the first push; until then the file is syntax-checked only.
- [x] `e2e/README.md` — purpose (AD-10 crawl now; the 129-interaction fidelity run grows per epic, completes 9.5), prerequisite (four env keys present — values may be unreachable), setup (`pnpm exec playwright install chromium`), run (`pnpm test:e2e`), CI status (workflow lands with this story; first run on push).
- [x] `src/core/auth/index.ts` — handler comment: unmounted by design and permanently (AD-3; the only HTTP surface in v1 is 9.3's `api/backup`); 1.2 live-checklist step 6 permanently N/A; sign-out, when shipped, arrives as a Server Action on its story.
- [x] Implementation Notes — append the live-verification checklist (Atlas session) before handing off review.

**Acceptance Criteria:**
- Given the allowlist of exactly `/login` + static assets, when an unauthenticated request hits any non-allowlisted path — including unknown paths and `/api/*` — then it redirects to `/login` with no protected content (crawl-proven on every derived route + probes, first-hop mechanics).
- Given `pnpm test:e2e` against a fresh production build (`reuseExistingServer: false`), when the crawl runs with the four env keys present but the DB unreachable, then every non-allowlisted path asserts 3xx→`/login`, `/login` and a real static asset assert 200, and the run exits green — empirically pinning the DB-free design.
- Given a valid session, when staff navigate protected routes, then pages render (no 1.2 regression); given an authenticated visit to `/login`, the form renders without a `/dashboard` redirect; given that session expires server-side mid-work, the next navigation lands on `/login` (live checklist).
- Given a cookie whose validation fails, when a request arrives, then the guard fails closed to `/login`, logs the first throw once per process, and produces no 500 and no log storm.
- Given the e2e workflow, when `main` is pushed or a PR opens, then the crawl runs in CI with inline dummy env (owner's first push is its first live run).
- Given 1.1's gates, when `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build` (unreachable DB) run, then all exit 0.

## Implementation Notes

- IMPLEMENTATION (2026-12-17): `src/core/auth/guard.ts` carries the whole policy — `PUBLIC_PATHS` (exactly `['/login']`) + `STATIC_ASSET_PATHS` (`/_next/static/`, `/_next/image/`, `/_next/image`-style prefixes + exact `/favicon.ico`; frozen, U-3-snapshotted), `classifyPath` (trailing-slash normalization except root; never decode; never collapse `//`; case-sensitive; prefix entries match segment-exactly so `/favicon.ico/x` stays guarded — caught by the unit suite during implementation), pure `decide` (four quadrants pinned), `requireSession` (`auth.api.getSession({ headers })`; fail-closed; first-throw-per-process deduped operator-safe breadcrumb `{level,event,kind}` — 1.2 style, no cookie values/credentials/library messages; `resetSessionValidationLog()` test seam in the 1.2 `resetSignInAttempts` pattern). Root `proxy.ts` is the thin shell: inline-literal matcher `['/((?!_next/static|_next/image|favicon.ico).*)']` (no `/api` exclusion), public paths skip the session lookup entirely (anonymous traffic costs zero DB), protected + no session → `NextResponse.redirect(new URL('/login', request.nextUrl))`. Build confirms registration: route table shows `ƒ Proxy (Middleware)`.
- NOTE (2026-12-17): the crawl's `PUBLIC_PAGES` mirror in `e2e/auth-crawl.spec.ts` is a deliberate duplication of the guard constant — allowlist drift fails the crawl until consciously reviewed here too (the U-3 unit snapshot pins the constant itself).
- NOTE (2026-12-17): `playwright.config.ts` webServer command is bare `next build && next start`, not `pnpm exec …`: pnpm puts `node_modules/.bin` on the PATH of everything it runs (this script included), but corepack does NOT shim `pnpm` into child processes — a `pnpm exec` webServer command would fail locally outside CI (verified: `where pnpm` fails under `corepack pnpm exec`). Bare `next` resolves in both local and CI runs.
- NOTE (2026-12-17): better-auth wraps adapter failures in `APIError`, so the fail-closed breadcrumb records `kind: "APIError"` when the DB is down (observed live). Fail-closed behavior and the once-per-process dedupe are unaffected; better-auth additionally logs its own index-creation WARNs at boot with an unreachable DB — its noise, not ours, and it does not retry-storm (verified live: one guarded-navigation burst produced exactly ONE `guard_session_validation_failed` line).
- 1.2 HANDOFF CLOSED (2026-12-17): `src/core/auth/index.ts` handler comment corrected to the permanent-N/A wording (unmounted by design, AD-3; only HTTP surface in v1 is 9.3's `api/backup`; 1.2 live-checklist step 6 permanently N/A; sign-out arrives as a Server Action on whichever story ships it). The `handler` export itself stays (spec: comment-fix, not removal).
- Live-verification checklist — PASSED 2026-12-17 (single session; real Atlas M0; fresh production build via `next start`; Chromium driven by Playwright because this session had no desktop browser attached — same real-cookie/real-Atlas/real-server substance as 1.2's in-app-browser run):
  1. ✅ Sign in as seeded staff (`guard-test@logoschm.test`, transient) → lands on `/dashboard`; `/dashboard`, `/ops`, and `/` (→ `/dashboard`) all render authenticated — guard does not regress 1.2.
  2. ✅ Authenticated visit to `/login` → form renders, URL stays `/login` — no `/dashboard` redirect (four-quadrant pin holds live).
  3. ✅ Session expired server-side (`session.expiresAt` → past in Atlas, scoped to the test user) → next navigation lands on `/login`; re-sign-in restores access.
  4. ✅ Fail-closed: live cookie + `MONGODB_URI=mongodb://127.0.0.1:27017/logos-chm` (unreachable) + restarted `next start` → first hop 307 `Location: /login` (~32s: the driver's server-selection timeout), final 200 on `/login`, no 500; a second failing request behaved identically; server output held EXACTLY ONE `{"level":"error","event":"guard_session_validation_failed","kind":"APIError"}` line — no log storm, no cookie/credential content in it.
  5. ✅ Unknown path: unauthenticated → `/login`; authenticated → Next 404 (`/definitely-not-a-route`, status 404 — guard fronts auth, not routing).
- Atlas hygiene (2026-12-17): the transient `guard-test@logoschm.test` artifacts (user + account + 3 session docs, including the live one) were DELETED after the run, scoped strictly by userId — a known-password staff account lingering contradicts this story's own posture. Re-seed with one `pnpm seed:staff` command if a reviewer wants to redo the checklist. The 1.2 test user `staff@logoschm.test` is untouched (owner discretion, as flagged in 1.2).
- Automated verification (2026-12-17, final tree): `pnpm lint` exit 0; `pnpm typecheck` exit 0; `pnpm test` 88/88 across 7 files (new `guard.test.ts`: 29 tests — U-3 snapshots, 17 classification fixtures, four quadrants, mocked `requireSession` incl. single-log dedupe; DB-free, vitest stays src-only); `pnpm build` exit 0 with `MONGODB_URI` unreachable (1.1 boot gate; proxy bundle imports clean, no connect at build time); `pnpm test:e2e` 5/5 twice — once with `MONGODB_URI` pointing nowhere (the empirical DB-free pin, AC2) and once with `.env.local` values — each against its own fresh production build; `reuseExistingServer: false` proven loud-failing with a stray server on :3000 (`Error: http://localhost:3000 is already used…`, exit 1); `.github/workflows/e2e.yml` YAML-valid (js-yaml parse + schema checks on the inline dummy env: secret 51 chars, URI db-path present). First CI run remains the owner's first push to `github.com/Bradennis/Logos_church`.
- REVIEW-1 (2026-12-17): review round applied (5 findings, no frozen-section changes): (1) matcher segment-anchored — `_next/static/` + `_next/image/` as '/'-terminated prefixes, `favicon.ico` exact (`$`) — so the HTTP-layer exclusions match guard.ts's segment-exact classification (the bare-prefix form never reached the proxy for `/favicon.ico/x` / `/_next/staticXYZ`, which the guard protects); two e2e probes pin the anchored shapes and prove the literal compiles in the built matcher. (2) `src/core/auth/proxy.test.ts` (new, DB-free) + `@` resolve.alias in vitest.config.ts — the proxy's classify→decide→redirect/next wiring is unit-pinned across six cases (quadrants, the Action-POST pass, method-blindness); inverting `hasSession` or adding a method check in proxy.ts now fails here. (3) `requireSession` compares `session != null` — a getSession resolving undefined (contract drift) fails closed too; fixture added (guard.test.ts 30 tests). (4) Both e2e Location assertions additionally require origin === BASE (a `//evil.example/login` or absolute off-origin Location previously passed the pathname-only check). (5) Trailing newlines added to the eight story-added files. Narrow re-verification: vitest `src/core/auth/` (config/guard/proxy) + `pnpm test:e2e` — green; full gates remain the reviewer's run.

## Spec Change Log

- 2026-12-17: Review round (5 findings) applied — matcher anchored to the guard's segment-exact static semantics (+2 e2e probes), proxy wiring unit-pinned (new `proxy.test.ts` + vitest `@` alias), `requireSession` fails closed on undefined too, e2e Location assertions origin-checked, trailing newlines. Frontmatter stays review. No frozen-section changes.
- 2026-12-17: Implementation complete; no frozen-section changes. All 10 tasks done; live-verification checklist PASSED (Atlas, single session — see Implementation Notes); automated gates green (lint / typecheck / 88 tests / build with unreachable DB / e2e ×2 incl. the DB-free pin + loud-fail proof). Frontmatter → review; sprint-status → review. First CI run remains the owner's first push.
- 2026-12-17: Pre-approval three-layer review (blind / edge-case / verification-gap; 27 findings, none false) → 16 amendments applied, 1 fix rejected with replacement (see Review Triage Log). Playwright re-pinned 1.66.0 → 1.65.2 per the spine stack table; CI workflow added after the owner confirmed the remote (Bradennis/Logos_church). No story-AC changes; no frozen-section renegotiations.

## Review Triage Log

Pre-approval review at the step-02 checkpoint (2026-12-17), three fresh-context reviewers against the spec draft at ~2,150 tokens. Layers: B = blind coherence, E = edge-case hunter, VG = verification-gap.

| # | Finding (layer) | Verdict | Evidence & route |
|---|-----------------|---------|------------------|
| B1 | Playwright 1.66.0 contradicts the spine stack pin (1.65.x), deviation unlogged | true, high-impact | SPINE L180; npm: 1.65.2 is the 1.65-line latest. patch → pin `@playwright/test@1.65.2` |
| B2 | Sign-out allowlist narrowing vs AD-10/epic-context unlogged; "arrives with 1.4" unsupported (1.4's AC never mentions sign-out; handoff defines only an avatar circle) | true | SPINE L101 + epic-context L35 vs epics L264. patch → logged deviation + Server-Action POSTs-to-page-URL rationale; "with 1.4" anchor removed |
| B3 | E2E env prerequisite missing ("DB-free" ≠ "env-free"; boot fail-fasts without 4 keys) | true | next.config.ts L11 `loadEnv()`. patch → prerequisite in tasks + README + Verification (merged E4/VG7) |
| B4 | `reuseExistingServer` wording self-contradictory; literal value never stated | true | patch → literal `false` unconditionally (merged E5/VG5) |
| B5 | Redirect-assertion mechanics unpinned; `page.goto` follows redirects → false green | true | patch → `maxRedirects: 0` + first-hop 3xx/Location (merged E3) |
| B6 | "Stories 4.5 get covered automatically" over-reach — 4.5's not-found AC is observable only authenticated | true | epics L616. patch → Design Notes softened; 4.5 owns its probe |
| B7 | Provenance "(spine adversarial review…)" misattributed | partially true | the recommendation exists — `reviews/review-adversarial.md` U-3 L110–112 — not in the spine. patch → re-attribute; it strengthens the snapshot-fixture task |
| E1 | Matcher could be "composed" via imported constant → build-time analysis ignores it → static assets redirected, crawl falsely green | true, HIGH | proxy.md L138 verbatim + L77. patch → inline-literal Always rule + real-static-asset crawl probe |
| E2 | Matcher unpinnable: over-broad edit (e.g. copying docs' `api`-excluding example) silently removes coverage; vitest is src-only, crawl derives pages only | true, HIGH | proxy.md L96/L650 examples. patch → two e2e probes (`/api/*` → 3xx; real static asset → 200). `unstable_doesMiddlewareMatch` (L734) considered, rejected: experimental API + src-only vitest — e2e pins the real built behavior |
| E5 | `reuseExistingServer` true locally → stray dev/stale server silently reused → crawl proves nothing about a production build | true | contradicts AC "fresh production build". patch → `false` unconditionally |
| E6 | Derivation walks pages only: future `route.ts` (9.3), metadata routes, `[param]`/`@slot` segments invisible or garbage | true | patch → walker hardened (route.ts + metadata, `[param]` → sample, skip slots); metadata-guarded-by-default recorded as an explicit Never decision |
| E7 | Percent-encoding fixture missing; a decoding normalizer would widen the allowlist | true | `nextUrl.pathname` keeps encodings. patch → `/log%69n` → guarded fixture + never-decode rule |
| E8 | `//login` classification ambiguous (`new URL('//login', base)` parses host) | true | patch → pinned guarded; never collapse `//` |
| E9 | Prefetch amplification: `partialPrefetching` + per-prefetch `getSession`; 8-item nav (1.4) multiplies Atlas lookups; matcher-skipping prefetches unsafe (cached RSC for expired sessions) | true | next.config.ts L18–19; authentication.md L1033. patch → Design Notes cost record + Never rule (no prefetch exclusion); hardening stays NFR-P1/9.4 |
| E10 | Zero logging conflates outage with persistent misconfiguration (rotated secret → silent permanent bounce) | true | patch → deduped first-throw-per-process operator-safe log (composes with VG4's "no log flood") |
| E11 | "CI crawl" with no CI: no `.github/`, no remote at review time; suite runs only when someone remembers | true | epics L267, epic-context L26 presume enforcement. owner then confirmed the remote (Bradennis/Logos_church) → decision flipped from defer to **add workflow now**: `.github/workflows/e2e.yml` task, inline dummy env (no secrets — unauthenticated crawl) |
| VG1 | Never-rule "no authenticated→/dashboard redirect on /login" has no scheduled proof, and the cited authentication.md example does the forbidden thing | true, HIGH | authentication.md L1061–1068; crawl is cookie-less; proxy.ts invisible to src-only vitest. patch → pure decision function in guard.ts + four-quadrant unit pins |
| VG3 | Matcher contract beyond pages unpinned (static pass-through + the frozen "no `/api` exclusion" 9.3 depends on) | true | merged into E2's two probes |
| VG4 | AC4 fail-closed proven only against a mocked getSession; the real trigger (live cookie + DB down) is run by nothing scheduled | true | patch → live-checklist step: live cookie + unreachable MONGODB_URI + restart → 3xx /login, no 500, single log line (pairs with E10) |
| VG5 | AC2's "fresh production build" mechanically unenforced while reuse is advisory | true | merged into E5 |
| VG6 | "absent" fixture should assert `getSession` not called (pins zero-DB) | fix rejected, concern adopted | the fix would require the guard to read cookie names — violating the never-hardcode rule (better-auth owns prefixes; cookies/index.mjs L23/L282–298). Zero-DB is a dependency-internal verified at session.mjs L49; our tests pin the mapping, the suite pins the empirical property → AC2/Verification run e2e with unreachable DB |
| VG7 | e2e README/Verification wording invites "setup-free" misreading | true | merged into B3 |
| VG8 | 1.2's checklist step 6 ("re-run when 1.3 mounts the handler") is an obligation 1.3 silently never closes | true | 1.2 spec L105 + core/auth comment L82–84. patch → comment-fix task records permanent N/A (v1 never mounts `auth.handler`; only HTTP surface is 9.3's `api/backup`) + Implementation Notes line |
| VG9 | Design Notes overclaim crawl coverage of 4.5 | true | merged into B6 |

**Reviewer-confirmed sound (no action):** redirect-loop safety; classification fixtures for `/login/`, `/LOGIN`, `/login/x`; allowlist-drift snapshot; must-contain staleness guard vs the actual `app/` tree; `pnpm build` DB-safety; 1.2's unit-pinned regressions untouched; eslint zones genuinely unrestricted for root `proxy.ts`; `.gitignore` reservations; root-`/` classification; chunked-cookie/dev-prod prefix handling (better-auth owns); rate-limiter double-counting (proxy never touches the limiter).

### Round 2 — post-implementation review (2026-12-17)

Three fresh-context layers over the staged diff (`1fbfb0b..7951830`): BH = blind hunter (16 findings), EC = edge-case hunter (2), VG = verification-gap (3, pre-verified by the layer's evidence rules). No finding matches a round-1 row by location AND claim (round 1 was spec-level; round 2 is code-level) — no `carried` rows. Verdicts rendered against the committed code; dev-mode claim settled by a live probe (2026-12-17).

| # | Finding (layer) | Verdict | Evidence & route |
|---|-----------------|---------|------------------|
| BH1 | Matcher's bare-prefix exclusions disagree with guard.ts's segment-exact pins: `/favicon.ico/x`, `/_next/staticXYZ` never reach the proxy, so the unit pins describe classification, not HTTP behavior | true, low | Verified: matcher `(?!_next/static\|_next/image\|favicon.ico)` excludes those shapes pre-guard; no such routes exist today → anonymous 404s, no leak reachable. **G1 → patch** (segment-anchor matcher + alignment probes). Merges BH13 |
| BH2 | Authenticated half of the policy has no automated proof (crawl cookie-less; `proxy.ts` invisible to src-only vitest) | true, medium | **G2 → patch** (wiring unit test). Merges VG1, VG2, BH12's POST half |
| BH3 | CI runs only the crawl — no lint/typecheck/unit job | true, low | **Reject**: gates run locally every story (workflow-mandated Verification; 1.1/1.2 precedent) — a unit regression fails before push; the fix adds CI-job complexity |
| BH4 | Anonymous `pnpm dev` breaks — HMR/asset requests 3xx'd to `/login` | false | **Disproved by live probe**: Turbopack dev serves all 17 `/login` HTML refs under `/_next/static/` → 200 anonymous; HMR client loads as a normal chunk (200); only the vestigial `/_next/webpack-hmr` endpoint 307s (unused by Turbopack); `/`, `/dashboard` redirect by design |
| BH5 | Spec pins "≈180s" webServer timeout but config sets 300s | false | Spec L82 says "timeout ≥180s" — 300s complies; the per-test 60s is unspecified (no conflict) |
| BH6 | CI failures hard to debug — no trace retention / report artifact | true, low | **Reject**: 5 deterministic tests; list reporter + per-assertion messages name the route and reason; artifact/trace steps add workflow complexity |
| BH7 | Workflow hygiene: no `permissions`, `concurrency`, `timeout-minutes`, `workflow_dispatch` | true, low | **Reject**: solo repo, rare pushes — superseded-run and runner-minute harms negligible; the fix is several additions |
| BH8 | No browser caching in CI — Chromium re-downloaded per run | true, low | **Reject**: +1–2 min per push is negligible here; a cache step adds complexity |
| BH9 | Mojibake across spec, comments, checklist | false | **Disproved**: committed files are clean UTF-8 (real em-dashes, zero U+FFFD) — artifact of the orchestrator's diff capture (PowerShell pipe encoding); future diff rewrites use `git diff --output=` |
| BH10 | Review Triage Log "doesn't add up" — 27 claimed vs 24 rows, VG2 absent | false | Verified: 27 = 7+11+9 findings as filed; 24 rows carry the noted merges (E3→B5, E4→B3); VG2's content (no CI at review time) lives in the E11 row. The only fix is a spec edit — rejected on that rule |
| BH11 | `localhost:3000` hardcoded in four places with no single source | false | **Disproved**: a missed lockstep edit fails loudly (webServer URL mismatch → Playwright error; stale BASE → connection refused); duplication is ordinary test-fixture pragmatism |
| BH12 | No HTTP-level pin for non-GET, or for `//login` / `/log%69n` reaching the proxy un-normalized | true, low | POST pass-through merges into **G2** (wiring test pins method-blindness). Path-shape HTTP pinning **rejected**: Next's URL normalization is its domain and every outcome is benign (guard classification unit-pinned; worst case an anonymous 404 or the public login page — no leak) |
| BH13 | `_next/image` matcher exclusion unpinned at HTTP level | true, low | Merges into **G1 → patch** (alignment probes pin the matcher's shapes; the `/_next/image` exact pathname is guard-public and unit-pinned) |
| BH14 | `proxy.ts` never declares its runtime | false | **Disproved**: proxy.md L257 — Proxy defaults to the Node.js runtime and the `runtime` config is *unavailable* in proxy files (setting it throws); empirically confirmed (real Atlas `getSession` served in production runs) |
| BH15 | Eight story-added files ship without trailing newlines; every pre-existing repo file ends with one | true, low | Verified: `index.ts`/`actions.ts` end NL; the 8 new files don't. **G5 → patch** (direct correction) |
| BH16 | e2e README omits the unreachable-DB re-run mode; crawl folds routes into one loop | true, low | **Reject**: README already states the dead-DB-passes semantics; the exact command lives in the spec's Verification; per-route test restructuring is complexity, not correction |
| EC1 | Page routes nested under matcher-excluded prefixes skip the proxy entirely; the unit pin gives false confidence | true, low | Same root cause as BH1 (bare-prefix vs segment-exact) → **G1 → patch**; EC1's own proposed anchor still excludes `/favicon.ico/x` (`($\|/)`) — the patch must exclude `favicon.ico` exactly, not its subpaths |
| EC2 | `requireSession` returns `session !== null` — a getSession resolving `undefined` (contract drift) fails OPEN | true, low | Verified at guard.ts: `undefined !== null` → true → authenticated. better-auth 1.7.29 returns null (session.mjs L43/L49), so unreachable today — latent breach of the frozen fail-closed rule. **G3 → patch** (`!= null` + undefined fixture) |
| VG1 | Authenticated pass-through through the real proxy is exercised by no test that runs — demo: invert `hasSession` in proxy.ts and lint/typecheck/test/build/e2e all stay green while every staff navigation bounces to `/login` | true, medium | Filed pre-verified by the layer. **G2 → patch** (wiring unit test pins the composition, catching the demo mutation). The filed disposition (gated authenticated HTTP e2e with seeded credentials) exceeds the spec's settled AC3 regime (live checklist) and would add an env/credential contract — noted for the owner at present, not auto-built |
| VG2 | Sign-in Server-Action POST pass-through is exercised by no test that runs — demo: a method-aware "hardening" edit in proxy.ts breaks sign-in with every automated gate green | true, medium | Filed pre-verified. **G2 → patch** (wiring test includes POST `/login` and POST `/dashboard` cases) |
| VG3 | Crawl's Location assertions check only the resolved pathname — `Location: //evil.example/login` parses to pathname `/login` and passes, so an open-redirect-shaped regression ships with the only automated pin on the redirect contract still green | true, low | Verified in the spec code: `new URL(location, BASE).pathname` accepts protocol-relative and absolute off-origin URLs. Today's guard emits a same-origin absolute URL (proxy.ts) — a pin gap, not a live defect. **G4 → patch** (assert resolved origin === BASE too) |

**Groups & routes:** G1 = BH1+EC1+BH13 (matcher/guard divergence, low → patch). G2 = BH2+VG1+VG2+BH12-POST (proxy wiring unpinned, medium → patch). G3 = EC2 (fail-open on undefined, low → patch). G4 = VG3 (loose Location pin, low → patch). G5 = BH15 (trailing newlines, low → patch). Rejected-low: BH3, BH6, BH7, BH8, BH12-residual, BH16. False: BH4, BH5, BH9, BH10, BH11, BH14. No `intent_gap`/`bad_spec` → no loopback; `review_loop_iteration` stays 0. No defer entries.

## Design Notes

- **DB-validated sessions in proxy, against the docs' "optimistic checks only" advice:** the AC pins FR-1's expiry-mid-work return — cookie presence cannot detect server-side expiry/revocation. One indexed Atlas lookup per authenticated navigation is church-scale-fine (two laptops; M0 sized for it); latency hardening is NFR-P1 (9.4). The no-cookie path is DB-free (session.mjs L49 verified; `cookieCache` off by default), so crawls and anonymous traffic cost nothing — proven empirically by the suite passing with an unreachable DB.
- **Prefetch amplification (accepted cost):** with `partialPrefetching: true`, every `<Link>` prefetch/hover on a protected route fires a `getSession`; the 1.4 shell's 8-item nav multiplies lookups per page. Matcher-side prefetch skipping is rejected: a guard that ignores prefetches could let a cached RSC payload render for an expired session with no re-check. Recorded here; hardening stays 9.4.
- **Fail-closed vs 1.2's fail-open rate limiter:** deliberate contrast, recorded so review doesn't "fix" either into the other. During a DB outage the app is unusable anyway (every page needs data), so locking out costs nothing extra. The deduped first-throw log gives operators the misconfiguration signal without a per-request storm.
- **Zero-DB claim layering:** the guard always calls `getSession` (cookie names are better-auth's business by design); the no-cookie short-circuit is their verified internal. Our unit tests pin the mapping (null → redirect; throw → fail-closed), the e2e suite pins the empirical property (green with unreachable DB). No "not called" assertion — it would force cookie-name reading.
- **Forward contracts (not scope):** Next's docs warn proxy alone is never the full defense — matcher exclusions also skip Server Actions on excluded paths (ours exclude static assets only, so Action POSTs to page URLs remain guarded). The first protected mutation (Epic 2's actions) must add its own session check. The crawl derives from the `app/` tree, so future routes (Epic 2's `/people/[id]`, 9.3's `api/backup`) join the anonymous-side coverage automatically; 4.5's authenticated not-found shape is 4.5's own probe, not this crawl's claim.

## Verification

**Commands:**
- `pnpm lint` -- expected: exit 0 (guard/proxy/e2e clean; no hex literals)
- `pnpm typecheck` -- expected: exit 0
- `pnpm test` -- expected: exit 0 incl. new `guard.test.ts` (vitest remains src-only)
- `pnpm build` -- expected: exit 0 with `MONGODB_URI` unreachable (1.1 boot gate; guard must not connect at import/build time)
- `pnpm exec playwright install chromium` (one-time), then `pnpm test:e2e` -- expected: crawl green against fresh build+start (`reuseExistingServer: false` — nothing may occupy :3000); repeat once with `MONGODB_URI` pointing nowhere -- still green (empirical DB-free pin)
- `.github/workflows/e2e.yml` -- expected: valid YAML; first CI run occurs on the first push to `github.com/Bradennis/Logos_church` (owner action)

**Manual checks (live, Atlas — one session, appended to Implementation Notes):**
- Sign in as seeded staff → navigate `/`, `/dashboard`, `/ops` → all render (guard doesn't regress 1.2)
- Authenticated visit to `/login` → form renders, no dashboard redirect
- Expire that session server-side (`session.expiresAt` → past in Atlas) → next navigation lands on `/login`
- Fail-closed: live cookie + `MONGODB_URI` unreachable + restart `next start` → navigate → 3xx `/login`, no 500, exactly one log line
- Unknown path: unauthenticated → `/login`; authenticated → Next 404 (guard fronts auth, not routing)
