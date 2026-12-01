# Adversarial Architecture Review — Logos ChM Spine (2026-11-25)

**Target:** `_bmad-output/planning-artifacts/architecture/architecture-Logos-ChM-2026-11-25/ARCHITECTURE-SPINE.md` (status: draft)
**Method:** construct pairs of independently-built units (two stories, two epics, or one dev at different weeks) that each obey **every AD to the letter** yet build incompatibly or produce conflicting behavior. Also hunt unenforceable Rules and Deferred items whose deferral lets units diverge *now*.

## Verdict

**Request changes — not build-ready.** The spine is strong on single-writer concerns it touches (money type, receipt counters, theming, assembly scope), but it declares a cross-feature rule (AD-2: "features never import each other's internals; cross-feature needs go through core/") **without building the seam it points at**. `core/` contains repositories and a rail *interface* — not the domain services — so every capability that composes across features (Remind/Call, auto-FollowUp, the ledger, dashboard aggregates, exports, migration) either bypasses the owning feature's domain rules through `core/db` or duplicates them. Three collisions give one truth two owners (critical, money/consent domain); several more guarantee divergence at build time. None of these are theoretical: each names a pair of FR-traceable stories that a solo dev will write in different weeks and both pass lint.

---

## Critical collisions

### C-1 — Remind/Call: three consumer surfaces, no legal path to messaging's consent logic (CRITICAL — consent + one-truth-of-a-send)

**Units:** Story *Ledger Remind/Call light variants* (contributions epic, FR-31, ~week 6) and Story *Follow-Up card Remind/Call* (followups epic, FR-31 "equally available from an open Follow-Up card", ~week 8), against Story *Message All + suppression* (messaging epic, FR-33–36, ~week 10).

**Both comply:** AD-2 forbids `features/contributions → features/messaging` and `features/followups → features/messaging` imports; ESLint enforces it, so the compliant dev cannot call the messaging service. "Cross-feature needs go through `core/`" — but `core/messaging` is *only the DeliveryRail interface* (AD-11), and AD-11 explicitly puts "consent (FR-36 suppression runs **before** dispatch)" *above* the interface, in the messaging feature. The compliant unit has exactly one legal route to "queue a reminder": write a row into the `messages` collection through the `core/db` repository. That's fully AD-2/AD-3/AD-4/AD-7 legal.

**Collision:** The Remind written by contributions/ops/followups never passes through FR-36 suppression (which the dev cannot reach). An opted-out member receives a reminder — FR-36's testable consequence ("opted-out recipients provably receive nothing… log shows suppression reason") is violated by a lint-clean build. Meanwhile the messaging epic's dev, assuming *all* sends funnel through their service, builds suppression and Message-Log shaping there; three partial reimplementations of "queue a reminder" exist, with the reminder template (FR-31) living in two places. Also note /ops (FR-40/FR-31 dark overlays) is a *third* Remind surface, governed in the map only by "AD-12, FR budgets" — nobody owns where Remind executes.

**Fix (new AD):** **AD-16 — Cross-feature writes go through core-registered domain ports.** Any behavior another feature may invoke (queueReminder/logCall, createFollowUp, recordGift) is exported as a typed *port* registered in `core/ports.ts`, implemented by the owning feature and injected at boot; features import the port type, never the implementing feature. ESLint config must whitelist exactly the port module. Message queueing (including suppression, template, log row) is reachable *only* via `core.ports.queueReminder`. Ban direct repository writes to a feature's collections from foreign features (extend the lint: `messages`, `followUps`, `attendanceRecords`, `notes` each have exactly one writer-feature).

### C-2 — Welfare "paid" state has two candidate owners: `welfareEntries` doc vs sum over `contributions` (CRITICAL — money, two owners of one truth)

**Units:** Story *Record gift + Batch entry* (contributions core, FR-27/28, week 5) and Story *Welfare Ledger pledged-vs-paid* (FR-29, week 6) and Story */ops welfare fund + ledger* (FR-40, week 11).

**Both comply:** The spine lists `welfareEntries` as an append/correct-only collection (AD-7) and puts "welfare ledger" under `features/contributions`, but **never states whether `paid` is a stored field on a `welfareEntries` account document or a derived sum over `contributions` rows**. UJ-4 ("marks pledged rows paid against the statement") reads like a stored mark; FR-29 ("summing exactly to Contribution records") reads like a derivation. Dev-week-6 builds the mark-paid action as an update to the ledger account doc (single-document atomicity, maximally AD-7-compliant). Dev-week-11's /ops fund card computes paid by aggregating `contributions{fund:Welfare, member}` — equally compliant.

