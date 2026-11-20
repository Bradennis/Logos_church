<!-- bmad:context -->
<!-- Verified 2026-11-20 against 60d46d3. Managed by bmad-project-context; edits inside this block are replaced on refresh. Keep anything you want preserved outside the markers. -->

## Logos ChM

Church membership & administration system (ChMS): admin-only web app plus lobby kiosks and a public giving page.
Decided stack: Next.js (App Router, TypeScript) full-stack, Tailwind, MongoDB Atlas, deploy on Vercel — app not yet scaffolded.
Design ground truth lives in `design-handoff/`; BMAD planning artifacts live in `_bmad-output/`.
Working product name is "Logos ChM" in docs and code identifiers.

## Policy

- Never edit anything in `design-handoff/` — it is the frozen design ground truth; the app is built to match it, not the reverse.
- UI wordmark is "Logos" (overrides the handoff's "Logo" placeholder).
- Solo repo: commit directly to `main`.
- v1 scope: core admin + real messaging (SMS/WhatsApp/Email). No payment gateways — giving surfaces record gifts, they do not process payments.

## Where things are

- `design-handoff/AGENTS.md` — product rules, routes, modals, naming vocabulary, acceptance test. Read before any UI work.
- `design-handoff/prototype_graph.json` — machine-readable interaction spec; acceptance = every `interactions[]` entry works.
- `design-handoff/tokens.css` / `tokens.json` / `tailwind.theme.json` — exact design tokens; copy into the app's theme, never re-derive colors by eye.
- Planning artifacts: `_bmad-output/planning-artifacts/`; implementation artifacts: `_bmad-output/implementation-artifacts/`.

## Running and verifying

- TODO — no app code yet. On first scaffold (Next.js + pnpm), record the real dev/build/test commands here and verify on the next refresh.

## Conventions that differ from defaults

- Kiosk routes (`/kiosk/*`) and public `/give` render OUTSIDE the admin shell — no top nav, different chrome. Members never log in.
- `/ops` renders dark (`data-theme="dark"`, Space Grotesk); every other admin route stays light, even when an app-wide dark mode later lands.
- Money figures: tabular-nums, `GH₵ ` prefix with thin space — currency is Ghana cedis (overrides the handoff's `$ ` placeholder prefix; all other handoff typography rules stand).

<!-- /bmad:context -->
