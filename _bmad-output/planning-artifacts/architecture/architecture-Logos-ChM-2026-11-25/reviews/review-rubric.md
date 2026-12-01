# Rubric Review — ARCHITECTURE-SPINE.md (Logos ChM v1)

Reviewer: rubric walker (good-spine checklist, `reviewer-gate.md`).
Inputs: `ARCHITECTURE-SPINE.md`, driving PRD (`prd-Logos-ChM-2026-11-21/prd.md`), lint pass (`lint_spine.py`: ok, 0 findings).
Note: the memlog named in the dispatch brief is **not present** in the doc workspace (or anywhere under `_bmad-output/`) — Stack pins could not be reconciled against it (see L5).

**Gate verdict:** Good spine in its bones — the real divergence points (mutation path, money, audit, assembly scope, rails, theming) are fixed with enforceable rules and PRD coverage is near-complete — but it ships **one critical contradiction** (FR-19's ≤5s roll-tick visibility vs the ≤60s polling convention and a Deferred item premised on a false claim), **two high-severity integrity gaps** (gapless receipt numbers vs pre-insert `$inc`; `mutate()`'s session-actor rule unsatisfiable for migration/cron writes), and a handful of medium envelope misses. Fix C1/H1/H2 before handoff to epics.

---

## Verdict per checklist point

| # | Checklist point | Verdict |
| --- | --- | --- |
| 1 | Fixes the real divergence points for the level below and misses none | **Partial pass** — strong core (AD-2/3/4/5/6/7/11/13/14); misses: NFR-P1 performance/pagination/search-index conventions (M4), CG-4 CSV export ownership/format (M2), system-actor for non-session writes (H2) |
| 2 | Every AD's Rule is enforceable AND actually prevents its stated divergence | **Partial pass** — most rules are lint/type/CI-testable; AD-7 unsatisfiable as written for scripted writes (H2), AD-8 prevents duplicates but not gaps, contradicting FR-27 (H1), AD-9 contains a false factual claim (M1) |
| 3 | Nothing under Deferred could let two units diverge | **Pass with one defect** — the eight deferrals are honestly seam-backed (AD-6, AD-9, AD-11) **except** "Real-time push," whose stated justification is false against FR-19 (C1) |
| 4 | Named tech is verified-current | **Partial pass** — pins are plausible and versioned; falsified: "Argon2 hashing via better-auth default" (better-auth defaults to **scrypt** — M1); memlog absent so cross-verification impossible (L5) |
| 5 | Ratifies rather than contradicts a brownfield codebase | **Pass** — no app code yet; AD-12 ratifies the frozen handoff ("converted **once** … then frozen"; `tailwind.theme.json` copied, not re-derived) |
| 6 | If a spec drove it, covers the spec's capabilities | **Partial pass** — Capability → Architecture Map covers all 13 §4 feature groups and the NFR/CG binds except CG-4's staff CSV export (M2) and the §6.1 migration work-package (H2); two dangling FR cites (L1) |
| 7 | No new AD weakens/contradicts an inherited parent spine | **N/A** — no parent spine (`companions: []`) |
| 8 | Every dimension the altitude owns decided/deferred/open — esp. operational/environmental envelope | **Partial pass** — deployment, single-env call, backup/restore drill, cost triggers all covered (AD-1/AD-15, topology diagram); silent: hosting region vs CG-1's foreign-processing declaration (M3); minor: no domain/DNS or monitoring decision beyond weekly log drain |
| 9 | Doesn't contradict the PRD's logged overrides | **Pass** — staff-only (AD-10), deferred kiosks//give (AD-6 + Deferred), free-first messaging (AD-11 + Deferred "Paid messaging rails"), GH₵ (AD-5), wordmark "Logos" (AD-12) all honored. The PRD contradiction found (C1) is against an FR, not an override |

---

## Findings

### Critical