**Collision:** FR-30 says "unconfirmed amounts never count as paid" — a confirmation rule the contributions service owns; a stored `paid` field set before reconciliation drifts from the derived figure the day a MoMo payment flips Unconfirmed→Confirmed (or is voided, FR-32). The ledger says GH₵ 250 paid, the aggregation says GH₵ 150, and the treasurer's entire trust model (UJ-4, SM-4) dies. There is no test in the Tests row that compares the two — because the spine doesn't know there are two.

**Fix (tighten AD-5 or new AD):** Declare: `welfareEntries` stores **pledges only**; `paid`, `balance`, `lastPayment` are **always derived** by one query function in `features/contributions/queries.ts`, exposed to other surfaces via the C-1 port mechanism (read-side: `core`-registered read model), filtered to `confirmed` per FR-30. Add a unit test: derived-paid over contributions == ledger view for a fixture with voids and unconfirmed rows. Ban stored money balances anywhere (see C-3).

### C-3 — Batch totals / KPIs: stored aggregate vs derived aggregate, both legal; concurrent void silently corrupts the stored one (CRITICAL — money drift)

**Units:** Story *Batches and ledger views* (FR-28, week 5) and Story *Contribution integrity* (edits/voids, FR-32, week 7) and Story *Dashboard giving KPIs* (FR-37, week 9).

**Both comply:** FR-28 says "Batch totals equal the sum of their rows exactly." AD-7 says prefer "one document per mutation… multi-doc flows use ordered writes." Dev-A models the Batch as a document with a denormalized `total` field, updated after each insert/void via an ordered second write (AD-7 literally: two single-doc mutations). Dev-B computes totals with a runtime aggregation at render. Neither violates any AD.

**Collision:** Dev-A's pipeline is: void contribution (write 1) → update batch total (write 2). Vercel Hobby function dies / M0 blips between writes — no transaction is available on M0 (AD-7 admits this) — and the batch total is now permanently wrong against its rows, with nothing to detect it; FR-28's "KPI trend figures match a filter of the underlying rows" fails exactly in the scenario FR-32 exists for (the treasurer voids a misentry and the batch card disagrees with the row list). Dev-A's flow is also, per AD-7, a "money-relevant multi-doc flow flagged for review at build" — a phrase with no enforcement mechanism (see U-2). Two more copies of the sum rule exist by week 9 (dashboard re-derives, ops fund card re-derives or reads batch.total — AD-2 pushes dashboard to query `core/db` directly, producing a *second* confirmed/net-of-void re-implementation of the semantics contributions' service owns).

**Fix (new AD):** **AD-17 — No stored money aggregates.** `Batch` is a grouping label, not an account: batch totals, KPIs, welfare paid, fund cards are derived by **one** aggregation module (owned by `features/contributions`, exposed per AD-16/C-1). Money mutations are single-document inserts/state-flips only; this also dissolves the flagged-review ambiguity in AD-7 (money flows become structurally single-doc, plus the AD-8 counter). Add the invariant test: `batchTotal(rows) == any UI figure sourced from batch` on a fixture with concurrent voids.

---

## High collisions

### C-4 — Roll concurrency vs "single-document atomicity": household tick and walk-in chain, with "idempotency keys" defined nowhere (HIGH — double-counts / half-marks)

**Units:** Story *Roll: household tick* (FR-19/FR-10, week 4) and Story *Roll: walk-in capture* (FR-20, week 4–5) and Story *roll NFR: survive a 3s blip with retry/queue* (FR-21 feature NFR).

**Both comply:** Marking a household present = N `attendanceRecords` inserts — AD-7's escape hatch says "multi-doc flows use ordered writes with idempotency keys." Creating a walk-in = Member + AttendanceRecord + FollowUp + system Note — four docs, same hatch. Dev-A implements retry with **client-generated keys** stored… nowhere specified (no idempotency-key store exists in `core/`; each retry with a fresh key re-inserts — a half-marked household gets ticked twice, FR-19 "no double count" relies on the dev having *invented* the key scheme). Dev-B instead adds a unique compound index `(eventId, memberId, assemblyId)` — the correct fix — and treats "idempotency" as upsert-on-index; their walk-in chain then double-creates the *Visitor* on retry (the index doesn't cover person docs), producing duplicate members, which OQ-4 explicitly refuses tooling for.

