# Deferred work

- source_spec: `_bmad-output/implementation-artifacts/spec-1-1-greenfield-scaffold-with-design-tokens-and-architecture-boundaries.md`
  summary: Enforce the AD-2 rule that app/** may import only actions/queries/components from features (no service/model internals) via an eslint zone.
  evidence: Story 1.1 AC named only the core->feature and feature->feature zones; app code imports no feature modules yet. The zone's except-patterns (actions/queries/components roots and deep paths) should be designed with the first real app->feature consumer in stories 1.2/1.4 to avoid a wrong guard.
- source_spec: `_bmad-output/implementation-artifacts/spec-1-2-staff-sign-in-with-email-and-password.md`
  summary: Add a component smoke test binding LoginForm fields to signInAction (field names, action wiring, generic-error rendering).
  evidence: Requires a component-testing dev dependency (no renderer installed; story 1.2's test doctrine is DB-free unit-only). Until then, live-checklist steps 3-5 (sign-in in a browser, wrong password, 6th attempt) are MANDATORY acceptance gates — they are the only verification of this surface.
- source_spec: `_bmad-output/implementation-artifacts/spec-1-2-staff-sign-in-with-email-and-password.md`
  summary: Trusted-proxy configuration for client-IP resolution if ever deployed behind a non-normalizing proxy or self-hosted (x-forwarded-for is spoofable; Vercel's sanitized XFF is the current trust contract, documented in rate-limit code comments).
  evidence: better-auth/limiter both take the first XFF entry; on Vercel that entry is attacker-uncontrollable, anywhere else the email+IP cap is bypassable per-request. Needs a deploy-topology decision, not code today.
- source_spec: `_bmad-output/implementation-artifacts/spec-1-2-staff-sign-in-with-email-and-password.md`
  summary: Deploy checklist row: in-memory rate limiter and session assumptions are per serverless instance; revisit with shared storage (Redis/DB) if the app ever scales beyond one warm instance or needs cross-restart persistence.
  evidence: Spec froze in-memory storage for v1 (single Vercel instance assumption); cold starts reset buckets. Fine at v1 scale, silent trap at growth.
- source_spec: `_bmad-output/implementation-artifacts/spec-1-2-staff-sign-in-with-email-and-password.md`
  summary: Clean remaining dead code: unreachable `{ ok: true }` union arm, unconsumed `retryAfterMs`, unused `SIGN_IN_ERROR_CODES` export — revisit when the login UI gains retry-after countdown or a change-password surface.
  evidence: All verified present but harmless; union arm keeps useActionState typing symmetric, retryAfterMs is the natural feed for a future countdown UI.
- source_spec: `_bmad-output/implementation-artifacts/spec-1-1-greenfield-scaffold-with-design-tokens-and-architecture-boundaries.md`
  summary: Add a human-facing root README (setup: corepack pnpm, copy .env.example to .env.local, pnpm dev/build/lint/test; owner deploy path).
  evidence: The repo now ships an app but onboarding lives only in the agent-facing AGENTS.md block and the spec's deferred deploy checklist; the owner needs the same steps in human prose. Exceeds story 1.1 intent; cheap to add with the first deploy work.
- source_spec: `_bmad-output/implementation-artifacts/spec-1-4-admin-shell-top-nav-wordmark-search-pill-presence.md`
  summary: The authenticated shell composition — the `(shell)` layout's TopNav mount and session→avatar wiring — has no committed automated pin; regressions there ship with every gate green.
  evidence: Pre-verified by the verification-gap layer with three mutation demos (dropping the Suspense/ShellNav block ships without a top bar; a `sessionInitials(session)` miswire type-checks and leaves the avatar permanently neutral; dropping the try/catch 500s every shell route), all gates green. Vitest is src-only and the e2e suite is anonymous-only by its zero-DB design, so the async server-component layout is unreachable from any repo test; the reachable pin (`top-nav.test.tsx`) covers the component, not the composition. Settling decision: the owner's repo-level test-infra choice (authenticated-e2e credential contract — first filed as an owner option in the 1.3 review, not adopted).
- source_spec: `_bmad-output/implementation-artifacts/spec-1-5-per-route-theming-dark-is-scoped-to-ops.md`
  summary: Epic-1's literal e2e obligation — a computed-token difference between rendered probe routes in (shell) vs (ops) — remains unmet; 1.5 ships anonymous spirit-level pins instead (owner decision 2026-12-17, option A).
  evidence: Both probe routes sit behind the frozen auth guard and CI is anonymous/zero-DB (1.3 posture), so a literal authenticated render-and-diff needs the owner's repo-level test-infra decision (authenticated-e2e credential contract — the same decision deferred by the 1.3 and 1.4 reviews). Until then the per-route dark/light render is a live human check; the cascade and the data-theme scope are pinned anonymously.
