---
id: SPEC-logos-chm
companions:
  - fr-traceability.md
  - glossary.md
  - ../../planning-artifacts/architecture/architecture-Logos-ChM-2026-11-25/ARCHITECTURE-SPINE.md
  - ../../../design-handoff/AGENTS.md
sources:
  - ../../planning-artifacts/prds/prd-Logos-ChM-2026-11-21/prd.md
  - ../../planning-artifacts/prds/prd-Logos-ChM-2026-11-21/research-messaging-ghana.md
---

> **Canonical contract.** This SPEC and the files in `companions:` are the complete, preservation-validated contract for what to build, test, and validate. Source documents listed in frontmatter are for traceability — consult them only if you need narrative rationale or prose color this contract intentionally omits.

# Logos ChM v1 — Staff Church Membership & Administration

## Why

A ~2,400-member Ghanaian assembly runs on paper: registers, welfare notebooks, attendance sheets typed up later or never, follow-up living in one pastor's head. Records are slow, unsearchable, losable; Sunday giving is tallied on tissue paper. This build replaces the paper with one staff-operated system of record in Ghana cedis — a pain to solve for the handful of pastoral/admin staff, a mandate to meet (Ghana Act 843 data-protection registration before member data goes digital), and a vision to realize: the first working instance of what the whole denomination could one day run on, with the church owning code and data outright. The founding bet: members never log in; a well-tooled staff serves the flock better than a member app.

## Capabilities

- **CAP-1** Staff sign-in & protected shell
  - **intent:** A Staff User signs in with email + password and works inside the admin shell (top nav + search pill everywhere, light theme with `/ops` dark) while every unauthenticated visit redirects to sign-in.
  - **success:** CI auth-coverage crawl green for all non-allowlisted routes; NFR-X1 nav/active-state/theming checks pass; wordmark "Logos"; 12h session expiry without in-progress data loss.
- **CAP-2** Member directory, search, filters & bulk actions
  - **intent:** A Staff User browses the Member table with server-side pagination, stackable filters (Members/Tags/Age/Joined/Status + Clear), free-text search by name/household/phone, and a checkbox-driven bulk bar.
  - **success:** filters intersect, Clear restores, count updates live; exact-name search over 2,384 members ≤500ms from any route; responsive at 5,000 members with page render ≤2s cold; bulk bar offers apply-Tag / add-to-Group / create-Follow-Up / Message-All pre-targeted, each previewing its affected count.
- **CAP-3** Add Person with duplicate warning
  - **intent:** A Staff User creates a person (name, email, phone, Household, Tags) from the Add Person modal.
  - **success:** save persists and renders per handoff; name required, email/phone format-validated when present; exact phone/email match surfaces a warn-not-block duplicate step; modal closes on Cancel, Save, and scrim click.
- **CAP-4** Member profile (person 360) & Notes
  - **intent:** A Staff User views one Member's full picture — header card, Tags, Groups, Notes timeline, contribution summary, attendance history, last seen — and acts from it (+New note, Add tag).
  - **success:** contribution summary and attendance history equal the source ledger/records exactly (one source, no second tally); Notes append-only with author + time, newest-first; "< People" restores prior filters/page.
- **CAP-5** Households
  - **intent:** A Staff User groups Members into a Household — the roll tick-unit and same-surname disambiguator.
  - **success:** a Member belongs to ≤1 Household; ticking a Household marks all its Members (drives CAP-10); household editable from profile and Add Person.
- **CAP-6** Statuses & membership progress
  - **intent:** The system distinguishes Visitor / Member / departed-inactive and shows a membership % on the profile.
  - **success:** status required and filterable; staff intake defaults to Visitor; membership % renders whatever the configured stage checklist yields (formula OQ-6).
- **CAP-7** Tags & Tag Folders
  - **intent:** A Staff User creates/rename/recolor/deletes Tags under Folders with live counts, and assigns Tags from Add Person, profile, and bulk actions.
  - **success:** new-Tag modal offers exactly the 5 handoff colors, color required; delete warns with affected member count, then removes pills and updates counts everywhere; Tag filtering returns exactly the assigned set.
- **CAP-8** Groups & rosters
  - **intent:** A Staff User creates/edits/archives Groups (category, meets, leader, capacity) and manages their rosters.
  - **success:** category chips filter the grid; capacity bar reflects roster/capacity; adding past capacity warns but is allowed (soft limit); rosters appear on Member profiles.
- **CAP-9** Events, live state & Serve rota
  - **intent:** A Staff User manages Events (title, start/end, location, teams needed) and fills per-Event Serve slots via the Invite to Serve modal.
  - **success:** live badge appears at start, clears at end within the poll interval; past Events remain listed; Attendance attributes to the live Event or an explicit staff pick — never a silent fallback; an invite records the assignment and updates Coverage bar + dashboard slots without manual refresh. v1 invites are relayed off-system by staff.