**Collision:** Both units are AD-compliant; the retry behavior on the exact Sunday blip the PRD names differs per screen, and one of them corrupts the register. The Tests row demands "roll marking (idempotency…)" tests — untestable until someone defines what idempotent *means* here.

**Fix (tighten AD-7):** Name the mechanism: (a) unique index `attendance: (assemblyId, eventId, memberId)` — household tick is an `insertMany(ordered:false)` with duplicate-key suppression, so tick is idempotent by construction and partial failure is harmless; (b) walk-in chain carries a server-persisted **idempotency record** in `core/audit` (`IdempotencyKey` collection, TTL 24h, key = client UUID per user gesture; replay returns the first result); (c) unit test = replay each chain, assert exactly-once effects.

### C-5 — FR-19's "tick appears on another device ≤5s" is violated by the spine's own polling convention, and the Deferred section claims otherwise (HIGH — requirement silently dropped; no mechanism named for polling at all)

**Units:** Story *Roll multi-device* (FR-19 consequence, week 4) vs the Consistency Conventions **Real-time** row ("Polling ≤60s via RSC revalidation tags only") and Deferred **Real-time push** ("polling meets every PRD freshness number").

**Both comply:** Dev-A reads FR-19 literally and builds a ≤5s refresh on the roll screen — but *how*? AD-10 mandates Cache Components with `revalidateTag(tag,'hours')`; "via RSC revalidation tags only" is not a polling mechanism (tags are invalidation, driven by `updateTag()` inside an action — which runs on the writing device only). Dev-A's `setInterval(() => router.refresh(), 4000)` violates nothing written. Dev-B builds /ops heatmap per the conventions row at ≤60s and cites the spine when told about the 5s. **The spine contains no mechanism sentence for polling**, and its Deferred claim that "polling meets every PRD freshness number" is false on its face: 60s > 5s (FR-19), and an `'hours'` lifetime cache never spontaneously revalidates for a TV sitting on /ops all service with zero actions fired in its own session — an idle wall display can legally show stale numbers for hours under AD-10 as written (FR-40's ≤60s broken by a compliant build).

**Fix (tighten AD-10 / Real-time row):** State the mechanism per freshness class: surfaces with a freshness budget render **uncached or `'minutes'`-lifetime** and are refreshed by a named client primitive (one shared `<Poll refreshMs>` using `useRouter().refresh()` — the only permitted timer, replacing "websockets banned but timers undefined"); roll screen gets `refreshMs: 3000` to honor FR-19's 5s; ops wall ≤30s; dashboard ≤60s. Correct the Deferred entry to say polling meets every PRD freshness number **except FR-19's ≤5s cross-device tick visibility, honored via 3s poll**.

### C-6 — Register migration: no feature owns the scripted CSV import; AD-3/AD-4 make both candidate homes non-compliant or divergent (HIGH — audit/counter/origin divergence on the most audit-sensitive bulk write)

**Units:** Launch work-package *Migration import* (§6.1, week ~14) vs everything the spine assigned.

**Both "comply":** The capability map has no import line. Dev writes `scripts/import.ts` using mongoose models directly → AD-4's "raw-model import outside `core/db` fails lint" (unless `scripts/` sits outside the ESLint root — undefined scope, another divergence). The AD-3-compliant alternative is an import **Server Action** in `features/people` — but then it's a giant form upload, and either way: what is the audit `actor` for 2,400 imported members (mutate() requires one from session — AD-7)? Do historical contributions get receipt numbers from the AD-8 counter (seeded where?) or carry paper numbers (which series? collision risk with live numbers)? Are welfare opening balances (FR-29 migration-origin, treasurer-attested) written as `welfareEntries` pledges — feeding the C-2 ownership fight? Dev-who-builds-import-by-script and dev-week-6-who-builds-the-ledger produce two different record shapes for the *same* migration rows, and the "one dry-run into a disposable staging DB" (the only rehearsal, per Deferred-Staging) is the first time anyone notices.

**Fix (new AD):** **AD-18 — Migration importer is a first-class module.** `core/import/` (or `features/import/`) owns it; every imported row goes through `mutate()` with an explicit `actor: {kind:'migration', attestedBy: <treasurer sign-off line>}`; AD-8 counters are seeded by the importer's own pre-flight; the importer is the *only* code allowed to write `migrationOrigin: true` records; the dry-run is a CI-runnable command against the disposable staging DB, and its output is diffed against FR-29's attestation sheet format.

