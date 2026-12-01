# FR / NFR / CG / SM → Capability Traceability

Preservation map from the final PRD (`prd-Logos-ChM-2026-11-21`, status: final). Every load-bearing PRD claim lands in SPEC.md, `glossary.md`, this map's landing column, or the architecture spine. Full testable-consequence prose lives in the PRD (a `sources:` file) — this map is the completeness check, not a summary.

## Functional Requirements

| FR | Gist | Lands in |
| --- | --- | --- |
| FR-1 | Staff sign-in, session, redirect-everything, no user enumeration | CAP-1 |
| FR-2 | Shell, top nav + active states, search pill, wordmark "Logos" | CAP-1, CAP-2 |
| FR-3 | /ops dark, all else light, tokens-only | CAP-1; spine AD-12; NFR-X1 |
| FR-4 | Add Person, dup warn-not-block, modal 3-close rule | CAP-3 |
| FR-5 | Member table, pagination, last-seen column | CAP-2 |
| FR-6 | Stackable filters + Clear, ≤500ms search | CAP-2 |
| FR-7 | Bulk bar: tag / group / follow-up / message-all, count preview | CAP-2 (actions land CAP-7/8/12/18) |
| FR-8 | Person 360, sums match sources exactly, back preserves state | CAP-4 |
| FR-9 | Notes append-only, attributed, newest-first | CAP-4 |
| FR-10 | Households, ≤1 per Member, roll tick-unit | CAP-5 |
| FR-11 | Visitor/Member/inactive, membership % from checklist | CAP-6 |
| FR-12 | Tag CRUD + folders, 5 colors, counts, delete warning | CAP-7 |
| FR-13 | Tag assignment everywhere, instant pill/count updates | CAP-7 |
| FR-14 | Group CRUD + archive, category chips, capacity bar | CAP-8 |
| FR-15 | Rosters, soft capacity warning | CAP-8 |
| FR-16 | Event CRUD, teams-needed feeds dashboard | CAP-9 (feed CAP-21) |
| FR-17 | Derived live state, badge ≤60s, explicit Event pick | CAP-9 |
| FR-18 | Serve rota, Invite to Serve modal, Coverage bar | CAP-9 (slots UI CAP-21) |
| FR-19 | Roll ticks, idempotent, inactive greyed-override, concurrency ≤5s, counts ≤2s, authorship | CAP-10 |
| FR-20 | Walk-in: Visitor + present + auto Follow-Up + origin Note | CAP-10 |
| FR-21 | Feeds dashboard/ops ≤60s, history, source field | CAP-11 (source spine AD-6) |
| FR-22 | Create Follow-Up board-side or from profile | CAP-12 |
| FR-23 | Drag + tap-to-move, persisted, attributed | CAP-12 |
| FR-24 | Due chips, overdue sorts top, dashboard count matches | CAP-12 |
| FR-25 | Form builder, reorder, "Activate", no public URLs | CAP-13 |
| FR-26 | Staff intake, create-or-match, auto-Follow-Up toggle, ≤60s | CAP-13 |
| FR-27 | Record gift, gapless Receipt #, Batches, anonymous allowed | CAP-14 |
| FR-28 | Batch totals = rows exactly, KPI = filtered rows | CAP-14 |
| FR-29 | Welfare pledged/paid/shortfall, attested opening balances | CAP-16 (balances CAP-24) |
| FR-30 | Confirm against statements, unconfirmed never paid, attributed | CAP-15 |
| FR-31 | Remind/Call from ledger, Follow-Up cards, /ops; template | CAP-17 |
| FR-32 | Audit create/edit/void before→after, voids keep numbers, honest operator limit | CAP-14; spine AD-7 |
| FR-33 | Composer, live recipient count, reachable-known split, merge honesty | CAP-18 |
| FR-34 | Rail interface, free rails per channel, swappable config | CAP-19 |
| FR-35 | Message log rail-honest, per-Member history | CAP-20 |
| FR-36 | Per-channel consent, provable suppression, audited changes | CAP-20 |
| FR-37 | Dashboard real figures ≤5min stale, links land filtered | CAP-21 |
| FR-38 | Serving-need slots open Invite, update on fill | CAP-21 |
| FR-39 | Ops timeline advance, persists, single controller | CAP-22 |
| FR-40 | Heatmap + fund card ≤60s, dark Remind/Call | CAP-22 |
| FR-41 | Prayer wall staff-entered, KPI strip | CAP-22 |
| FR-42 | Assembly stamp, structural scoping, per-Assembly uniques | CAP-23 |
| FR-43 | Hierarchy table, second Assembly insert w/o schema change | CAP-23 |

