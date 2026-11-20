# Addendum: Logos ChM Brief — Supporting Detail

Depth that belongs in the brief's story but doesn't fit its 1–2 page shape. Downstream PRD/architecture consume this.

## Organizational hierarchy (future-proofing requirement)

The denomination (name TBD; "ChM" in the product name means *church management*, not a denomination) governs in levels: **General/Headquarters (national) → Region → District → Zone → Local Assembly**. v1 serves exactly one assembly, but the data model must:

- Stamp every domain record (member, household, group, event, contribution, follow-up, form) with its owning assembly.
- Represent the assembly inside a parent org-hierarchy table, even if v1 shows no navigation above the assembly.
- Avoid assumptions like "there is only one church" in code identifiers, unique indexes, or route structure.

Rationale: if the national church later adopts the product, it grows upward into multi-assembly scoping and roll-up reporting without a rebuild. How the denomination would license/pay for it is explicitly unresolved — not a v1 concern.

## Known scope gap: general church finances

The frozen design handoff covers **welfare contributions (per-member pledged-vs-paid ledger)** and **giving batches/ledger**, but NOT:

- Recording of tithes, ordinary Sunday offerings, project offerings, special proceeds
- Expenditure tracking and approvals
- Budgets (annual/project) vs actuals
- Financial reports beyond the dashboard KPIs (e.g., income & expenditure statement)

Decision: deferred to **Phase 2**, which will require new design work (new screens — the current design is ground truth and frozen). The v1 contributions data model should not preclude this: funds/ledgers should be modeled as generalizable "funds" with contribution types, so a future Finance module extends rather than competes with what v1 builds.

## Competitor landscape (grounding for "What Makes This Different")

Research digest 2026-11-20 (web sources; prices approximate, verify before quoting externally):

- **Asoriba** (Ghanaian origin): free trial then subscription; pricing scaled by **number of people in the church** — "thousands of cedis a year for a 1,000-member church" per local press; review sites report complaints about expensive per-user renewals and data getting "stuck" (no public API; export friction). Was acquired by Microsoft (2015); current product health unclear. https://africa.businessinsider.com/tech/asoriba-raises-over-500k-to-bolster-its-church-management-app-in/2zrtt79f , https://www.cio-magazine.net/african-church-tech-asoriba-has-acquisition-by-microsoft/ , https://softwarefinder.com/accounting-software/asoriba/review
- **ChurchPlus** (ChurchPlus International, big in Ghana): app-first membership app + "Smart" church admin; **free membership app** as the hook; monetized via admin subscription tiers and its own giving/payments rail; mobile-money support in some tiers. Lock-in critique: churches adopt the whole ecosystem (their app, their payment rail). https://www.youtube.com/watch?v=U353GcG9Wq0 , https://churchplus-international.com/
- **Planning Center / Breeze / ChurchCRM**: USD card billing, no Mobile Money, no Ghanaian addressing conventions; ChurchCRM is free/self-host but dated and zero local support. https://planningcenter.com/ , https://www.churchcrm.io/
- **Multi-level governance**: no mainstream ChMS models national→region→district→zone→assembly hierarchies. Even Church Answers (large-group-structure leader) tops out at campus level, with diocese/architecture hierarchies an acknowledged gap. https://churchanswers.com/
- **ChurchWork/ChurchFlow** (Ghana-focused, newcomer): Free / ~$49 / ~$99 USD per month tiers; markets on transparent Ghana pricing, QR check-in, MoMo positioning; credibility as an established vendor unproven. https://churchwork.io/blog/what-church-management-software-should-cost-in-ghana-a-practical-guide-to-pricing-74d5e9bc/
- **Pain theme**: per-member subscription + foreign-currency billing + no local payment rails + data held on vendor platforms = recurring Ghanaian small-church pain.

## Technical constraints already decided

- Next.js (App Router, TypeScript) full-stack, Tailwind (design tokens provided as `tailwind.theme.json`), MongoDB Atlas, Vercel deploy. Solo developer, commits on `main`.
- Build sequencing: pixel-perfect UI against `design-handoff/` with mock data first; real backend wired feature-by-feature afterward.
- Kiosk surfaces run on lobby tablets; must tolerate flaky connectivity (assumption to verify at architecture).
- v1 messaging: SMS + WhatsApp Business + Email via third-party providers (likely one shared church account set; costs per message — sized for ≤1,500 recipients per broadcast).
