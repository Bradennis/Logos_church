# Adversarial Review: Logos ChM v1 PRD — Operational Failure Modes

**Reviewer stance:** adversarial. My job is to find how this v1 breaks in a real Ghanaian congregation on a real Sunday, not to admire the structure. The PRD is unusually disciplined — assumption tags, memlog-logged overrides, honest cost research. That discipline is exactly why the gaps below are damning: they are the failure modes the author didn't turn the tag on.

Findings are tagged **[BLOCKER]** (v1 launches and gets hurt), **[MAJOR]** (v1 launches and limps), **[MINOR]** (fix in place).

---

## 1. Operational realism — the Sunday does not fit the spec

### A-1. [BLOCKER] SM-6's "≤10 minutes" for a 2,384-member roster is arithmetic fiction

SM-6 commits to "marking attendance for a normal Sunday (roll + walk-ins) takes staff ≤10 minutes total," measured over 4 consecutive Sundays. Do the math the PRD never does:

- A 2,384-member register at a ~1,500-attendance congregation (§4.2 scale hint; the research digest's own "1,500-member assembly" phrasing) means a *normal* Sunday has 1,000–1,500 bodies through the door.
- FR-19 ticks at Household level. At a generous average of 4 persons/Household, that's **~300–375 household rows to tick** for a normal Sunday, plus expand-to-individuals corrections, plus walk-in search/add per UJ-2.
- Even at a heroic 2 seconds per correct tick — find row, tick, no mis-taps, zero searching — that is **10–12.5 minutes of pure clicking**, before a single walk-in, before a single "which Mensah family is this?", before the Ofori in UJ-2 needs a quick-add (FR-20: search, confirm absence, create Visitor with name+phone, tick — realistically 45–90s each; a 1,500-seat service routinely sees 30–80 walk-ins).

Realistic total: **30–60 minutes of continuous, error-free work by one operator, starting before the service and running through it.** UJ-2's "count matches the room by the second hymn" and SM-6's ≤10 minutes are a fable for a 300-member church, not this one. SM-C3 already concedes "an honest ~95% roll beats a perfect one staff abandon by week 3" — but SM-6 then sets the metric that *guarantees* week-3 abandonment, because Ama fails the benchmark every Sunday and will quietly revert to the tally sheet. SM-1 ("staff say they would not go back") then fails at 90 days on a target the PRD itself made impossible.

Also unaddressed: a congregation this size has **multiple entrances**. The PRD posits exactly one roll, one operator ("Sister Ama… at the back on a laptop"), two laptops total (NFR-A1). There is no concurrency requirement — nothing says two Staff Users can mark the same roll simultaneously — and no requirement that the roll *deduplicates* simultaneous ticks beyond FR-19's re-tick guard. Either the single-table model bottlenecks the door, or staff improvise paper at the other doors and the system becomes the lie SM-2 says it isn't.

**Fix required:** re-baseline SM-6 against a measured pilot (mark a real Sunday with the paper register open and a stopwatch), state the expected operator-minutes honestly (I predict 30–60), specify concurrent roll editing by ≥2 Staff Users as an FR-19 requirement, and specify whether inactive Members (FR-11) are excluded from the roll's default view — because as written, "the roll groups by Household" with no exclusion rule, so ticking "Mensah (5)" marks a departed sister present (A-2).

### A-2. [MAJOR] Household-tick semantics silently inflate every attendance number

FR-19: "Ticking a Household marks **all its Members** present." FR-11 maintains a departed/inactive state. Nowhere does any FR say inactive Members are excluded from the Household tick or the roll's default rows. Result: every household tick marks absent children, departed spouses, and unconverted roster ghosts present. Feeds: dashboard attendance bars (FR-37), Ops heatmap (FR-40), "last seen" (FR-5/FR-21), and per-Event reports (FR-21) — i.e., **every attendance number the system produces is inflated by an unknown constant**. SM-2 ("the roster matches reality") and SM-1 die on this. The fix is one sentence in FR-19 ("the roll lists active Members; inactive present must be individually searched and added") — its absence means the v1 build ships the inflation by default.

### A-3. [BLOCKER] FR-34's WhatsApp handoff rail is not honest about what kills it

The research digest the PRD cites (§2, line 20) states the two facts that break the rail, and the PRD **drops both from the requirement text**:

1. **Broadcast lists cap at ~256 recipients.** The PRD's "batch of ~200" (FR-34 NFR, §10 Assumptions Index) is a number with no provenance in the requirement body — the 256 cap appears nowhere in the PRD.
2. **Broadcasts only deliver to recipients who have the church's number saved in *their* phone.** This is the actual killer. A 2,384-member register where no one has ever been asked to save a church number → delivery to a small single-digit percentage. Worse, **the sender cannot tell who didn't receive it** — the message looks sent, forever.

The PRD's own §4.10 says WhatsApp ships on "the free WhatsApp Business app with… handoff to staff" and UJ-5's climax is "one composition, one sitting, **every channel covered**." On the rail as specified, WhatsApp covers the fraction of the congregation who have the number saved — which the system cannot enumerate. That isn't "coverage," it's silent failure at scale, and it will be discovered by a member asking "why did the WhatsApp say nothing to me?" while the Message Log (FR-35) says "marked sent by staff."

Realistic labor, which the PRD never prices: for a 1,500-recipient WhatsApp send, staff must (a) have the roster inside the phone's Contacts — i.e., import/maintain 1,500+ contacts on a phone whose ownership the PRD never specifies; (b) build and maintain ~6–8 broadcast lists of ≤256, and *rebuild them every time membership changes*, because WhatsApp app lists are static contact pickers; (c) fire each list, in 256-chunks, in the phone app; (d) return to the web app and mark sent. That is **1.5–3 staff-hours per large broadcast**, recurring, plus a standing "please save the church number" campaign that contradicts §2.2's "Members interact with the system only through staff" posture. UJ-5's 312-recipient youth send is ~2 batches — survivable once. The whole-roll announcements (the actual use case) are not.

FR-33's `{first_name}` personalization is also fiction on this rail — the PRD half-admits it ("on rails that send one shared text… the composer says so") but UJ-5 still shows merge on WhatsApp handoff. Pick one story.

**Fix required:** state the 256 cap and the saved-contact constraint *in FR-34's consequences*; define the number-saved campaign and phone/number ownership (whose device? what happens when the secretary leaves?) as requirements; put the real staff-minute cost next to "free" (CG-2 optimizes GH₵ to zero while hiding the labor at ~2 hours/broadcast — that is a cost, it just isn't billed); and align FR-35's per-recipient status language with reality (see D-2).