- **CAP-10** Attendance Roll & walk-in capture
  - **intent:** A Staff User marks an Event's roll by ticking Households or individuals, with inline walk-in capture.
  - **success:** re-tick shows already-marked, no double count; Household ticks skip inactive Members (greyed, explicit override only); 2–3 concurrent markers see ticks cross-device ≤5s, running count updates ≤2s; every record stores author + timestamp + source `staff-marked`; a walk-in becomes a Visitor present/first-seen today + auto Follow-Up in New (origin: roll walk-in) + system Note.
- **CAP-11** Attendance feeds
  - **intent:** Attendance Records feed dashboard bars, the Ops heatmap, per-Member history/"last seen", and per-Event reports.
  - **success:** a tick appears in dashboard/ops ≤60s; weekly attendance (≈12 services) answerable from profile and Event views; a 3-second connectivity blip retries without losing ticks.
- **CAP-12** Follow-Ups kanban
  - **intent:** A Staff User runs care follow-up on a four-column kanban (New/Assigned/Waiting/Done) with type, due-date, and assignee.
  - **success:** create with assignee lands in Assigned, else New; create-from-profile pre-fills the person; drag **and** tap-to-move persist across reload, attributed in task history; overdue sorts to column top, Today chip accent; dashboard open-count equals non-Done cards.
- **CAP-13** Form builder & staff Visitor intake
  - **intent:** A Staff User builds Forms (title + ordered text/phone/email/choice/date fields, live preview, active/inactive) and uses them to enter paper visitor cards consistently.
  - **success:** no public URL exists for any Form (would-be public path → not-found; CTA ships as "Activate"); intake create-or-matches a Visitor by exact phone instead of duplicating, attaches dated answers + Form origin, auto-creates a Follow-Up (per-form toggle, default on); a completed card enters in ≤60s.
- **CAP-14** Contributions, Batches & Receipt integrity
  - **intent:** A Staff User records gifts (Member optional, amount, Fund, date, method Cash/MoMo/Cheque) filed into Batches with automatic Receipt numbers.
  - **success:** amount > 0, date defaults today, anonymous cash gifts allowed; Receipt # unique, gapless per Assembly, crash-safe, voids keep numbers; batch totals and KPIs equal row sums exactly (integer pesewas); every create/edit/void stores actor + timestamp + before→after, readable in-app per Contribution.
- **CAP-15** Reconciliation
  - **intent:** A Staff User confirms Contributions against bank/MoMo statements (Unconfirmed → Confirmed).
  - **success:** unconfirmed amounts never count as paid or in confirmed totals; state visible + filterable, KPIs separate recorded vs confirmed; each confirmation attributed; staff-recorded cash starts Confirmed, MoMo/cheque start Unconfirmed.
- **CAP-16** Welfare Ledger (pledged vs paid)
  - **intent:** The system keeps per-Member Welfare accounts — pledged, paid, balance, shortfall — answerable in seconds when a family asks at the desk.
  - **success:** a row shows pledged, paid, balance, last payment date/method summing exactly to Contribution records; a per-Member month-by-month breakdown of welfare records is available; "who is in shortfall" is a sorted/filtered view; migration opening balances enter labeled migration-origin, dated, individually treasurer-attested.
- **CAP-17** Remind & Call
  - **intent:** From a Ledger row (light `/contributions` or dark `/ops` overlay) or an open Follow-Up card, a Staff User queues a reminder (Remind) or logs a call attempt (Call).
  - **success:** Remind routes through the consent-suppressed messaging port with an editable, courteous, specific template (amount, date, how to pay) and lands in the Message Log linked to the Member; Call writes a dated attributed Note on the profile; both close via the handoff's cancel/send and cancel/called controls.
- **CAP-18** Message All composer
  - **intent:** A Staff User composes one broadcast from a filter, selection, or the whole roll, with channel chips (SMS/Email/WhatsApp), subject (email), and `{first_name}` merge.
  - **success:** "Send to N" computed live from the current filter/selection and equal to the logged recipient-list length; handoff-rail previews separate reachable-known from reach-unknown before dispatch ("312 targeted · 187 reachable"); personalization renders per-recipient where the rail supports it and says so where it can't.