### C-7 — AD-3's "sole exception" (backup) vs CG-4/FR-32 CSV export, and AD-15's mongodump-on-Vercel (HIGH — guaranteed build-time fight over the second API route)

**Units:** Story *Backup route* (AD-15, week 2) vs Story *CSV export incl. per-contribution audit* (FR-32/CG-4, week 9).

**Both comply… until they collide:** AD-3: "No `app/api/**` routes… (the nightly backup export route is the **sole exception**)." CG-4 requires a documented CSV export of every entity class, *rehearsed*; streaming a 5,000-row CSV out of a Server Action into a browser download is technically possible but no convention exists for it. Dev-week-9 either (a) adds `app/api/export/…` — a headline AD-3 violation they will justify by analogy to the backup exception (and the next feature does the same — the "sole exception" phrasing is engineered to be re-litigated), or (b) jams export through the **backup route**, which is secret-header-gated, not session-gated — putting NFR-S1 ("data export restricted to Staff Users") into direct conflict with AD-15's gate design. Separately, AD-15's "mongodump side-package" cannot run on Vercel's Node serverless runtime (no mongodump binary, function time limits vs a full-dump stream); the fallback ("per-collection JSON") then fails CG-4's "full mongodump/Atlas-native dump" wording — the drill silently degrades.

**Fix (tighten AD-3/AD-15):** Replace "sole exception" with a **closed enumerated list**: `app/api/backup` (cron, `x-backup-secret`) and `app/api/export/<entity>` (session-authenticated, staff-only, per-entity CSV, no secret). Drop the mongodump-on-Vercel claim: the drill is JSON/CSV export out of the app **plus** an operator-run `mongodump` from a laptop against the M0 connection string (documented in the CG-6 runbook) — that is what satisfies CG-4 honestly. Add the lint/test: `app/api/**` matches exactly the enumerated routes.

### C-8 — AD-8 `$inc`-before-insert vs FR-27 "gapless" is not jointly satisfiable, and both readings are compliant (HIGH — audit-facing money numbering)

**Units:** Story *Receipt number assignment* (FR-27/AD-8, week 5) vs FR-27's testable consequence.

**Both comply:** AD-8's rule letter: `findOneAndUpdate($inc)` **before** insert. If the subsequent insert fails (Zod reject at service boundary, function kill, dup-key), the number is consumed → a gap → FR-27's "gapless per Assembly" fails. A dev who prioritizes FR-27 assigns the number *after* insert or reserves-then-compacts → violates AD-8's "before insert." Ghana audit practice (the PRD's stated reason for gapless) treats a gap as a finding. The spine as written picks the rule that breaks the requirement, with no acknowledgment.

