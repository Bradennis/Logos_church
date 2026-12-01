# Glossary — verbatim vocabulary

Distilled from PRD §3; design-handoff vocabulary wins where they overlap. Use these terms exactly in artifacts, UI copy, and code identifiers; synonyms are a discipline violation.

- **Staff User** — an authenticated admin/app user (pastor, secretary, treasurer, deacon). The only account type; flat role in v1.
- **Member** — a person on the roll. A **Visitor** is a person record with visitor status; promotion is a status change. Never "people record."
- **Household** — grouping of Members sharing an address/family unit; the attendance-roll tick unit and same-surname disambiguator.
- **Tag / Tag Folder** — a colored label (exactly 5 handoff colors) filed under a folder; pills on every person surface; live member counts.
- **Group** — a ministry or small group: category, leader, meeting schedule, capacity (soft), roster.
- **Event** — a service or program: title, start/end, location, teams needed. **Live** between start and end.
- **Attendance Roll** — the staff screen where an Event's attendance is marked (tick + quick-add walk-ins). Manual in v1.
- **Attendance Record** — one Member marked present at one Event, with timestamp, authoring Staff User, and capture-source (`staff-marked` in v1). The durable unit.
- **Serve rota** — per-Event assignment of people to Serve slots; **Coverage bar** = filled vs needed; **Invite to Serve** = the invite modal path. Never "volunteer scheduling."
- **Follow-Up** (also **Task**) — care item attached to a person: type (Call / Visit / Pray / Baptism prep), due, assignee, status New/Assigned/Waiting/Done. Lives on the kanban.
- **Note** — free-text timeline entry on a Member profile; append-only in v1.
- **Form** — in-app intake definition (title + ordered fields, active/inactive) driving staff Visitor intake. No public/submittable surface in v1.
- **Contribution** — a recorded gift: Member (optional), amount, Fund, date, method (Cash/MoMo/Cheque), auto Receipt #, filed in a **Batch** (one recording session, typically a Sunday).
- **Welfare Contribution** — per-Member pledged-vs-paid account inside the **Ledger** (welfare ledger). Shortfall = pledged − paid. Not "pencil offerings."
- **Confirmed / Unconfirmed** — reconciliation state against bank/MoMo statements. Unconfirmed money is declared but not proven.
- **Remind / Call** — the two Ledger actions: queue a reminder message / log a call attempt against the Member.
- **Message All** — a composed broadcast (channel chips, subject, `{first_name}` merge) sent to a filtered audience. Not "email blast."
- **Message** — one dispatched (or handed-off) instance to one recipient; Message Log rows are Messages with rail-honest status.
- **Delivery Rail** — the per-channel dispatch/handoff mechanism; swappable config, never product behavior.
- **Ops Center** (`/ops`) — the dark wall display: timeline, heatmap, welfare fund card + Ledger, prayer wall, KPI strip.
- **Assembly** — the local church; every domain record carries its owning Assembly; Assemblies sit in the national→region→district→zone→assembly hierarchy (headless in v1).
- **Fund** — a named money bucket a Contribution targets (Welfare, Building Fund, Thanksgiving…); built for a Phase-2 Finance module to extend.
- **Design Handoff** — the frozen `design-handoff/` package (routes, modals, `prototype_graph.json`, tokens, PNGs). Ground truth; owner overrides + CG-5 are the only deviations.
- **GH₵** — cedi prefix on every money figure, thin space after, tabular-nums (overrides the handoff's "$" placeholder).
