# Addendum: Logos ChM Brief — Supporting Detail

Depth that belongs in the brief's story but doesn't fit its 1–2 page shape. Downstream PRD/architecture consume this.

## Organizational hierarchy (future-proofing requirement)

The denomination (Christian Methodist-type structure) governs in levels: **General/Headquarters (national) → Region → District → Zone → Local Assembly**. v1 serves exactly one assembly, but the data model must:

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

_To be filled from research digest (Asoriba, ChurchPlus, others; pricing models, Ghanaian fit, hierarchy support)._

## Technical constraints already decided

- Next.js (App Router, TypeScript) full-stack, Tailwind (design tokens provided as `tailwind.theme.json`), MongoDB Atlas, Vercel deploy. Solo developer, commits on `main`.
- Build sequencing: pixel-perfect UI against `design-handoff/` with mock data first; real backend wired feature-by-feature afterward.
- Kiosk surfaces run on lobby tablets; must tolerate flaky connectivity (assumption to verify at architecture).
- v1 messaging: SMS + WhatsApp Business + Email via third-party providers (likely one shared church account set; costs per message — sized for ≤1,500 recipients per broadcast).