**Fix (tighten AD-8):** Choose the semantics explicitly: numbers are **assigned-and-immediately-inserted inside the same service call**, insert failures on *validation* are prevented by validating before increment (Zod-first per AD-14 — free win); infrastructure failures may still leave a gap, and a **gap report** (nightly, alongside the backup route's cron budget) lists any missing number with its audit-trail status, converting silent gaps into a documented, reconcilable list. Record that decision in AD-8 so nobody "improves" it with a post-insert assignment.

---

## Medium collisions & unenforceable rules

### C-9 — FollowUp auto-creation: FR-20 and FR-26 write FollowUps through different doors with different shapes (MEDIUM — origin data splits; SM-3 audit)

Units: *Roll walk-in* (FR-20, origin: roll walk-in + system Note) vs *Form intake* (FR-26, origin: Form name, per-form toggle) vs *Bulk "create Follow-Up for all"* (FR-7) vs *+New Task* (FR-22, week 8). All must write FollowUps; AD-2 blocks attendance/forms/people from `features/followups/service.ts`; the legal door is `core/db` repositories directly — which skips the service's own rule "assignee set ⇒ lands Assigned" (FR-22) and invents its own `origin` shape: FR-20's is an enum-ish string, FR-26's is a free-form Form name. State-machine conv covers `status`, not `origin` or `type`. Result: the SM-3 check ("100% of new Visitors have a Follow-Up within 48h") and the dashboard open-follow-up count can't attribute origins consistently; a walk-in FollowUp created directly via repo may land `new` with an assignee set. **Fix:** the AD-16 port `createFollowUp(input: {personId, type, origin: {kind:'roll-walkin'|'form'|'manual'|'bulk', formId?}, assignee?})` is the only writer; `origin` becomes a discriminated union in `core/domain`; tests cover all four creation paths.

### C-10 — `notes` is missing from AD-7's append/correct-only lint list (MEDIUM — FR-9 immutability unenforced)

AD-7 enumerates `contributions, welfareEntries, consentChanges, attendance, messages`. FR-9 makes Notes append-only ("no edit/delete", an OQ-5 answer). A compliant week-3 dev ships an Edit Note button — `notes` isn't a protected collection and no AD bans it. Same gap class: `followUps` drag-history, `events`/`groups` archives. **Fix:** make the protection list *default-deny* — every collection is append/correct-only unless listed as mutable with an AD citation; lint bans `updateOne`/`deleteOne` in repositories except whitelisted transition tables.

### U-1 — AD-5's "no `$` anywhere" is unlintable as written (unenforceable rule, MEDIUM)

`$` appears legitimately in `$inc` (AD-8's own text), `$set`, `$group`, template literals. A lint for the literal character bans Mongo operators in `core/db`. **Fix:** restate as testable rules: (a) ESLint `no-restricted-syntax` bans `Intl.NumberFormat` and `$` *in string literals within JSX/`formatCedis` output* only; (b) one golden snapshot test of `formatCedis` renders `GH₵ \u2009` — plus the NFR-X1 e2e money-format assertion.

### U-2 — AD-7's "money-relevant multi-doc flows are flagged for review at build" (unenforceable, MEDIUM — folds into C-3's fix)

Nothing flags, nothing reviews, no artifact records the flag. Either delete the sentence (C-3's no-stored-aggregates AD makes money flows structurally single-doc, mooting it) or convert to a mechanical gate: a `MONEY_FLOWS.test.ts` inventory listing every multi-write money path with its idempotency mechanism, CI-failing on any multi-write path not listed.

### U-3 — AD-10: CI crawl skips the allowlist, and nothing pins the allowlist's contents (MEDIUM)

The crawl asserts redirect behavior for *non*-allowlisted paths; the backup route is allowlisted and therefore untested by it, and no test asserts the allowlist equals `{/login, sign-out, static, /api/backup, exports}`. Any future PR can add an allowlist line the spine forbids and every CI check stays green — the "structural, not aspirational" conviction has an aspirational seam. **Fix:** unit test snapshotting the proxy's allowlist constant against an enumerated fixture; the backup/export routes get their own authz tests (missing secret → 401; export route rejects unauthenticated and requires session).

### U-4 — AD-4's "no raw filters" doesn't ban raw aggregation pipelines; dashboard builds a second ledger (MEDIUM — feeds C-2/C-3)

`dashboard` may import `core/db` repos (AD-2-compliant) and a repo method like `aggregate(pipeline)` accepts whatever pipeline the dashboard builds — a de-facto raw filter with extra power. Dashboard then re-implements "confirmed giving", "open follow-ups" (FR-24 says board-and-dashboard must agree — FR-37/FR-24 both say "equals the same query") and attendance counts. **Fix:** repositories expose only named query methods; ban `.aggregate(` outside owning-feature `queries.ts`/`core/db` internals by lint; dashboard consumes the C-2/C-3 single-source aggregation module via the AD-16 port, never a repo.

### C-11 — Roll/dashboard need Person *internals* that AD-2 says they may never touch (MEDIUM-HIGH — rival person projections guaranteed)

AD-2: the roll renders Household rows with member names, counts and departed/inactive greyed states (FR-19) — Household and Status are `features/people` internals; "others reference `MemberId`, never Person internals," yet no read API for persons exists in `core/`. Week-4 attendance dev either imports the people model (lint fails → they notice) or builds a private `attendance/person-view.ts` projection with its own status semantics — exactly the "two features building rival person helpers" AD-2's own Prevents line names. Same for dashboard's "people with no follow-up" and messaging's audience resolution. **Fix:** the person read model is a declared `core` port (`core.ports.peopleRead`: `householdRollRows(eventId)`, `rollSearch(q)`, `audienceFor(filter)`) implemented by `features/people`; "never Person internals" becomes "never Person *models* — the port is the interface."

### C-12 — AD-13's Accra clause enforces nothing; the actual "today" question goes unanswerable-safe (LOW)

Africa/Accra is UTC+0 year-round, so Accra-vs-UTC divergence is impossible and the AD's headline timezone risk is vacuous. The live risk it *doesn't* cover: weekly attendance ("last N services," FR-21) and dashboard bars grouping by **record timestamp calendar-day** vs **Event** — two compliant groupings diverge for a late-entered Tuesday record of Sunday's event (the paper-outage recovery flow, NFR-R1, guarantees this happens). **Fix:** one sentence: all attendance aggregation groups by `eventId`/`Event.startAt`, never by record `at`; calendar grouping exists only inside `core/time` helpers.

### C-13 — Receipt series naming for deferred surfaces vs AD-8/AD-6 (LOW)

AD-6 reserves who-writes (`source` enum); AD-8 reserves the number format but not *series*: a later `/give` writing Contributions through the same counter is fine, but "series" being a counter dimension invites the deferred-work dev to invent `R-{assemblyCode}-G####` at that time with no AD to bind — cheap to pre-close now: v1 defines exactly one series name (`donations`) and states new sources reuse it unless an AD reopens.

---

## Deferred-items divergence audit

| Deferred item | Diverges now? | Why |
| --- | --- | --- |
| Real-time push | **Yes — C-5** | Deferred text asserts "polling meets every PRD freshness number"; false for FR-19 ≤5s, and the polling mechanism is undefined, so roll/ops/dashboard pick three different refresh designs today. |
| Staging environment | **Yes — C-6 (minor)** | Deferral is fine, but the dry-run target is the only spec the importer has; without AD-18 the dry-run *is* the design, done last. |
| Kiosk / /give | Mostly contained by AD-6/AD-8 | Only C-13 series gap remains. |
| RBAC | No | Flat role constant + AD-9 seam holds for v1 pairs. |
| API layer | No, **but** C-7 shows AD-3's "sole exception" phrasing is the real pressure point — enumerate, don't exempt-by-accident. |
| Offline roll | No | NFR-R1 paper protocol is coherent with C-4's idempotency fix (paper re-entry after an outage *is* the replay case the unique index must survive). |

## Summary table

| # | Collision | Severity |
| --- | --- | --- |
| C-1 | Remind/Call: three features re-implement (or bypass) messaging + consent; no cross-feature write seam | **Critical** |
| C-2 | Welfare `paid`: stored on `welfareEntries` vs derived from `contributions` — two owners, FR-30 rule applied twice | **Critical** |
| C-3 | Batch/KPI stored totals vs derived; concurrent void + no M0 transactions = silent money drift | **Critical** |
| C-4 | Roll/household/walk-in chains: "idempotency keys" named but unspecified → double-count vs duplicate-member retries | High |
| C-5 | FR-19 ≤5s vs ≤60s polling conv; `'hours'` cache vs idle /ops wall; polling mechanism undefined; Deferred claim false | High |
| C-6 | Migration CSV import owned by no feature; script violates AD-3/AD-4, in-app import diverges on actor/counters/origin | High |
| C-7 | AD-3 "sole exception" vs CG-4 CSV export; mongodump impossible on Vercel | High |
| C-8 | AD-8 `$inc`-before-insert vs FR-27 gapless not jointly satisfiable | High |
| C-9 | FollowUp auto-creation origin shapes (FR-20 vs FR-26 vs bulk) | Medium |
| C-10 | `notes` absent from AD-7 append-only list → FR-9 violated by a lint-clean build | Medium |
| U-1 | "No `$` anywhere" unlintable as written | Medium |
| U-2 | "Flagged for review at build" has no mechanism | Medium |
| U-3 | AD-10 crawl skips allowlisted routes; allowlist contents unpinned | Medium |
| U-4 | AD-4 permits raw aggregation pipelines → dashboard second tally | Medium |
| C-11 | Roll needs Person internals AD-2 forbids; no core read port | Medium-High |
| C-12 | AD-13 Accra clause vacuous; Event-vs-calendar grouping undecided | Low |
| C-13 | Receipt series for deferred sources undecided | Low |

**Bottom line for spine v2:** add the missing seam (AD-16 cross-feature ports, C-1/C-2/C-3/C-9/C-11 all collapse into it), declare derived-not-stored money (AD-17), name the polling primitive and fix the FR-19 exception (C-5), assign migration + exports explicitly (AD-18, C-7), and tighten AD-7/AD-8 per C-4/C-8.