### A-4. [MAJOR] The free-first messaging policy prices labor as zero

CG-2's ≤GH₵400/mo envelope and SM-5 measure money only. Free-first (owner override, memlog 2026-11-21) is a legitimate choice — but this PRD is then *obligated* to make the labor visible so the owner is choosing it eyes-open. It isn't: the only labor number anywhere is "handoff rails chunk recipient lists into staff-executable batches (e.g. 200)". For SMS, PRD itself notes no free tier exists and offers "manual share-to-SMS handoff" — sharing a message to SMS by hand for 1,500 people is the same 256-style lie (Android share sheets, per-contact sending) with worse ergonomics. There is no FR or SM that counts staff-minutes spent executing handoff rails; SM-C2/SM-C3 protect *data entry* time but not *message execution* time. Either add a labor line to SM-5 ("…and handoff-execution effort stays under X staff-hours/month, logged in-app via the mark-sent progress tracking") or admit the rail choice is unmeasured.

---

## 2. Single points of failure — the PRD has no on-call, no outage story, and a bus the size of the assembly

### A-5. [BLOCKER] Solo-dev bus factor: zero requirements, zero mention

The system holds the entire congregation's personal data, the money ledger, and the attendance record. It is built, deployed, and operable by **one person**, with secrets in env vars (NFR-S1), one Vercel account, one Atlas project, one email/WHOIS identity — and the PRD contains **not one word** about key custody, documented runbooks, or a designated non-developer who can, e.g., trigger the NFR-R2 restore if the developer is hospitalized on a Sunday. CG-4 protects against *vendor* hostage-taking ("no hostage registers") but the church is walking into self-hosted hostage-taking: the developer *is* the vendor. NFR-R2's own line — "a restore you haven't run is a hope" — applies verbatim to the bus factor: *a runbook no one else can execute is a hope.*

