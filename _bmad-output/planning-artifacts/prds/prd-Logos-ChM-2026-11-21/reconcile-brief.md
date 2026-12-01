# Reconciliation Extract: Brief + Addendum → PRD

**Sources:** `briefs/brief-Logos-ChM-2026-11-20/brief.md` + `addendum.md` (updated 2026-11-21)
**Target:** `prds/prd-Logos-ChM-2026-11-21/prd.md` (status: draft, 2026-11-21)
**Method:** Gap analysis only — matches are not restated. Owner scope overrides logged 2026-11-21 (kiosks cut, public /give cut, public form links cut, free-first messaging, manual staff attendance) are treated as authoritative and are NOT flagged.

---

## A. Brief/addendum promises NOT covered by the PRD (excluding overridden items)

### A-1. "Owns the software" — code ownership claim silently narrowed to data export — SEVERE
Brief (Exec Summary): the church "**owns the software and its data outright** — no vendor holding the registers hostage." Brief (What Makes This Different): "The church owns **the code and the database**… the data exports **and the code** belong to the church," with the honesty caveat "(Not zero-dependency: the app runs on standard cloud hosting)."

PRD CG-4 guarantees only **CSV data export** of "Members, Contributions, Attendance Records, Messages" without vendor assistance. Gaps inside this:
- **Code ownership appears nowhere in the PRD** — no statement that the repo/code belongs to the church, no self-host/portability posture for the app itself (the brief explicitly conceded cloud dependency, but still asserted code ownership; the PRD drops the assertion entirely).
- **The export list is narrower than "export everything":** Tags, Groups, Events, Serve rotas, Follow-Ups, Notes, Forms/answers, consent records, and the audit trail (FR-32 before→after values) are not named in CG-4, though FR-42 stamps them Assembly-owned. "No hostage registers" arguably requires the whole database, not four entities.
- The brief's "not zero-dependency" honesty note (brief's own anti-overclaim discipline) is absent from the PRD.

### A-2. Training: "Training is a day, not a course" — dropped entirely — SEVERE
Brief (The Solution): "Staff are the only users. **Training is a day, not a course.**" Brief (Who This Serves): "mixed comfort with technology, **training provided**."

The PRD has **no training requirement, deliverable, or success measure anywhere.** SM-1 tests "staff say they would not go back" at 90 days, and SM-6 times Ama on Sundays — both presuppose trained staff, but nothing owns getting them trained. The brief also implies day-of/early-Sunday rollout support expectations ("staff would not go back" is an adoption claim); the PRD's only rollout items are backups, sign-in, CSV export (§6.1) and the DPC/Sender-ID calendar (OQ-9). With kiosks cut, *every* interaction is now staff-operated software (roll marking, intake entry, gift recording) — the training promise became **more** load-bearing under the overrides, and was dropped anyway. TheEfua persona is explicitly "wary of computers" (§2.3 UJ-1) — training is the mitigation the brief named and the PRD lost.