## NFRs & Constraints

| Source | Gist | Lands in |
| --- | --- | --- |
| NFR-X1 | Handoff acceptance at token-exact fidelity, logged deviation list | Constraints; Success signal; spine AD-12 + test conventions |
| NFR-P1 | ≤500ms ops @5k, pagination, tick ≤2s | Constraints |
| NFR-R1 | Free tiers, no SLA, drilled paper fallback, paid upgrade trigger | Constraints |
| NFR-R2 | Nightly backup, 30d, restore drill, RPO 24h / RTO 4h | CAP-25 |
| NFR-S1 | Everything behind auth, env secrets, rate-limit, HTTPS | CAP-1; Constraints; spine AD-9/AD-10 |
| NFR-A1 | Two existing laptops, /ops at 3m, one-handed roll | Constraints |
| CG-1 | DPC registration + policy + supervisor + foreign-processing declaration, launch-blocking | Constraints; Assumptions (regions) |
| CG-2 | ≤ GH₵ 400/mo envelope, free-first, rail cost stated before switch | Constraints; CAP-19 |
| CG-3 | Act 843 + Meta consent rules | CAP-20 |
| CG-4 | Church-owned code/data, CSV+mongodump export without vendor | CAP-25; Constraints |
| CG-5 | Frozen handoff, deviation control, design-pass-before-build for new surfaces | Constraints |
| CG-6 | Runbook, named operator, officer credential custody | Constraints; CAP-25 (mongodump runbook) |
| CG-7 | Gate order with owners | Constraints; Open Questions (owners) |

## Success Metrics

| Source | Gist | Lands in |
| --- | --- | --- |
| SM-1 | Paper retreat at 90 days (usage + interviews) | Success signal (Sunday demonstration) |
| SM-2 | Register answers ≤10s; roster matches reality | Success signal |
| SM-3 | 100% visitors with Follow-Up ≤48h | Success signal; CAP-10/CAP-13 guarantees |
| SM-4 | ≥95% reminders from Remind; <2 disputes/quarter | Success signal; CAP-16/17 |
| SM-5 | ≤ GH₵ 400/mo from receipts | Success signal; Constraints |
| SM-6 | 1,200 attendees marked ≤45min, 2 staff | Success signal; CAP-10 |
| SM-C1..C3 | Counter-metrics: volume, completeness, granularity | Success signal (counter-metrics line) |

## PRD Open Questions → SPEC disposition

OQ-1 ⛔ flat role → Constraint. OQ-2 SMS rail → Open Question (blocks messaging epics only). OQ-3 ⛔ designs by owner → Constraint (design-pass gate). OQ-4/OQ-5 → Open Questions (defaults assumed). OQ-6/OQ-9/OQ-12/OQ-13 → Open Questions. OQ-7 → CAP-9 (in-app only). OQ-8 resolved (notebook totals) → CAP-16/CAP-24. OQ-10 → Members-only search (Assumptions). OQ-11 → CAP-22 staff-entered. OQ-14 → Open Question. OQ-15 (legal paperwork) → church-side, pre-denomination; not a build item.

## Wrapper-only content (PRD material intentionally not carried)

Narrative user journeys UJ-1..UJ-6 (their load-bearing guarantees are inside CAP-2/10/13/14/16/17 and Success signal), feature "Description" prose, §2 persona detail, research narrative (its economics are in CG-2 constraint + CAP-19 rail rules).

## Spec additions after PRD freeze

CAP-26 Member support records + CAP-16 monthly welfare breakdown — owner scope addition 2026-12-01 (no PRD FR; spec memlog is the source of record). Lands Epic 6 of the epics run as FR-44/FR-45 inventory lines.
