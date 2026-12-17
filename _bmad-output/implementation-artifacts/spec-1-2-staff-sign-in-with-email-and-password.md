---
title: '1.2 Staff sign-in with email and password'
type: 'feature'
created: '2026-12-03'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
baseline_commit: '88f2545a24ff4603e9250d92ae2616166be25208'
context:
  - '_bmad-output/implementation-artifacts/epic-1-context.md'
  - '_bmad-output/planning-artifacts/architecture/architecture-Logos-ChM-2026-11-25/ARCHITECTURE-SPINE.md'
  - '_bmad-output/implementation-artifacts/spec-1-1-greenfield-scaffold-with-design-tokens-and-architecture-boundaries.md'
---

<frozen-after-approval>

## Intent

**Problem:** There is no way for staff to prove who they are; every protected surface in later stories presupposes a real session. The v1 conviction is staff-only with zero public registration.

**Approach:** better-auth (email+password only) over the MongoDB adapter, a token-styled `/login` page posting to a Server Action, a staff-seeding CLI in `src/migration/`, and config-level guarantees (12h session, rate-limited sign-in, scrypt hashing). No database exists yet (owner creates Atlas M0 later); everything reads `MONGODB_URI` from env, nothing is hardcoded.

## Boundaries & Constraints

**Always:**
- Deps: better-auth 1.7.29 + @better-auth/mongo-adapter 1.7.29 + mongodb driver (peer ^6/^7, pin 7.9.1). Next 16/React 19 supported by both.
- better-auth config: email+password only, no providers; session `expiresIn` 12h; rateLimit enabled — sign-in capped 5 attempts / 10 min (keyed by email+IP, in-memory store); `role: 'staff'` as constant default additionalField on user (AD-9 flat role); baseURL/secret from `AUTH_URL`/`BETTER_AUTH_SECRET`; scrypt default kept (logged deviation from PRD "bcrypt/argon2", per AD-9).
- ONE generic sign-in failure message for every failure class (unknown email, wrong password, rate-limited is allowed to say "too many attempts, try later") — never distinguish unknown email from wrong password (FR-1).
- DB access: lazy `MongoClient` singleton in `src/core/db.ts` from `env.MONGODB_URI`; nothing connects at build/import time (the 1.1 build gate must stay green with no DB reachable).
- Login UI: token-styled only (no new hex/fonts), Sora, card on page bg, wordmark "Logos"; client form uses `useActionState`/`useFormStatus`; Server Action is the only mutation path (AD-3); shared Zod schema client+server (AD-14).
- Seeding CLI: `pnpm seed:staff --email <e> --name <n> [--password <p>]` — validates args with Zod, creates via server-only better-auth API, prints created user id; refuses to run without MONGODB_URI (exit non-zero with the connection guidance).

**Never:**
- No public registration UI, no sign-up link anywhere; no "forgot password" email flow in 1.2 (no email transport configured).
- No proxy/global guard (story 1.3), no nav/shell chrome (1.4), no mongoose/domain models (1.6+).
- No hardcoded connection strings, secrets, or users anywhere; no changes to `design-handoff/`.
- No client-side call to the better-auth API — server action only.

## I/O & Edge-Case Matrix

(DB-live behavior — actual sign-in, cookie issuance, live rate-limiting — ships as the deferred verification checklist; matrix rows below are provable without a reachable DB.)

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Any credential failure | stub auth API rejects: user-not-found OR invalid-password OR generic | Action returns `{ ok:false, error:{ code:'INVALID_CREDENTIALS', message:'Invalid email or password' } }` — byte-identical for both classes | No enumeration leak; form shows the single message |
| Missing/malformed fields | empty email, bad email, <8-char password | Zod schema errors per-field, no auth call | FieldErrors shape (AD-14) |
| Auth config invariants | inspect exported auth config | session expiresIn = 12h; rateLimit enabled w/ login 5 per 10m; emailAndPassword on, no social providers; user.role default 'staff' | Unit assertion on config |
| Seed CLI bad args | `--email not-an-email` or missing flags | Non-zero exit naming the invalid arg; no DB call | Zod arg validation fail-fast |
| Seed CLI no DB | valid args, MONGODB_URI unreachable/unset | Non-zero exit, clear message; no partial output claimed | Fail fast before creating |