**Fix required:** a small NFR — credentials (Vercel, Atlas, domain registrar, DPC portal, church email) escrowed to ≥2 named church officers; a ≤1-page operations runbook (restart, restore, who to call); tested once before launch like the restore. Cost: one afternoon. Absence: the register can be hostage to grief.

### A-6. [MAJOR] Sunday-morning failure mode: the stack can be down and the plan says nothing

NFR-R1: "≥99% daytime-Sunday availability targeted… No offline mode in v1." Adversarial reading:

- **99% is theater.** Sunday services ≈ 4–8 church-hours/week. 1% ≈ 3–5 hours of sanctioned Sunday downtime *per month*. No target number appears for the hours that actually matter, and 99% can be "met" while missing two Sundays a quarter.
- The realistic Sunday failures are not "Vercel has an outage" (rare) but **free/low-tier self-inflicted**: Atlas free-tier cluster paused for inactivity or quota (this is *how the free tier works* — the cluster sleeps if you idle it on weekdays and wakes slow; M0 also has no SLA at all), and **Vercel spend-management cap-out** (default behavior when usage exceeds the plan is to *suspend the deployment* — a big broadcast week plus a Sunday peak is exactly how you hit it). The PRD's cost policy (CG-2, SM-5: church-shaped spending) actively *selects for* these failure modes: it optimizes the bill down to the tiers that have no uptime guarantees, then NFR-R1 promises 99%. The PRD cannot have both ≤GH₵400/mo-of-the-cheapest-kind and dependable Sunday availability without *saying* which paid floors (Atlas M10+, Vercel Pro) it commits to.
- **No fallback procedure exists in the document.** If the roll is unreachable at 09:15: do staff revert to paper (and which FR covers re-entering a paper roll — no re-entry/import flow exists for Attendance Records)? Is the Ops wall a black screen? SM-1 declares paper retreat the *success criterion* while leaving paper as the *only actual contingency*. State it, spec the re-entry path, or raise the infrastructure floor.

### A-7. [MAJOR] Who is on-call Sunday morning?

There is no operational role in the PRD at all — §2.2 and the Glossary define Staff Users as product users, not operators. When /ops dies mid-service (FR-39's single controller laptop, NFR-A1's second laptop of unknown model), the answer is "call the developer-pastor during his own sermon." Name an on-call human and a 3-line incident procedure in the rollout section (§6.1 "rollout essentials" — it already lists backups; add the human).

### A-8. [MINOR] The WhatsApp phone is an unowned single point of failure

The handoff rail (FR-34) runs on a phone and number the PRD never assigns. If it's the secretary's personal device: she leaves → the congregation's WhatsApp identity leaves with her, contacts and broadcast lists included. This is a CG-4-class ownership issue ("no hostage registers") that the export button cannot fix. Requirement: church-owned device and number, contacts owned by the church.

---

## 3. Data & trust — the migration is the project and the PRD footnotes it

### A-9. [BLOCKER] OQ-8: the 2,384-record migration is a ⛔-worthy risk filed as a note

§6.1's PM note — "recommend scripted import as an engineering task, not a feature" — is exactly backwards. The script is trivial; **the data prep is the longest pole in v1**: handwriting, inconsistent names, missing phones, families without household structure, and duplicates — and the PRD simultaneously **defers the merge tooling** (OQ-4, §6.2) that the migration will desperately need. Open questions with no owner and no date: *who* transcribes 2,384 paper rows? At 2 min/row that is ~80 staff-hours; at 5/day by a volunteer it's four months. Who validates the transcription? When? Against what?

And it's legally sequenced wrong (see E-1): CG-1 says member data may not be held **before** DPC registration completes — so the migration itself is gated behind a DPC process with multi-week lead time. The PRD that calls this a footnote will discover it is the launch date. SM-2's "roster matches reality within 1 week" (of launch, on hand-keyed migration data, with no merge tool) is not a metric; it's a wish.

