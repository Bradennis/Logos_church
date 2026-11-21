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

Verified research digest 2026-11-21 (two passes; second pass corrected first-pass claims. Prices change — re-verify before quoting externally).

- **Asoriba** (Ghanaian, Accra, 2015): web admin with member records, financials (GL/tithes/pledges), attendance (NFC + USSD check-in), free member app, bulk SMS, branch management (HQ↔branch only). Pricing: **free ≤50 members, quote-only above** — no published rates; per-member rate claims **unverified**. Giving via card rails (Interswitch partnership); **no documented Mobile Money giving**. Acquired by Microsoft (2015, ~$1.3M per CNN/BBC coverage); ~700 churches signed by 2016. Review volume negligible. https://www.asoriba.com , https://www.cnn.com/2016/05/17/africa/asoriba-church-app-ghana/ , https://www.cubbie.com/asoriba-faith
- **ChurchPlus** (churchplus.co, Nigeria/US, big West-African footprint): membership DB, SMS/WhatsApp/voice comms, child check-in, "Financials", multi-branch, branded app, giving product "Giva". Public pricing **NGN-only, tiered by membership size**: free (≤50), ₦3,000/mo (≤200), ₦6,000/mo (≤500), ₦15,000/mo (≤2,000). Ghana pricing unknown; clientele overwhelmingly Nigerian denominations. https://churchplus.co/pricing/ , https://churchplus.co/clientele/
- **Foreign tools**: Breeze flat **$72/mo USD**; Planning Center ~$15–69/mo USD by attendance; ChurchTrac ~$7/mo; ChMeetings ~$12/mo. All USD card billing, no MoMo, no Ghana addressing. https://support.breezechms.com/hc/en-us/articles/360002438453 , https://www.g2.com/products/planning-center-services/pricing
- **ChurchIT**: free open-source self-hosted (Frappe) — the only real "ownership" alternative today; needs a technical host, no Ghana specifics. https://churchit.app
- **New Ghana-built cohort (2025–26)** — Churchy, FlockSuite, ChurchCast, ChurchWork, Fold, Myklesia, etc.: all market on **GH₵ pricing + MTN MoMo/Telecel/AirtelTigo giving (often via Paystack) + multi-branch**; Churchy and EcclesiaSync already advertise regional/denominational oversight. Vendor marketing — treat as directional. This cohort races the currency+MoMo gap, meaning **currency fit is table stakes, not a moat**. https://churchychms.com/best-church-management-software-ghana , https://flocksuite.com/blog/affordable-church-management-software-ghana-2026-10-19 , https://ecclesiasync.com
- **Multi-level governance gap**: incumbents (Asoriba, ChurchPlus) top out at two-level HQ↔branch; foreign tools are single-church/multi-campus. **HQ→region→district→zone→assembly is unclaimed by any established product** — defensible but being raced by newcomers.
- **Pain themes (evidence-graded)**: USD/naira billing + card-only payment is well-evidenced structurally; MoMo is undeniable market reality (GH₵518.8bn MoMo volume in Aug 2026, Bank of Ghana); per-member billing is what small churches fear but incumbents publish little; **data lock-in complaints: no direct Ghanaian evidence found — ownership is positioning, not a documented incumbent failure.**
- **Implication for the brief**: differentiate on (1) ownership + staff-only economics, (2) unclaimed multi-level governance model, (3) exact-fit design; do NOT claim currency/MoMo as unique once GH-built entrants exist — we simply do it for one church, free of subscription.

## Technical constraints already decided

- Next.js (App Router, TypeScript) full-stack, Tailwind (design tokens provided as `tailwind.theme.json`), MongoDB Atlas, Vercel deploy. Solo developer, commits on `main`.
- Build sequencing: pixel-perfect UI against `design-handoff/` with mock data first; real backend wired feature-by-feature afterward.
- Kiosk surfaces run on lobby tablets; must tolerate flaky connectivity (assumption to verify at architecture).
- v1 messaging: SMS + WhatsApp Business + Email via third-party providers (likely one shared church account set; costs per message — sized for ≤1,500 recipients per broadcast).