### A-3. Phase-2 "funds generalizable" data-model constraint — COVERED (verified, not a gap)
Addendum: "funds/ledgers should be modeled as generalizable 'funds' with contribution types, so a future Finance module extends rather than competes." PRD Glossary ("Fund") + §5 Non-Goals replicate this almost verbatim. FR-27/FR-28 make Fund a first-class field/filterable dimension. No gap. (One soft note: the addendum says contribution **types** as well as funds; FR-27's Fund+method model plausibly covers it, but "Fund ≠ taggable type for non-welfare pledge kinds" is untested — architecture watch item, not a brief gap.)

### A-4. Organizational hierarchy requirements — COVERED (verified, not a gap)
Addendum's three data-model mandates (stamp every domain record; assembly inside parent org-hierarchy table; no "one church" assumptions in identifiers/indexes/routes) map 1:1 to FR-42/FR-43 consequences, including per-Assembly unique indexes and route-structure neutrality. PRD even extends the stamp list (Attendance Record, Message). No gap.

### A-5. Success criteria — mostly COVERED, one weakening
| Brief criterion | PRD | Status |
|---|---|---|
| Paper retreats within one quarter | SM-1 @ 90 days (attendance→Roll per override) | Covered |
| Register answers in seconds; roster current ≤1 week | SM-2 (≤10s timed, 1-week audit) | Covered |
| Every visitor → follow-up within 48h | SM-3 (100%, incl. walk-ins) | Covered |
| Ledger trusted; reminders from system; no disputes | SM-4 (≥95% Remind-originated, <2 disputes/qtr) | Covered |
| Costs fit "a small line in the assembly budget" | SM-5 ≤ GH₵400/mo | Covered (sharpened) |

No gap, except the adoption half of "paper retreats" leans on a 5-question interview with no training/rollout support behind it (see A-2).

### A-6. "Reminders from the ledger **and follow-up list**" — partially dropped — MINOR
Brief (Solution, Messaging): "per-member reminders from **the ledger and follow-up list**." PRD FR-31 places Remind/Call only on the Ledger (admin + /ops). The Follow-Ups kanban has no Remind/Call affordance in FR-22–24 or §4.7. Not an overridden surface — a quiet drop of a brief capability.

### A-7. Addendum build sequencing (mock-first, then wire) — silently dropped — MODERATE
Addendum (Technical constraints): "**Build sequencing:** pixel-perfect UI against `design-handoff/` with mock data first; real backend wired feature-by-feature afterward." The addendum states "Downstream PRD/architecture consume this." The PRD never carries the sequencing decision forward (§6.1 says "wired to real data end-to-end" — a scope statement, not a sequence). Either the owner reversed this (should be memlogged like the other overrides) or the PRD dropped a decided constraint; architecture will inherit an ambiguity.

### A-8. Vision tails not carried — LOW
Brief Vision lists three "next acts": Finance ✓ (§5), multi-assembly ✓ (§5), "**live operations — deeper Ops Center integrations on service days**" — the PRD's §5 covers clocking-style attendance but never lists broader Ops integrations as a named later-version direction (the north-star report line survives as a JTBD; fine). Minor completeness only.

---

## B. Qualitative content the FR structure drops

### B-1. Tone/voice of system-generated text: "reminders that stop being awkward" — SEVERE (as requirements-gap)
Brief (Who This Serves): success for the congregation = "accurate welfare reminders **that stop being awkward**." PRD §2.1 JTBD echoes "trustworthy and **never awkward**" — and then **no FR ever constrains message copy.** FR-31 says Remind "composes/queues per the active Delivery Rail" — silent on whether staff get a pastoral default template, a tone guideline, or a bare empty box; FR-33 constrains mechanics (merge tags, counts), not voice. SM-4's "disputed reminders <2/quarter" is a lagging proxy for a property nothing in the build produces. This is the brief's core trust thesis ("accurate AND kind"), reduced to a metric with no generating requirement. The accuracy half is heavily engineered (FR-29–FR-32); the awkwardness half has zero coverage — and free-first handoff rails (staff pasting text into WhatsApp) make copy guidance *more* necessary, since the staff member is now the typesetter.

### B-2. "Corridor conversation" feedback loop — MINOR
Brief (What Makes This Different): "The customer is the developer's own assembly; **feedback is a corridor conversation**." The PRD drops this, and the nearest surviving structure (CG-5: frozen handoff, new surfaces need a design pass **before build**) actually works against the one structural advantage the brief named. Not a requirement per se, but it should constrain OQ-3 (who draws the roll/intake designs, when) and CG-5's deviation process: the PRD should state how a corridor-level change to an undesigned surface gets absorbed without ceremony.

### B-3. Competitive positioning constraints — VERIFIED COMPLIANT, one dropped constraint-context note
- Addendum: "**do NOT claim currency/MoMo as unique** once GH-built entrants exist." PRD complies — no currency/MoMo-unique claims anywhere; differentiators kept are ownership + staff-only economics + hierarchy + exact-fit design, matching the addendum's implication list. ✓
- "Data lock-in complaints: no direct Ghanaian evidence — **ownership is positioning, not a documented incumbent failure**." The PRD's CG-4 treats export as a hard requirement regardless, which is the honest stronger form; fine, but the brief's anti-overclaim framing is lost (see A-1).
- Dropped: the **urgency framing** ("this window is real but won't stay open forever"; hierarchy gap "defensible but being raced"). No PRD statement preserves why FR-42/43 are launch-blocking-vs-nice-to-have. Low severity for a build contract; worth one sentence in §4.13 rationale.

### B-4. Trust language — mostly absorbed (verified)
"The ledger is trusted" → SM-4 + FR-32 audit trail ("correctable but never silently") + FR-30 attribution. The brief's trust thesis is well preserved on the money side. The people side ("the register survives us") survives as JTBD 2.1 and FR-42/43. No further gap.

---

## C. Contradictions without a logged override

### C-1. Form "publish" semantics — PRD contradicts the frozen handoff it declares binding — SEVERE
Handoff (binding per PRD §0/§3/NFR-X1): **New Form modal** includes a "**publish**" control (AGENTS.md Modals; `overlay-new-form.png`), and FR-25's consequence is "**No public URL exists for any Form in v1; a request to a would-be public path returns not-found.**" PRD §0 says "every other handoff rule, screen, **modal** and interaction stands unamended," and NFR-X1 demands built modals match the handoff. The override cut *public form links* but never said what the in-modal **publish** CTA becomes (rename to "Activate"? removed? no-op?). `/forms` "Active form list" and FR-25's active/inactive state imply activation, but the deviation inside a *built* modal is undeclared — as written, the acceptance test (NFR-X1 + handoff's "each action button opens its modal / modals close") and FR-25 are mutually unsatisfiable for that control. Needs either an FR-25 carve-out naming the publish→activate substitution or an OQ.

### C-2. Remind/Call modals: dark-only design vs required light use — undeclared deviation — MODERATE
Handoff: "Remind Member / Call Member … **(dark, used in Ops)**" — designed once, dark, opened only from /ops (prototype_graph confirms: both `open-overlay` triggers originate on "Screen — Ops Center REMIX"). PRD FR-31 requires them "from a ledger row (**admin** or /ops)" — i.e., a **light-theme variant that does not exist in the frozen design**. NFR-X1's deviation list (kiosks, /give, kiosk CTA, attendance roll, intake entry) and CG-5's "genuinely new staff surfaces" list **omit this third new surface**. Either add it to the CG-5 pre-build design-pass list or restrict FR-31 to /ops.

### C-3. Follow-up-list reminders dropped (see A-6) — MINOR contradiction between brief Solution text and FR-31's placement.

### C-4. Non-contradictions verified (explicitly cleared)
- "Check-in LIVE" badge text vs manual attendance → handled (FR-17 assumption, OQ-12, design sign-off required). ✓
- /events "Open Kiosk Screen ›" CTA → cut and listed in NFR-X1 deviations. ✓
- Free-first messaging vs brief "real SMS/WhatsApp/Email" → logged override, acknowledged in FR-34's assumption tag. ✓
- Ops heatmap source (kiosk check-ins → staff roll) → FR-40 restates source; consistent. ✓
- Session/auth, "no unauthenticated surface" → consistent with admin-only rule #1; overrides make it stricter, not contradictory. ✓

---

## D. Modal audit — the brief's "11 modals" vs the PRD's 10 built routes

Handoff modal inventory (AGENTS.md "Modals" + prototype_graph boards): **11 modals** (the 10 bullets, counting Remind and Call as two — matches the brief's "11 modals").

Trigger audit from `prototype_graph.json` `open-overlay` interactions — origin screens verified per modal:

| # | Modal | Handoff trigger route | Route built in PRD? | PRD handling | Verdict |
|---|---|---|---|---|---|
| 1 | Add Person | /people | ✅ | FR-4 (full modal behavior incl. scrim close) | ✅ Valid |
| 2 | Add Contribution | /contributions | ✅ | FR-27 | ✅ Valid |
| 3 | New Tag | /tags | ✅ | FR-12 (5 colors, required) | ✅ Valid |
| 4 | New Group | /groups | ✅ | FR-14 | ✅ Valid |
| 5 | New Event | /events | ✅ | FR-16 | ✅ Valid |
| 6 | New Follow-Up | /follow-ups **and** /people/:id | ✅ both | FR-22 (both entry points) | ✅ Valid |
| 7 | New Form | /forms | ✅ | FR-25 | ⚠️ **Contradiction C-1**: "publish" CTA semantics unresolved vs "no public URL" |
| 8 | Message All | /people ("Email People" button) | ✅ | FR-33; FR-7 pre-targeted from bulk selection | ✅ Valid |
| 9 | Invite to Serve | /dashboard ("Invite ›" ×4) | ✅ | FR-18 + FR-38 | ✅ Valid |
| 10 | Remind Member | /ops only (dark) | ✅ | FR-31 (admin + /ops) | ⚠️ **Undeclared deviation C-2**: light variant undesigned |
| 11 | Call Member | /ops only (dark) | ✅ | FR-31 | ⚠️ Same as #10 |

**Key findings:**
- **No modal is orphaned by the route cuts.** Every `open-overlay` trigger lives on one of the 10 built routes; the cut routes (/kiosk/checkin, /kiosk/giving, /give) own only `navigate-to` interactions (give → Payment Complete, auto-return timers) — zero overlays originate there. The only handoff interaction whose *destination* was cut is /events "Open Kiosk Screen ›" (logged deviation).
- **All 11 modals remain in scope** — the PRD says so explicitly (§6.1 "10 admin routes + 11 modals") and the audit confirms that is coherent, with the two warnings above.
- **Two modals need modification or a deviation entry** (#7 publish CTA; #10–11 light variant). Neither is covered by NFR-X1's deviation list or CG-5's pre-build design-pass list; #7 is a live FR contradiction, #10–11 an acceptance-test hole.
- 13 routes → 10: the 3 cut routes account for exactly the difference; brief's route count reconciles with the PRD under the logged override. ✅

---

## E. Gap register (severity-ranked)

| # | Gap | Type | Severity | Suggested resolution |
|---|---|---|---|---|
| 1 | Code ownership ("owns the software / code belongs to the church") absent from PRD; CG-4 export list omits Tags/Groups/Events/Follow-Ups/Notes/Forms/audit and narrows "everything" to 4 entities + CSV | A-1 Dropped promise | **High** | Add code/IP ownership line + either widen CG-4 ("full database export") or make the CSV-4 an explicit logged narrowing |
| 2 | Form modal "publish" CTA vs FR-25 "no public URL" — contradiction inside a built modal, acceptance-test unsatisfiable as written | C-1 Contradiction | **High** | FR-25: state publish→activate substitution as a logged handoff deviation, or raise OQ |
| 3 | "Training is a day, not a course" + "training provided" dropped — no training/rollout support requirement behind adoption-dependent SM-1/SM-6, now that all Sunday flows are staff-operated software | A-2 Dropped promise | **High** | Add rollout-essentials item (training ≤1 day + first-3-Sundays support), or memlog its deferral |
| 4 | Tone/voice of system-generated reminders ("stop being awkward") has no generating requirement — only SM-4 as lagging proxy; free-first handoff rails make copy guidance more critical | B-1 Dropped quality constraint | **Moderate** | FR-31/FR-33 add: default pastoral reminder template + voice rule for system-composed copy |
| 5 | Remind/Call light-theme variant required by FR-31 but undesigned and missing from NFR-X1/CG-5 deviation lists | C-2 Undeclared deviation | **Moderate** | Add to CG-5 pre-build design-pass list alongside roll + intake |
| 6 | Addendum's decided build sequencing (pixel-perfect mock-first, then wire feature-by-feature) silently dropped | A-7 Dropped decision | **Moderate** | Carry into §6/§8 or log reversal |
| 7 | Remind/Call (or Remind) from the Follow-Ups list dropped vs brief Solution | A-6/C-3 Quiet scope drop | **Low** | Confirm intentional; note in §6.2 |
| 8 | "Corridor conversation" agility dropped; CG-5 process adds ceremony to the brief's stated structural advantage; no fast-path for undesigned-surface feedback | B-2 Dropped context | **Low** | One sentence in CG-5/OQ-3 |
| 9 | Competitive-urgency framing (window "won't stay open forever"; hierarchy gap "being raced") absent — weakens FR-42/43 rationale; "do not claim MoMo unique" is *complied with* | B-3 Dropped context | **Low** | One rationale sentence in §4.13 |
| 10 | Vision's "deeper Ops Center live-operations integrations" not listed among later-version directions | A-8 Completeness | **Low** | Add to §5 deferred list |

**Verified clean (no gap):** hierarchy data-model mandates (FR-42/43), funds-generalizable Phase-2 constraint, all five success criteria, ledger-trust/audit machinery, admin-only rule, design-token/theme/wordmark rules, 1,500-recipient messaging sizing, modal non-orphaning (11/11 in scope, triggers all on built routes).