**Fix required:** promote the migration to a first-class workstream: named data-prep owner, transcription hours budget, dedupe pass with an explicit manual-merge procedure (even if it's just "delete-and-repoint by the developer"), validation sampling defined, welfare opening balances (A-10), all gated behind DPC registration.

### A-10. [MAJOR] Welfare opening balances: SM-4 is built on a ledger that starts wrong

OQ-8 asks, weakly, "does the register need welfare opening balances?" The answer is a launch-blocking yes. JTBD #1 is Efua answering "what do we owe them?" in ten seconds — for a member mid-pledge, the day-one answer from a zero-balance ledger is **wrong**, contradicting the paper notebook that still governs real life. FR-29's "summing exactly to Contribution records" will sum exactly to *nothing*. SM-4 ("≥95% of reminders originate from Remind… disputed reminders <2/quarter") on a ledger with no opening balances produces reminders that repeat payments already made in cash last year — the exact "awkward" that breaks the JTBD. Opening balances (pledged, paid, as-of date, migration note) must be an explicit FR-29 consequence and a migration deliverable, not an open question.

### A-11. [MAJOR] The audit trail is trusted-insider theater as specified

FR-32 stores before→after for edits/voids — good start, three holes:

1. **No read path.** No FR requires a staff-visible audit UI ("stored but unviewable" is untestable by the acceptance test and useless to Brother Kwame — "the ledger can be defended" in UJ-4 needs a screen that shows attribution, which doesn't exist in the 10 routes + 11 modals of the handoff). An audit trail nobody can read is decoration.
2. **The auditor is the audited.** Flat role (OQ-1/⛔) means any Staff User — including the developer — can edit/void any Contribution *and* holds direct Atlas access; the audit log is a collection the developer can silently rewrite. FR-32 says "correctable but never silently," but nothing makes the log itself append-only-from-outside (no export/signing cadence, e.g., nightly CSV snapshot handed to the treasurer — CG-4 gives the export button but no one is required to press it on a schedule). For a treasurer who "distrusts software that says paid when he knows it wasn't" (UJ-4), the trust artifact is the *independently held copy*, not the database row.
3. **Attribution erodes on the shared hardware.** NFR-A1: two shared laptops. FR-1: 12-hour sessions. NFR-S1 secures the perimeter, but the realistic office pattern is one always-signed-in shared machine; after that, "who moved it, when" (FR-23) and "who voided it" (FR-32) attribute to a *session*, not a person. Either shorten sessions + lock-shared-machine policy, or stop selling attribution as the trust foundation.

### A-12. [MINOR] FR-27 "gapless" receipt numbers vs. serverless reality

Vercel serverless + MongoDB: concurrent records, failed transactions, retried functions. Gapless-unique numbering requires transactional sequence allocation (fine on replica-set Atlas, a real footgun on M0) and a defined behavior when a sequence-consuming insert fails (a retry that *doesn't* burn a number is not implementable without exactly the transactional care the free tier may not offer). The PRD asserts "unique, gapless… never reused" as a testable consequence with no acknowledgment of the failure mode. At minimum: tag it `[ASSUMPTION: requires transactional Atlas tier]` and note what a detected gap does (alert? report?).

### A-13. [MINOR] Act 843 subject-rights surface is missing, not just OQ-5

CG-1 handles the *controller registration* side. The *data-subject* side — a member demanding correction or erasure — meets FR-9's "Notes are append-only (no edit/delete)" head-on. OQ-5 frames this as "pastoral sensitivity"; it is a statutory right (Act 843 correction/erasure), and "append-only, deletion deferred" is the wrong-by-default answer for a system holding 2,384 identities. Even if v1 ships with "developer performs erasure on request, logged," *say that*, so the DPC supervisor has a policy to publish.

---

## 4. Contradictions and untestable consequences

### D-1. [MAJOR] FR-20 ↔ SM-3: the walk-in follow-up is validated by an FR that never creates it

SM-3 claims "100% of new Visitors (intake FR-26, **or roll walk-ins FR-20**) have a Follow-Up within 48h." FR-26 *does* auto-create the Follow-Up (toggleable). **FR-20 creates nothing but a Note** — its "assumption" only claims the origin Note "drives the 48h follow-up check (SM-3)," but Notes don't drive anything; no FR reads walk-in Notes to create Follow-Ups. So either SM-3 silently fails every Sunday walk-in, or FR-20 needs a "creates Follow-Up (default on)" consequence. Also: FR-20 requires phone as a minimum, but many walk-ins won't give one; the FR then cannot create the record it requires, and there's no "name-only Visitor" path despite §4.2's FR-4 allowing phone-optional.

### D-2. [MAJOR] FR-35 "what happened" vs FR-34 "marked sent" — the log's promise the rail can't keep

FR-35's testable consequence: the log answers "…and **what happened**" for the last 12 months; per-recipient status is logged. FR-34's assumption concedes handoff rails record only "marked sent by staff" — best-effort. On WhatsApp handoff, "what happened" is *unknowable* (delivered? saved-contact-filtered? staff forgot batch 3?). A consequence stated absolutely ("what happened") with an assumption contradicting it for 2 of 3 rails is the definition of quietly contradictory. Restate FR-35's consequence per-rail: on API rails, delivery status; on handoff rails, **execution** status only — and make the Message Log render that distinction so nobody reads "sent" as "received."

### D-3. [MAJOR] FR-36 "provably receive nothing" is not provable on handoff rails

"Opted-out recipients **provably** receive nothing (log shows suppression reason)." On API rails, yes. On handoff rails, the system's only enforcement is the recipient list it prints for a human, who can message anyone from the same phone outside the app — nothing in the product can prove absence of a hand-executed message. Either scope "provably" to API rails, or add the actual safeguard (mark-sent progress requires per-batch attestation). As written, the testable consequence passes in the test harness and fails in the WhatsApp app.

### D-4. [MINOR] FR-34 "at least one **free** rail per channel" vs SMS's priced options

SMS has no free rail (the PRD says so, §4.10 and research), yet FR-34 mandates "at least one free rail per channel," and the listed SMS options are "pay-as-you-go… or manual share-to-SMS." One of these words is wrong; make FR-34 say "free or near-free per CG-2" and OQ-2 owns the choice.

### D-5. [MINOR] Untestable phrasing round-up (the "Consequences (testable)" label is not honored everywhere)

- **FR-1:** "expiry returns to sign-in **without data loss in progress**" — in progress *where*, across what surfaces, measured how? Name the one surface that must survive (the half-marked roll) or delete the clause.
- **FR-39:** "Advancing the live node is **instant**" — everything else gets a number (≤2s, ≤60s); give this one one too.
- **FR-42:** "No query path **can** return another Assembly's records even if more exist" — fine as intent; make it a test (seed Assembly #2, assert empty for every query), or it's a vibe.
- **SM-2's** "audit: sample 20 recent life-events" for 2,384 migrated records is a spot-check presented as roster-truth; 20/2,384 samples nothing about transcription error rates (see A-9).
- **SM-1's** "staff say they would not go back" validated by a 5-question interview at 90 days is a soft instrument pointed at a hard claim — at minimum pre-register the questions and who runs them (the developer interviewing his own users about his own tool about whether they'd return to the tool he replaced).

### D-6. [MINOR] FR-33 "exact recipient count equals logged recipient list length" vs A-3's silent filter

The count is exact *for the audience*, and on WhatsApp handoff it is systematically wrong for *reach* (unsaved numbers). The composer's honesty requirement ("the composer says so and adapts", FR-33) should extend from personalization to reach: on handoff rails the preview must state the cap math (N ÷ 256 = batches) and the saved-contact caveat, or "Send to 1,500" is a number the app knows is fiction.

---

## 5. Launch calendar — the risks are individually listed, jointly unordered

### E-1. [MAJOR] OQ-9 exists; the sequence does not

The PRD correctly names: DPC registration (CG-1, launch-blocking), sender-ID registration ≥3 wks (OQ-2/OQ-9), undesigned roll+intake screens (OQ-3 ⛔). What no section does is *order them against the build*, and the collisions are real:

1. **DPC gates the migration, not just "live data."** The migration (A-9) loads 2,384 members' personal data — that *is* holding member data. So the critical path is: DPC tier classification + registration + privacy policy + supervisor → *then* real-data migration → *then* SM-2/SM-3 measurement → *then* the 90-day SM-1 clock. Weeks of DPC latency sit in front of everything, and OQ-8 (the migration it gates) is a footnote.
2. **OQ-2 (SMS rail) blocks OQ-9 (sender ID) blocks first paid SMS send.** Messaging is the headline capability (UJ-5, SM-4's Remind path, FR-31). "Blocks messaging epics only" (OQ-2) undersells: SM-4 depends on reminders actually arriving; if OQ-2 drifts, launch ships with Ledger Reminds that queue into nothing on the SMS channel.
3. **OQ-3 is the deepest cut:** the two most operationally central screens in v1 — the Attendance Roll (the kiosk replacement, SM-6's subject) and the intake entry (SM-3's feeder) — have **no design, no designer, and no date**, while CG-5 (rightly) forbids building them before a design pass. The designer is the solo developer, who is simultaneously the whole build team. This is the schedule risk wearing a governance costume: state a date and a definition-of-done ("roll + intake design signed off by X before sprint N") or the ⛔ silently unblocks itself into "vibe it."
4. **WhatsApp number-saved campaign lead time** (A-3) — months, not weeks, to move the saved-contact percentage from ~0 to useful — appears in no calendar because the PRD hides the constraint (A-3).
5. **12-month Message Log promise (FR-35)** vs 30-day backups (NFR-R2): fine, but note the compliance pairing with CG-1's foreign-processing declaration — Vercel/AWS US regions must be declared *before* the first message log row with member PII lands, same gate as D-1's migration.

**Fix required:** a dated pre-launch gate list in §6.1 (DPC → number/ownership → design sign-off (OQ-3) → migration → dedupe pass → restore+runbook rehearsal → sender-ID if OQ-2=paid → first broadcast), each with the named human who owns it.

---

## Verdict

**CONDITIONAL FAIL — do not hand to architecture until the blockers are cleared.** The product logic is sound and the overrides are legitimate; what fails is the interface between the spec and the Sunday. Before this PRD can be trusted as a build contract:

| # | Finding | Severity |
|---|---------|----------|
| A-1 | SM-6's ≤10-min roll is arithmetic fiction for 2,384 members; no multi-operator roll spec | BLOCKER |
| A-3 | FR-34 WhatsApp handoff hides the 256 cap and saved-contact delivery filter; UJ-5/FR-35 overstate reach; rail labor unpriced | BLOCKER |
| A-5 | Solo-dev bus factor: no key custody, runbook, or non-developer operator requirement | BLOCKER |
| A-9 | 2,384-record migration (OQ-8) footnoted while merge tooling is deferred and DPC gates real data | BLOCKER |
| A-6 | NFR-R1's 99% is incompatible with the cost-selected free tiers; no Sunday-outage fallback or re-entry path | MAJOR |
| A-10 | Welfare opening balances treated as a question, but SM-4/JTBD-1 require them at launch | MAJOR |
| A-11 | Audit trail has no read-path FR and no protection from the developer-auditor; attribution erodes on shared hardware | MAJOR |
| D-1 | SM-3 validated by FR-20, which creates no Follow-Up | MAJOR |
| D-2/D-3 | FR-35 "what happened" / FR-36 "provably" contradict handoff-rail reality | MAJOR |
| E-1 | Pre-launch gates (DPC → migration → design sign-off → sender ID) named but unordered and unowned | MAJOR |

What would change my mind: measured timings from one real Sunday with the paper register, an owner-signed gate calendar with names, and consequence text rewritten so every "testable" bullet survives its own assumption tag. The PRD's habit of honesty is strong; it just hasn't been pointed at the roll, the phone, the migration, and the calendar yet.
