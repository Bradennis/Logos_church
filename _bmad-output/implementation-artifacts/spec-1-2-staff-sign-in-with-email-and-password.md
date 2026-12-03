---
title: '1.2 Staff sign-in with email and password'
type: 'feature'
created: '2026-12-03'
status: 'in-progress'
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
- [ ] `package.json` -- add better-auth 1.7.29, @better-auth/mongo-adapter 1.7.29, mongodb 7.9.1; script `seed:staff` -- pin install.
- [ ] `src/core/db.ts` -- lazy singleton from env; export getDb -- AD-4/AD-13 foundation.
- [ ] `src/core/auth/index.ts` -- better-auth instance with all config invariants -- AD-9.
- [ ] `src/features/auth/{schemas.ts,actions.ts,components/login-form.tsx}` + `app/(auth)/login/page.tsx` -- sign-in flow with generic error -- FR-1/NFR-S1.
- [ ] `src/migration/seed-staff.ts` -- staff seeding CLI, Zod-validated, server-only -- AD-18 pattern; no public registration.
- [ ] Tests for all five matrix rows (stub-inject auth API; no live DB).
- [ ] Append the live-verification checklist to Implementation Notes (set MONGODB_URI, run seed:staff, sign-in → cookie + /dashboard, wrong password → generic error, 6th rapid attempt → rate-limited).

**Acceptance Criteria:**
- Given stubbed failures, when any credential failure occurs, then the action returns the identical generic INVALID_CREDENTIALS message (test-proven).
- Given the exported auth config, then 12h session, rate limit 5/10m on sign-in, email+password only, role default staff (test-proven).
- Given bad CLI args or no DB, when `pnpm seed:staff`, then non-zero exit with named cause (test-proven).
- Given `pnpm build` with an unreachable DB, then build exits 0 (lazy connection).
- Live ACs (real cookie issuance, redirect, live rate-limit, scrypt hash in DB): deferred-until-Atlas checklist recorded in Implementation Notes — owner pastes `MONGODB_URI` into `.env.local`, then the checklist runs in one session.

## Implementation Notes

## Spec Change Log

## Review Triage Log