**C1 — The polling convention and the "Real-time push" deferral silently violate FR-19's ≤5s tick-visibility (contradicts the PRD on the launch-core workflow).**
- CC "Real-time" row: *"Polling ≤60s via RSC revalidation tags only (roll heatmap FR-21, Ops ≤60s FR-40, dashboard ≤5min FR-37); **no websockets in v1**."*
- Deferred: *"**Real-time push** — polling meets every PRD freshness number."*
- PRD FR-19: *"The roll supports 2–3 staff marking concurrently (per-row last-write-wins; **a tick on one device appears on another ≤5s**) — a 2,400-member roll across 2+ entrances with one laptop and one operator is not a serious Sunday."*
The spine enumerates three freshness numbers and omits the tightest one. At 60s polling, two staff ticking Households from different entrances will double-tick and collide for up to a minute — this is UJ-2, SM-6, and the spine's own AD (state-machine row) governs roll concurrency as though the 5s window were achievable. The deferral's justification is simply false. **Fix:** decide the mechanism for the roll screen specifically (short-interval polling scoped to the roll, SSE, or an explicit logged deviation/PRD amendment for FR-19's ≤5s) — not necessarily websockets, but something, or an honest open question.

### High

**H1 — AD-8's pre-insert `$inc` produces gaps when the insert fails, contradicting FR-27's "gapless" testable consequence.**
- AD-8 Rule: *"number assigned by `findOneAndUpdate({ $inc: 1 })` **before** insert; voids never reclaim numbers."*
- PRD FR-27: *"Receipt # is unique, **gapless** per Assembly, and never reused"* (with a logged ASSUMPTION that gapless sequencing is deliberate Ghana audit practice).
On Atlas M0 there is no transaction (AD-7 concedes this), so a crash between `$inc` and insert burns a number — and AD-8 explicitly forbids reclaiming numbers (correctly, for voids, but it says nothing about failed inserts). The AD prevents duplicates but **does not prevent its other stated divergence half** ("duplicate **or reused**" is covered; *gap* is the PRD-side failure it silently allows). **Fix:** specify the compensation — retry-the-insert-on-same-number on reconnect and/or a gap-detection report the treasurer runs — or log the deviation from "gapless" explicitly.

**H2 — AD-7's "actor (from session)" makes the rule unsatisfiable for the writers that exist outside a session: the register-migration import and any cron/system write.**
- AD-7 Rule: *"`core/audit.mutate({ actor, … })` wraps every repository write: stamps actor **(from session)**…"*
- AD-3: *"No `app/api/**` routes for app functionality in v1 (the nightly backup export route is the sole exception, AD-15)."*
- PRD §6.1: *"Register migration is a launch work-package… scripted CSV import into the Assembly-stamped model… + one dry-run import into a staging copy."*
The spine never assigns where the import lives or how it satisfies `mutate()`; a raw script writing Members/welfare opening balances (FR-29's treasurer-attested migration-origin balances) either violates AD-4's lint gate ("raw-model import outside `core/db` fails lint"), bypasses AD-7's choke point, or both — precisely the two-conventions divergence AD-7 exists to prevent. **Fix:** add a system/service actor (e.g. `actor: { kind: 'system', name: 'migration:<file>' }`) and put the import entrypoint inside `core/db` (or under `features/people` behind `mutate()`), and say so; the same seam covers any future cron writer.

### Medium

**M1 — AD-9 states a falsified technical fact: "Argon2 hashing via better-auth default."** Verified against better-auth's own docs: *"Better Auth uses the `scrypt` algorithm to hash passwords by default… We decided to use `scrypt` because it's natively supported by Node.js."* The PRD (§4.1 feature-specific NFR) demands *"bcrypt/argon2"*. Scrypt is a current adaptive KDF and likely satisfies the intent, but the spine should either name scrypt as the deliberate, logged equivalent or wire an argon2 hasher — as written, an implementer following AD-9 gets scrypt while believing they got Argon2, and a compliance reviewer comparing code to PRD finds a mismatch.

**M2 — CG-4's staff CSV export is unmapped and ungoverned.** The PRD requires CSV export of *every entity class* plus audit-trail rows (FR-32: audit *"included in CSV export (CG-4)"*; CG-4: *"Export exists and is rehearsed"*), and NFR-S1 scopes it to Staff Users — this is a shipped capability, not the backup. The Capability → Architecture Map has no row for it and no convention fixes its shape (per-entity CSV schema, ownership: one export service in `core/` vs per-feature exporters — an obvious two-unit divergence point). AD-15's nightly dump is an off-site copy, not the CG-4 export. Add a map row and a one-line convention (e.g. `core/export` with one per-entity serializer registered by each feature).

**M3 — CG-1's foreign-processing declaration is bound but the dimension is silent.** The spine binds `CG-1…CG-7` and the PRD's CG-1 checklist explicitly includes *"record foreign-processing declaration (Vercel/AWS regions)"*, yet no AD or CC decides **where** Atlas M0 and Vercel run (region selection). For a launch-blocking Ghana Act 843 gate, "which region, and it is recorded in the DPC filing" is an architectural one-liner that is currently decided by accident at first deploy.

**M4 — NFR-P1 is bound nowhere: no pagination, list-state, or search-index conventions.** NFR-P1 (≤500ms member ops at 5,000; *"server-side pagination everywhere"*; roll tick → persisted ≤2s at 2,400 rows) plus FR-8's *"filters/page preserved on return"* are per-route divergence points across all 10 routes, and the spine fixes none of them: no pagination convention (searchParams-based? cursor vs skip?), no URL-state rule for filters, no search approach (regex vs Atlas/text index at 5k members). Stories will each invent one. One CC row ("List reads") would close this.

**M5 — AD-15 has a feasibility risk and drops NFR-R2's retention term.** (a) *"`mongodump` side-package"* — mongodump is a native binary; running it inside a Vercel Hobby serverless function is doubtful at best; the per-collection JSON fallback should be named as the *primary* (with the mongodump drill run from the operator's machine if at all). (b) NFR-R2 requires **30-day retention**; AD-15's rule never states retention for the Drive/B2 destination — a nightly overwrite-forever destination passes AD-15's text but fails NFR-R2.

### Low (tail)

- **L1 — Dangling requirement cites:** AD-2 Binds *"FR-4..FR-44"* and CC Auth & config cites *"(FR-45 assumption)"* — the PRD ends at FR-43; FR-44/FR-45 do not exist (the no-config-UI assumption is under FR-42). Mechanical, but the lint script doesn't catch bad FR numbers, and epics will grep for them.
- **L2 — AD-6 overpromises:** *"Adding a deferred surface = adding a writer, never a schema change"* — true only for sources inside the pre-declared closed enum; any genuinely new capture mode still extends the enum. Harmless if read precisely; worth a clause.
- **L3 — AD-15's "M0 0.5 GB/100 ops caps"** misnames the cap (Atlas M0's documented limit is ~100 **max connections**); serverless connection fan-out against that cap is unaddressed (small staff count makes it low-risk, but it is the kind of number that gets re-derived wrong later).
- **L4 — AD-10 mandates Cache Components "from day 1"** while every surface is session-dynamic (AD-10's own guard makes all admin pages dynamic); what is actually cacheable and how session-scoped reads stay unshared is unspecified. Decide scope or drop the mandate to a note.
- **L5 — Memlog absent:** the dispatch brief says the memlog (constraints/versions) sits beside the spine; it does not exist in the workspace. Stack pins (TS 7.0.x, Next 16.4.x, React 19.3.x, Mongoose 9.13.x, Zod 4.6.x, Playwright 1.65.x…) are therefore unverifiable against recorded constraints — one falsifiable claim in the spine was checked and failed (M1). Locate or regenerate the memlog before Finalize.
- **L6 — FR-43's hierarchy table is only implied** ("Assembly data model | `core/db`, `core/assembly` | AD-4, AD-6"); no seed of the parent-chain document shape, the one structure the PRD calls "expensive to retrofit." A single line in Structural Seed would fix it.
- **L7 — FR-19's connectivity-blip requirement** (*"survive a 3-second connectivity blip without losing ticks (retry/queue the write)"*) is unowned: AD-3's plain `useActionState` path names no retry/queue mechanism; a story will invent one per surface.

---

## What the spine does well (for the record)

- AD-2/3/4/5/6/11/12/13/14 are each mechanically enforceable (ESLint restricted paths, lint-banned hex/`Intl.NumberFormat`, closed enums, CI auth crawl) and each visibly kills its named divergence.
- AD-7's honest handling of the M0-no-transactions trap (states the constraint, picks single-document atomicity + idempotency keys instead of pretending) is exactly the right register.
- AD-15 reconciles a genuine PRD-vs-infrastructure contradiction (NFR-R2's "Atlas backup" doesn't exist on M0) instead of parroting the PRD — and keeps the CG-7 restore drill.
- Deferred list is disciplined: every entry has a seam (AD-6/AD-9/AD-11), a trigger, or both — except C1's false premise.
- Capability → Architecture Map hits all 13 PRD §4 groups; envelope (deploy topology, one-environment call, upgrade trigger) is explicitly decided, not skipped.