- **CAP-19** Delivery Rails (free-first, swappable)
  - **intent:** Each channel dispatches through a config-swappable Delivery Rail; v1 ships free rails only.
  - **success:** swapping a channel's rail changes no composer, targeting, logging, or consent code; email automated on a free API tier, dispatching a 1,500-recipient broadcast within 15 minutes (throttled to rail limits); WhatsApp a staff-handoff rail that states its real constraints in-product (saved-number-only, ~256/list cap, ~2 staff-hours/full send) and emits numbered staff-executable batches (~200, tracked to done) with staff marked-sent; SMS ships handoff or pay-as-you-go per OQ-2 config.
- **CAP-20** Message Log & consent suppression
  - **intent:** Every send is logged rail-honestly, and nothing marketing-shaped reaches a Member without recorded per-channel consent.
  - **success:** the log answers what/whom/when/which-rail/status for 12 months (API: delivered/failed; handoff: staff-marked); per-Member history shows on the profile; opted-out Members are excluded with the count shown pre-dispatch and provably receive nothing (suppression logged with reason); consent changes dated + attributed.
- **CAP-21** Dashboard: day at a glance
  - **intent:** A Staff User lands on real, current figures — KPI cards, giving trend, attendance bars, open follow-ups, upcoming services, serving-need slots.
  - **success:** each KPI equals the same query run against its source list, staleness ≤5min; "View all ›" links land on the matching filtered route; serving-need slots open Invite to Serve and update on fill.
- **CAP-22** Ops Center (dark service wall)
  - **intent:** The service team runs `/ops` during live services: timeline, attendance heatmap, welfare fund card + Ledger, prayer wall, 5-KPI strip.
  - **success:** advancing the live node is instant on the wall and persists; roll ticks and recorded gifts appear ≤60s; Remind/Call overlays behave exactly as CAP-17 in dark; staff-entered prayer requests render newest-first; single controller device in v1.
- **CAP-23** Assembly-scoped data model
  - **intent:** Every domain record belongs to an Assembly inside the denomination hierarchy — invisible in v1, expensive to retrofit later.
  - **success:** no query path can return another Assembly's records; unique indexes (Receipt #) are per-Assembly; a second Assembly with parent chain (national→region→district→zone→assembly) inserts with zero schema change; no Assembly picker in the UI.
- **CAP-24** Register migration
  - **intent:** The paper register and welfare notebook migrate in as a launch work-package, not a footnote.
  - **success:** a CLI importer (shared repositories + audit, actor `system:migration:{runId}`) lands Members/Households/Tags/Groups and attested welfare opening balances from signed CSV; `--dry-run` rehearses against a disposable staging DB; receipt counter seeded once; dedupe pass per CAP-3 exact-match rules; treasurer sign-off sheet completed pre-go-live.
- **CAP-25** Export, backup & recovery
  - **intent:** The church exports everything and recovers from loss without vendor assistance.
  - **success:** staff-authenticated CSV export covers every entity class including the audit trail; nightly cron (Hobby 1/day) pushes a per-collection JSON export to church-owned storage; restore rehearsed once pre-launch against RPO 24h / RTO 4h; raw mongodump/restore documented in the runbook as operator-run.
- **CAP-26** Member support records (transport, funeral, wedding, christening…)
  - **intent:** Staff record support **given out** to a Member — transport money, funeral/wedding/christening gifts and other benevolence — as dated, attributed facts on the person.
  - **success:** the profile shows a Support Received section (type, amount, date, note) separate from welfare pledged/paid; totals derive from the single money module and group by month; every record is audited; support **never** alters welfare paid/balance and does not make the app a bookkeeping system (Phase-2 boundary holds).

## Constraints

- `design-handoff/` is frozen ground truth — the app is built to match it. The only deviations are the NFR-X1 logged list plus the genuinely new staff surfaces (attendance roll, intake entry, audit view), each getting a lightweight handoff-style design pass **before** build (CG-5).
- Staff-only, absolutely: zero member/congregation-facing surfaces in v1; any reachable unauthenticated route is a release-blocking bug (proxy guard + CI crawl).
- Vocabulary: the glossary (see `glossary.md`) and design-handoff naming are used verbatim in artifacts and code identifiers; synonyms are a discipline violation.
- Money: integer pesewas in storage; `GH₵ ` + thin space + tabular-nums in display; no float math, no `$` anywhere. The system records gifts and **never processes payments** — no gateways, charging, or payouts (permanent v1 position).
- CG-2 cost envelope: total infrastructure + messaging ≤ GH₵ 400/month; rails free-first, no paid messaging API in v1; any rail switch states its monthly cost before adoption.
- CG-1 is launch-blocking **before member data enters**: DPC controller registration (budget top tier — the ≥250-member trap), published privacy policy, named data protection supervisor, foreign-processing declaration (Atlas London + Vercel US).
- CG-4 ownership: repo and all cloud accounts church-owned and officer-held; export-without-vendor exists for every entity (CSV + mongodump path) and the drill is rehearsed.
- CG-6 bus factor before launch: runbook executable by a named non-developer operator (deploy, restart, restore, add user); all credentials held by a named church officer; a one-page "Sunday is down" card at the treasurer's table.
- NFR-R1 honesty: free tiers carry no availability percentage; the promise is a drilled paper-sheet fallback protocol, and the first paid-tier upgrade moves in after one service-day outage.
- NFR-P1/A1 floors: member ops ≤500ms at 5,000 Members; server-side pagination everywhere; roll tick persisted ≤2s at 2,400 rows; works on the church's two existing laptops; `/ops` legible at 3m; roll usable one-handed on a trackpad, standing.
- Single flat staff role (OQ-1 resolved): every authenticated Staff User can do everything; RBAC may add fields later, no permission UI in v1.
- Implementation follows `ARCHITECTURE-SPINE.md` (AD-1…AD-18, pinned stack). A violation means updating spec/spine first — never a silent local deviation.
- OQ-3 resolved-by-default: the owner-solo-developer draws the roll and intake screens in handoff style, reviewed by Ama (roll) and Efua (intake), before any UI story for those surfaces is written.