## Code Map

From 1.1 (all green, don't regress): `src/core/env.ts` (Zod env, fail-fast), `eslint.config.mjs` (boundaries + hex ban — new code must import cross-layer legally), `app/layout.tsx` (fonts/tokens), `app/(shell)/dashboard/page.tsx` (redirect target exists), verification via corepack pnpm.

- New `src/core/db.ts` -- lazy MongoClient singleton (getMongoClient/getDb), no eager connect.
- New `src/core/auth/index.ts` -- better-auth instance: mongoAdapter(db), email/password, 12h session, rateLimit, role field; exports `auth` + handler (handler unused until proxy/1.3 but export it).
- New `src/features/auth/schemas.ts` -- signInSchema (email, password min 8) shared by action + form.
- New `src/features/auth/actions.ts` -- `signInAction(prevState, formData)`: parse → `auth.api.signInEmail` → ActionResult; success = `redirect('/dashboard')` (Next cache-friendly redirect).
- New `src/features/auth/components/login-form.tsx` -- client component, useActionState, pending state, generic error line.
- New `app/(auth)/login/page.tsx` -- minimal handoff-style card (no shell chrome).
- New `src/migration/seed-staff.ts` + package.json script `seed:staff` -- CLI above; note: `mutate()`/audit stamping (actor `system:bootstrap`) arrives with 1.6 — CLI marks origin in output for now.
- New tests: `src/features/auth/actions.test.ts` (stub-injected error mapping + schema rows), `src/core/auth/config.test.ts` (config invariants), `src/migration/seed-staff.test.ts` (arg validation, no-DB guard).
- `package.json` -- deps + seed:staff script. `pnpm-workspace.yaml` may need peer notes only if install warns.

## Tasks & Acceptance

**Execution:**
- [x] `package.json` -- add better-auth 1.7.29, @better-auth/mongo-adapter 1.7.29, mongodb 7.9.1; script `seed:staff` -- pin install.
- [x] `src/core/db.ts` -- lazy singleton from env; export getDb -- AD-4/AD-13 foundation.
- [x] `src/core/auth/index.ts` -- better-auth instance with all config invariants -- AD-9.
- [x] `src/features/auth/{schemas.ts,actions.ts,components/login-form.tsx}` + `app/(auth)/login/page.tsx` -- sign-in flow with generic error -- FR-1/NFR-S1.
- [x] `src/migration/seed-staff.ts` -- staff seeding CLI, Zod-validated, server-only -- AD-18 pattern; no public registration.
- [x] Tests for all five matrix rows (stub-inject auth API; no live DB).
- [x] Append the live-verification checklist to Implementation Notes (set MONGODB_URI, run seed:staff, sign-in → cookie + /dashboard, wrong password → generic error, 6th rapid attempt → rate-limited).

**Acceptance Criteria:**
- Given stubbed failures, when any credential failure occurs, then the action returns the identical generic INVALID_CREDENTIALS message (test-proven).
- Given the exported auth config, then 12h session, rate limit 5/10m on sign-in, email+password only, role default staff (test-proven).
- Given bad CLI args or no DB, when `pnpm seed:staff`, then non-zero exit with named cause (test-proven).
- Given `pnpm build` with an unreachable DB, then build exits 0 (lazy connection).
- Live ACs (real cookie issuance, redirect, live rate-limit, scrypt hash in DB): deferred-until-Atlas checklist recorded in Implementation Notes — owner pastes `MONGODB_URI` into `.env.local`, then the checklist runs in one session.

## Implementation Notes

- DEVIATION (2026-12-03) Code Map naming: the adapter is exported as `mongodbAdapter(db, config?)`, not `mongoAdapter` as the Code Map sketched. Used as `mongodbAdapter(getDb(), { client: getMongoClient() })` — passing `client` is what enables the adapter's transaction path (sign-up writes user+account atomically; Atlas M0 is a replica set, so transactions are available).
- DEVIATION/CLARIFICATION (2026-12-03) rate-limit keying: better-auth 1.7.29's built-in limiter keys by **IP+path** (`createRateLimitKey(ip, path)`), not "email+IP" as the spec's Always section claims, and it only runs inside the HTTP router (`auth.handler`). The v1 sign-in path is a Server Action calling `auth.api.signInEmail` directly (AD-3 forbids API routes), which bypasses that limiter. The spec's real pin — 5 attempts / 10 min keyed **email+IP**, in-memory — is therefore enforced in `src/features/auth/rate-limit.ts` (same window/max constants, Map store, pruned at 10k keys), consumed by the action before the auth call. The better-auth config additionally carries `customRules: { '/sign-in/email': { window: 600, max: 5 } }` (overrides the built-in 3-per-10s special rule) so any future HTTP-handler surface is capped with the same numbers. The seed CLI's direct `auth.api.signUpEmail` call is not rate-limited by either (in-process call; by design).
- ADDITION (2026-12-03) `nextCookies()` plugin: required so Server-Action sign-in can set the session cookie through `next/headers` without an app/api route (AD-3). It is the only plugin, so no extra sign-in method surface exists (asserted in config.test.ts).
- HARDENING (2026-12-03): `disabledPaths: ['/sign-up/email', '/request-password-reset', '/forget-password', '/reset-password']` removes the registration and password-reset endpoints at the config level — the spec's Never rules are enforced in code, not just by absence of UI. The seed CLI still creates users via the in-process API, which `disabledPaths` does not (and should not) gate.
- DEVIATION (2026-12-03, pre-logged): hashing stays on better-auth's verified scrypt default (no `emailAndPassword.hash/.verify` override) — the AD-9-allowed deviation from PRD §4.1's "bcrypt/argon2". Asserted in config.test.ts.
- SCHEMA (2026-12-03): `additionalFields.role = { type:'string', required:false, defaultValue:'staff', input:false }` — constant default, never client-settable (AD-9). A future RBAC (OQ-1) extends here.
- ERROR MAPPING (2026-12-03): every non-rate-limit failure — user-not-found, wrong password, falsy success, or an unexpected non-APIError (e.g. DB unreachable) — collapses to byte-identical `{ ok:false, error:{ code:'INVALID_CREDENTIALS', message:'Invalid email or password' } }` (FR-1, byte-equality asserted in actions.test.ts). Upstream 429 maps to `RATE_LIMITED`/"Too many attempts, try again later". Non-APIError failures log one operator-safe JSON breadcrumb (level/event/route/error-name only — never credentials or library messages).
- CLI (2026-12-03): `pnpm seed:staff` = `node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --env-file-if-exists=.env.local --experimental-strip-types src/migration/seed-staff.ts` (type-strip flag needed on local Node 22; real shell env beats `.env.local`). Arg parsing (`--flag value` / `--flag=value`, unknown/duplicate/valueless flags named) + Zod run before any env/DB import. Then env gate (names MONGODB_URI + `.env.local` guidance), then a real ping guard (`serverSelectionTimeoutMS: 8000`) — nothing is claimed as created unless it was. Without `--password` a random 16-char URL-safe password is generated and printed once. Output marks `origin: system:bootstrap` (audit `mutate()` lands with 1.6). Module is import-safe (main-module guard); tests spawn the real entry point as a child process.
- BUG FOUND/FIXED during testing: the arg parser had an infinite loop when a flag was immediately followed by another flag (`i--` + loop `i++` re-read the same index forever); caught by the spawn-timeout in seed-staff.test.ts, fixed by not consuming the next token in that branch.
- TEST SHAPES (2026-12-03): actions.test.ts stubs the core auth module via `vi.mock('../../core/auth')` (+ `next/navigation`, `next/headers`) — no DB/network/Next runtime. config.test.ts asserts invariants against the exported plain `authConfig` (identity-asserted to `auth.options`). seed-staff.test.ts runs the CLI as a real child process with a scrubbed env; the "no DB" case points MONGODB_URI at closed loopback port 1. Full suite: 5 files / 38 tests, all DB-free.
- NOTE (2026-12-03, RESOLVED): the local `.env.local` originally defined `MONGO_URI`; key renamed to `MONGODB_URI` (values never displayed or logged by tooling), stray surrounding whitespace on the URI line cleaned (a leading space caused a MongoParseError), UTF-8 BOM stripped from the file, and the Atlas connection probe (connect + ping) returned OK with the rotated credentials. Owner was advised to rotate the DB password after it appeared in chat.

- REVIEW-1 (2026-12-03): Step-04 patch round applied (triage G1–G4, 19 findings): rate-limiter hardened — IP sanitized to `[0-9a-fA-F:.]` before entering the bucket key (kills `|` separator injection; forged XFF lands in an inert `unknown-ip` token), bucket reset on successful sign-in, hard memory bound via evict-oldest after expired-sweep; new `rate-limit.test.ts` pins casing-insensitivity, per-IP independence, fallbacks, window expiry/recovery via injected `now`, and a drift assertion tying feature constants to the core config. Contract pins added: `signInEmail` called with the exact body+headers, `/forget-password` in `disabledPaths`, `seed:staff` script wiring + `--flag=`/unknown/duplicate parser cases, console breadcrumb spied to contain only the `{level,event,route,kind}` keys and never the error message. URI robustness: client cached on `globalThis` (dev hot-reload no longer leaks pools), invalid connection strings rethrown naming `MONGODB_URI`, db path segment now required by the env schema, seed CLI constructs the client inside the guided try-block. Copy corrections: disabledPaths = HTTP-handler-surface-only wording, env-gate guidance no longer misattributes non-Mongo env failures, one-time-password wording honest for v1, instance-scope limiter guarantee stated. DECISION (finding BH10): the `--experimental-strip-types` flag in `seed:staff` stays — no-op on pinned Node 24, required on local Node 22; the script intentionally serves both.

**Live-verification checklist — PASSED 2026-12-17 (single session, real Atlas M0, `pnpm dev` + in-app browser):**
1. ✅ `pnpm dev` boots against real Atlas: Ready with `.env.local` loaded; first DB touch is lazy (the first sign-in absorbs the Atlas connect — one 5.9–20.3s outlier on a cold pool — later attempts ~0.7–1.2s).
2. ✅ `pnpm seed:staff --email staff@logoschm.test --name "Logos Staff" --password <test>` → exit 0, printed `Created staff user: 6b239b5836f297de38269ffd`. Atlas: `user` doc has `role: "staff"`; `account` doc password hash matches better-auth's real scrypt shape `<32-hex salt>:<128-hex key>` (node:crypto scrypt per @better-auth/utils 0.5.1; 161 chars, plaintext-compared false) — never plaintext. CLARIFICATION: this checklist originally guessed a `scrypt$…` prefix; 1.7.29's actual format is `salt:key` hex. The intent (scrypt-derived, never plaintext) holds.
3. ✅ `/login` → seeded credentials → POST 200 with `set-cookie` (value redacted by browser tooling) → redirect to `/dashboard` (GET 200, "Dashboard placeholder"). Atlas `session` doc: `expiresAt − createdAt = 43,199,999 ms ≈ 12h`, 32-char token.
4. ✅ Known email + wrong password → "Invalid email or password"; unknown email → byte-identical line (string-compared in-browser). Dev logs show the library distinguishes internally (`WARN Invalid password` vs `WARN User not found`) but the client always receives the one generic line. Timings 0.7–1.1s per attempt (scrypt verify on the known-email path); the pinned AC is message byte-equality (test-proven) — no timing equalization was frozen.
5. ✅ Six rapid attempts, same email (input values re-verified by readback before every click after an early run showed the automation harness dropping field values between submits — app-side payloads were correct throughout): attempts 1–5 → generic line + 5× `WARN Invalid password`; attempt 6 → "Too many attempts, try again later" with a 31ms server-side action and NO Better Auth WARN → rejected before any DB credential check. The 10-minute-window recovery was not re-tested live (would idle 10 min); it is pinned by `rate-limit.test.ts` window-expiry/recovery tests with injected `now`.
6. ⏭ N/A until 1.3: no HTTP auth-handler surface is mounted (no `app/api/auth` route). Re-run this step when 1.3 lands the handler.

Session notes: seeded test user `staff@logoschm.test` remains in Atlas (its password was shared in chat during the run — rotate or delete at the owner's discretion); the test browser tab holds a live session cookie from step 3; the seeded email's limiter bucket was at cap when the run ended and auto-expires with the 10-min window.

## Spec Change Log

- 2026-12-03: Implementation complete; no frozen-section changes. Config-level `disabledPaths` hardening and the `rate-limit.ts` action-path limiter were added as faithful enforcement of the frozen Always/Never rules against better-auth 1.7.29's actual limiter semantics (see Implementation Notes). Frontmatter → done; sprint-status → review pending code review and the live checklist.
- 2026-12-03: Three-layer review (blind/edge/verification-gap) → 23 findings triaged (see Review Triage Log; no false positives). Patch round applied; frontmatter honestly reverted done → in-review until verification + live checklist complete. No frozen-section changes; defers recorded in deferred-work.md (component smoke test — live steps 3–5 mandatory meanwhile; trusted-proxy topology; shared-store limiter; dead-code cosmetics).
- 2026-12-17: Live-verification checklist PASSED (steps 1–5 against real Atlas M0; step 6 N/A until 1.3 mounts the HTTP handler — see annotated checklist). Frontmatter in-review → done; sprint-status synced (1-1 tracking was stale vs its own `done` frontmatter — catch-up). No frozen-section changes; no new defers.

## Review Triage Log

| # | Finding (layer) | Verdict | Evidence & route |
|---|---|---|---|
| 1 | Rate-limit key composition unpinned — casing, IP presence, fallbacks untested (verif-gap) | medium | Verified: `actions.ts:59-60`, tests use one literal email + one header mock; deleting `.toLowerCase()` passes all 38 tests. patch → G1. |
| 2 | Window duration, recovery, dual-constant drift unpinned (verif-gap) | medium | Verified: `actions.test.ts` reads MAX from rate-limit itself (self-referential loop); `SIGN_IN_WINDOW_MS` in zero tests; injected `now` never exercised. patch → G1. |
| 3 | `signInEmail` call args never asserted — body/headers pass-through unpinned (verif-gap) | medium | Verified: zero `toHaveBeenCalledWith` in suite; dropping `password` from the body passes green. patch → G2. |
| 4 | LoginForm↔action binding and /login render pinned by nothing (verif-gap) | medium | True, but binding test needs a new component-testing dev dep — outside this story's DB-free doctrine. defer; live-checklist steps 3–5 become MANDATORY acceptance gates. |
| 5 | `disabledPaths` test misses `/forget-password` (verif-gap) | low | Verified: config.test asserts 3 of 4 entries. One-line addition. patch → G2. |
| 6 | `pnpm seed:staff` script wiring + `--flag=value`/unknown/duplicate paths untested (verif-gap) | low | Verified: tests spawn execPath with own flags, never read package.json. patch → G2. |
| 7 | Credential-safe breadcrumb promise unenforced (verif-gap) | low | Verified: no console spy anywhere; `kind: error.name` → `message: error.message` passes green. patch → G2. |
| 8 | Rate-limiter Map grows unbounded under fresh-key flood (edge-case) | medium | Verified `rate-limit.ts:24-29`: prune only at size ≥10k AND only deletes expired; sustained flood grows forever. patch → G1. |
| 9 | Spoofed XFF bypasses cap; forged `|` collides buckets (edge-case) | high | Verified `actions.ts:58-60`: first XFF entry taken verbatim, `|` not sanitized — `'1.1.1.1|v@x.c'` + email `'om'` == victim key. patch (sanitize key material + document Vercel-sanitized-XFF trust contract) → G1; broader trusted-proxy config defer. |
| 10 | Dev hot-reload leaks Mongo pools — singleton not globalThis-cached (edge-case) | medium | Verified `db.ts:10`: module-level `let client` resets on re-evaluation. Standard Next globalThis pattern missing; hits every dev session against Atlas (M0 = 50 conns). patch → G3. |
| 11 | Scheme-valid but unparseable URI crashes CLI outside try, and auth module import, with stack that never names MONGODB_URI (edge-case) | medium | Verified `seed-staff.ts:148-149` sits before `try` at 150; `new MongoClient` throws sync. Empirically reproduced today with the operator's real .env.local typo. patch → G3. |
| 12 | Bucket counts successful sign-ins; no reset on success → 6th legit login locked out (blind) | medium | Verified: consume-before-auth unconditional, no reset-on-success anywhere. Standard fix; AC text speaks of failed attempts. patch → G1. |
| 13 | Comments claim disabledPaths "removes endpoints from the auth API" — HTTP-router-only in 1.7.29 (blind) | low | Verified via config.test itself (`signUpEmail` still a function) + reviewer's dist trace. Correct code, wrong claim. patch → G4. |
| 14 | Duplicated limiter constants, drift-prone (blind) | low | Same root cause as #2. Resolved by #2's cross-module drift assertion. group G1. |
| 15 | Dead code: `{ok:true}` arm unreachable, `retryAfterMs` unconsumed, `SIGN_IN_ERROR_CODES` unused (blind) | low | Verified true. Union arm keeps useActionState typing symmetric; removal is cosmetic. defer. |
| 16 | Env-gate guidance attributes any env failure to MongoDB (blind) | low | Verified `seed-staff.ts:134-144`: true cause IS printed first, then Mongo guidance — misleading ordering for operators. patch → G4. |
| 17 | "the staff member must change it" — no change-password surface in v1 (blind) | low | Verified `seed-staff.ts:172`. Product can't honor the instruction. patch → G4. |
| 18 | Per-instance limiter comment oversells guarantee on serverless (blind) | low | True; spec froze in-memory. patch (comment) → G4 + deploy-checklist row via defer. |
| 19 | `unknown-ip` fallback merges headerless traffic into shared buckets (blind) | low | Verified `actions.ts:59`. Fail-closed rejected (header failure would lock out ALL logins — worse). Explicit comment only. patch → G4. |
| 20 | `seed:staff` hardcodes `--experimental-strip-types` vs engines.node 24 (blind) | low | Verified. Flag is a no-op on 24, required on local 22 — functional as-is. patch (comment) → G4. |
| 21 | URI without db path silently targets `test` db (blind) | low | Verified `db.ts:24-28` + env schema accepts it. Auth collections in `test` = unacceptable silent default. patch → G3. |
| 22 | Spec frontmatter `done` while review + live checklist outstanding (blind) | low | Correct process catch — implementer over-marked. Fixed directly: status → `in-review` until live pass. |
| 23 | Status/bookkeeping: sprint already `review` | false | sprint-status.yaml already synced at step-05 of 1.1 handoff; no action. |

**Groups:** G1 rate-limiter hardening + its tests (#1/#2/#8/#9/#12/#14) → patch. G2 contract-pinning tests only (#3/#5/#6/#7) → patch. G3 URI robustness + dev pool leak (#10/#11/#21) → patch. G4 copy/comment corrections (#13/#16/#17/#18/#19/#20) → patch. Deferred: component smoke test (needs new dev dep; live steps 3–5 mandatory), dead-code cosmetics, trusted-proxy config beyond Vercel contract, multi-instance limiter note into deploy checklist.