## Non-goals

- Any member- or congregation-facing surface in v1 — member logins/apps, check-in kiosk, giving kiosk, public `/give`, public form links. **Deferred, not dead:** handoff designs retained; records are source-stamped (CAP-10/CAP-14) so later surfaces plug in without migration.
- Automated attendance capture (kiosk/clock-in/biometrics); attendance is a staff-marked roll.
- Payment processing of any kind; general church finances (budgets, expenditures, statements — Phase 2 behind the same Funds model).
- Multi-assembly live operation, roll-up reporting, hierarchy navigation UI (data model only, CAP-23).
- Native mobile apps; RBAC/roles; duplicate-merge tooling and fuzzy search; message thread/reply handling (sends are one-way); automated Serve-invite delivery; multi-display `/ops` sync; event ticketing; document/media management; accounting export formats beyond CSV.

## Success signal

- One Sunday, on the real system: two staff mark ≈1,200 attendees within 45 minutes; the treasurer records the batch and reconciles the welfare ledger against the MoMo statement that same night and defends every figure from the audit trail; the Monday "what do we owe them?" question is answered from the screen in ≤10 seconds; 100% of Sunday's visitors exist in the register with a Follow-Up within 48 hours; the NFR-X1 acceptance run (every `prototype_graph.json` interaction on built routes, Playwright) passes with token-exact fidelity — and the monthly provider receipts total ≤ GH₵ 400.
- Counter-metrics (do **not** optimize): messages-per-month, data-entry completeness, attendance-granularity perfection. An honest ~95% roll beats a perfect one staff abandon by week 3.

## Assumptions

- 12-hour session expiry; search pill covers Members only; Notes immutable in v1 (OQ-5).
- Staff-recorded cash starts Confirmed, MoMo/cheque Unconfirmed; handoff rails record staff-marked-sent only (labor ≈2 staff-hours/full send — time and correct).
- Sunday staffing is 2 staff + 2 devices; the roll groups by Household with expand-to-individuals, with inline add-Visitor-and-mark-present.
- Vercel Hobby is acceptable for a church staff app **pending a written ruling** (Pro ≈ GH₵ 290/mo is the CG-2 fallback); better-auth's scrypt default is kept despite the PRD's bcrypt/argon2 wording, **pending owner blessing**.
- Atlas M0 in AWS eu-west-1 (London) + Vercel default US region, both declared as foreign processing; browser-support floor set by the two existing laptops.

## Open Questions

- OQ-6: the denomination's actual membership-progress checklist — stages, and Tags or a dedicated stage model?
- OQ-12: final live-badge wording now that kiosks are deferred (design sign-off).
- OQ-2: SMS rail — staff-handoff or pay-as-you-go? Pay-as-you-go carries a ≥3-week sender-ID registration lead time (CG-7 calendar risk).
- OQ-9: name every CG-7 gate owner (DPC applicant, data-prep crew lead, WhatsApp number custodian, training scheduler) before build starts.
- OQ-13/OQ-14: who runs the "save our number" campaign, and the 90-day WhatsApp reach target before it counts as a real channel?
- Vercel Hobby terms for a church org: written confirmation from Vercel support, or budget Pro now?
- Scrypt blessing: accept better-auth's scrypt default over the PRD's bcrypt/argon2 wording?
- OQ-4: manual dedupe acceptable once during migration (assumed), or is a merge tool needed?
- OQ-5: does Act 843 correction pressure require audited Note deletion despite the immutability assumption?
