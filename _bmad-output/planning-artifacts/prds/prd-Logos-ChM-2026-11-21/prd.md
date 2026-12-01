---
title: "PRD: Logos ChM v1"
status: final
created: 2026-11-21
updated: 2026-11-21
---

# PRD: Logos ChM v1

## 0. Document Purpose

This PRD is the build contract for Logos ChM v1 — a church membership and administration system for one local assembly of a Ghanaian church, scoped for a real production launch. It is written for the solo developer-owner, the church's pastoral/admin staff (the stakeholders), and downstream workflows (UX spec validation, architecture, epics). Structure: §3 Glossary fixes the vocabulary (used verbatim everywhere, including in code identifiers); §4 groups Features with globally numbered FRs whose consequences are testable; assumptions are tagged `[ASSUMPTION: …]` inline and indexed in §10.

Existing inputs this PRD builds on and does not duplicate: the approved product brief (`_bmad-output/planning-artifacts/briefs/brief-Logos-ChM-2026-11-20/`, incl. competitor research in its addendum), and the **frozen design handoff** (`design-handoff/` — routes, modals, 129 specified interactions, design tokens). The handoff is ground truth for everything v1 builds.

**Owner scope overrides (2026-11-21, memlog-logged) scope v1 to the 10 admin routes only.** The Check-in Kiosk, the Giving Kiosk, public /give, and public form links are **deferred to a later version, not abandoned** — their handoff designs remain valid and are retained for reuse when those surfaces ship. Attendance in v1 is therefore a manual, staff-operated capability (§4.6), built so the deferred capture surfaces plug into the same records later (FR-21, FR-27). No surface of the system is usable by members or the congregation **in v1** — staff-only, absolutely. Where the frozen handoff specifies a deferred surface (or the /events "Open Kiosk Screen ›" CTA), v1 simply does not build it; every other handoff rule, screen, modal and interaction stands unamended. Three small v1 deviations are logged (full list at NFR-X1): the Form modal's "Publish" ships as "Activate" (§4.8), Remind/Call gain light-theme variants on /contributions (FR-31), and the FR-17 live badge may re-word (OQ-12).

## 1. Vision

Today the assembly runs on paper: registers for membership, notebooks for welfare pledges, sheets passed on Sunday that someone types up later or never. Records are slow to find, impossible to search, easy to lose, and invisible until someone needs them. Follow-up lives in one person's head and dies there. Sunday operations — attendance counted by eye, giving tallied on tissue paper — are paper every single week.

Logos ChM replaces the paper with a single system of record, in Ghana cedis: every Member, Household, Tag, Group, Event, Follow-Up and Contribution in one place, centered on the person record. It is unapologetically a **staff system**: pastoral and admin staff mark attendance, record gifts, work follow-ups, and message the congregation from one place. Members never log in, never open a screen, never touch the system — they experience it only as faster answers, accurate reminders, and messages that reach them on their channels. Where other products chase congregations with member apps, Logos ChM bets that a well-tooled handful of staff serves the flock better.

This is the first working instance of what the whole denomination could one day run on. The national → region → district → zone → assembly hierarchy is designed into the data model from day one (FR-42/FR-43) even though v1 serves exactly one assembly. The church owns the software and its data outright — no per-member fees, no vendor holding the registers hostage. Messaging (SMS/WhatsApp/Email) ships on free or near-free rails, architected so paid rails swap in per channel without rework. The surfaces where members would touch the system directly — the check-in and giving kiosks, public giving, online forms — are **designed and planned, deferred to a later version**; v1's data model is built so they plug straight in when they arrive. A clocking-style attendance system is on the same later track.

## 2. Target User

### 2.1 Jobs To Be Done

- **When a member asks "what do we owe them on welfare?", I need an answer in under ten seconds** — so reminders are trustworthy and never awkward (functional + relational trust).
- **When a visitor fills a card today, I need them in the system and on someone's list by Monday** — so nothing falls through the pastor's memory.
- **When Sunday runs, I need staff tooling that keeps up with the door** — attendance and giving recorded in minutes, not tallied on tissue paper.
- **When I announce to the congregation, I need one message to reach people on their channel** — SMS, WhatsApp, email — without retyping lists.
- **When the denomination eventually asks for a report, I need the system to already know what an assembly is** — ownership and social: the register survives us.

### 2.2 Non-Users (v1)

- **Members/congregation at large — not users in v1.** No logins, no member app, no kiosk or public-facing surface in v1. Members interact with the system only *through staff*. (The kiosks and public surfaces are designed and deferred to later versions — §5 — not deleted from the plan.)
- **Other assemblies, district/regional/national offices** — modeled in the data (FR-42/FR-43), visible to no one in v1.
- **Denomination as a paying customer** — licensing/pricing is explicitly unresolved and not a v1 concern.

### 2.3 Key User Journeys

- **UJ-1. Efua answers the welfare question before the family finishes standing in front of her.**
  - **Persona + context:** Efua, the admin secretary; comfortable with a phone, wary of computers; runs the paper register today.
  - **Entry state:** authenticated staff session on the office laptop; a member's mother is visiting, asking about the welfare pledge.
  - **Path:** types "Asare" in the search pill → lands on the Asare household / Member profile → opens the contribution summary → sees pledged GH₵ 400, paid GH₵ 250, last payment 12 Oct via MoMo.
  - **Climax:** she answers from the screen in front of them; no drawer, no leafing.
  - **Resolution:** she adds a Note ("Mum inquired re: pledge — reconciling Sunday") without leaving the profile.
  - **Edge case:** two "Asare" results — she disambiguates via household and phone subline, not name alone.

- **UJ-2. Ama marks the roll while the ushers still show people to their seats.**
  - **Persona + context:** Sister Ama runs attendance from a table at the back on a laptop; today a guest family, the Oforis, visits with the Mensahs.
  - **Entry state:** authenticated; today's Service Event shows live; she opens its attendance roll.
  - **Path:** households appear as rows — she ticks off "Mensah (5)" as they wave from the door → a name she doesn't know: quick-add/search finds no Ofori → she adds them as Visitors inline and ticks them present in the same flow. `[ASSUMPTION: inline add-Visitor-and-mark-present from the roll; the handoff has no attendance screen — undesigned surface, see CG-5]`
  - **Climax:** the count on the roll matches the room by the second hymn; no tally sheet exists anymore.
  - **Resolution:** the dashboard attendance bar and Ops heatmap show today's numbers; the Oforis are in the register with "first seen: today" before they leave.
  - **Edge case:** someone leaves early — attendance means "present during the service"; the roll has no "left" state in v1.

- **UJ-3. Pastor Grace sweeps the follow-up kanban on Monday and no visitor is invisible.**
  - **Persona + context:** the associate pastor owns care and follow-up; her failure mode is a visitor card in a drawer.
  - **Entry state:** `/follow-ups` Monday morning, coffee in hand.
  - **Path:** yesterday's paper visitor cards were entered by staff (FR-26), each creating a Visitor and a New-column card → she drags the card to Assigned, picks a deacon, sets due "Today" (chip turns accent) → opens the person, reads the intake Note attached from the card entry.
  - **Climax:** every card on the board has a name and a due date; the board is the Sunday debrief.
  - **Resolution:** cards she finishes move to Done; the dashboard's open follow-ups count drops.

- **UJ-4. Brother Kwame reconciles welfare Sunday night and the ledger earns its trust.**
  - **Persona + context:** the treasurer; owns the money; distrusts software that says "paid" when he knows it wasn't.
  - **Entry state:** `/contributions` with the MoMo statement and the cash envelope tally open beside him.
  - **Path:** records the Sunday batch gift-by-gift (method Cash/MoMo/Cheque, auto receipt #) → opens the welfare Ledger, marks pledged rows paid against the statement → for the 4 shortfalls, uses Remind (a reminder message queues) and Call (logs the call attempt on the person).
  - **Climax:** Monday's reminders come from the Ledger, not memory — and members don't dispute them.
  - **Resolution:** edits and voids are attributed on the audit trail, so the ledger can be defended.

- **UJ-5. Efua sends one youth broadcast and it reaches them where they actually are.**
  - **Persona + context:** the admin secretary announces the youth vigil; the target audience is a Tag, not a phone list.
  - **Entry state:** /people filtered by the "Youth" Tag (312 Members), 4 selected out.
  - **Path:** Message All → channel Email (free rail, automated) + WhatsApp (composed text handed to the WhatsApp Business app) → body with `{first_name}` merge → Send to 312 → the WhatsApp handoff shows a batch recipient list she works through and marks sent.
  - **Climax:** one composition, one sitting; the composer tells her honestly that WhatsApp will only reach the 187 of 312 who have saved the church's number (FR-34 reachability rule), so email + SMS carry the announcement and WhatsApp complements.
  - **Resolution:** the Message Log shows what went, to whom, by which rail, with opted-out Members excluded and counted.

- **UJ-6. The Ops wall shows the service as it happens.**
  - **Persona + context:** the service team; a TV at the back of the room, a laptop wired to it; Ama marks the roll at the back table (FR-19) while the service runs.
  - **Entry state:** `/ops` dark wall display, service in progress.
  - **Path:** timeline node advances to Worship → the attendance heatmap climbs as Ama ticks households → the welfare fund card ticks as gifts are recorded → the prayed-for list glows on the prayer wall.
  - **Climax:** the leader announces "we're at 640" without asking anyone to count.
  - **Resolution:** after the service, Remind/Call actions taken from the dark overlays flow into the Ledger's history.

## 3. Glossary

Downstream artifacts and code identifiers must use these terms exactly; synonyms are a discipline violation. Handoff vocabulary wins where they overlap.

- **Staff User** — an authenticated admin/app user (pastor, secretary, treasurer, deacon). The only account type. v1 assumes a single flat role (OQ-1).
- **Member** — a person on the roll. A **Visitor** is a person record with visitor status (Status filter on /people); promotion Visitor→Member is a status change. *not* "people record."
- **Household** — a grouping of Members sharing an address/family unit; the unit the attendance roll ticks (FR-19) and disambiguates same-surname Members.
- **Tag** / **Tag Folder** — a colored label (5 colors) filed under a folder; every Member carries Tag pills; each Tag shows a member count.
- **Group** — a ministry or small group: category, leader, meeting schedule, capacity, member roster (capacity bar).
- **Event** — a service or program: title, start/end, location, teams needed. An Event is **live** between start and end (the handoff's "Check-in LIVE" badge; see FR-17 note).
- **Attendance Roll** — the staff screen where an Event's attendance is marked: Household/Member rows ticked present, with quick-add/search for walk-ins. Manual in v1; clocking-style capture is deferred (§5).
- **Attendance Record** — one Member marked present at one Event, with timestamp and authoring Staff User; feeds attendance bars, Ops heatmap, and "last seen."
- **Serve rota** — the per-Event assignment of people to Serve slots; **Coverage bar** shows filled vs needed. **Invite to Serve** — the modal path inviting a candidate to a slot. Not "volunteer scheduling."
- **Follow-Up** (also **Task**) — a care/follow-up item attached to a person: type (Call / Visit / Pray / Baptism prep), due date, assignee, status **New / Assigned / Waiting / Done**. Lives on the kanban.
- **Note** — a free-text timeline entry on a Member profile.
- **Form** — an in-app intake definition: title + ordered field list, active/published state; drives the staff Visitor-intake flow (FR-26). No public/submittable form surface exists in v1.
- **Contribution** — a recorded gift: Member (optional), amount, **Fund**, date, method (**Cash / MoMo / Cheque**), auto **Receipt #**, belongs to a **Batch** (a recording session, typically one Sunday's tally).
- **Welfare Contribution** — a per-Member **pledged vs paid** account inside the **Ledger** (the welfare ledger). States: pledged, paid (and shortfall = pledged − paid). Not "pencil offerings."
- **Confirmed / Unconfirmed** — a Contribution's reconciliation state against bank/MoMo statements (FR-30). Unconfirmed money is declared but not yet proven.
- **Remind** / **Call** — the two Ledger actions: queue a reminder message / log a call attempt against the Member.
- **Message All** — a composed broadcast: channel chips (SMS / Email / WhatsApp), subject, body with `{first_name}` merge, sent to a filtered audience. Not "email blast."
- **Message** — one dispatched (or handed-off) instance of a Message All or Remind to one recipient; the Message Log's rows are Messages, each with a rail-honest status.
- **Delivery Rail** — the per-channel mechanism that actually dispatches (or hands off) a message; swappable config, not product behavior (FR-34).
- **Ops Center** (`/ops`) — the dark wall-display live-service view: service timeline, attendance heatmap, welfare fund card + Ledger, prayer wall, KPI strip.
- **Assembly** — the local church; every domain record is stamped with its owning Assembly (FR-42). Assemblies sit in an org-hierarchy table: national → region → district → zone → assembly (FR-43), invisible in v1 UI.
- **Fund** — a named money bucket a Contribution targets (Welfare, Building Fund, Thanksgiving…). Modeled generalizably so a Phase-2 Finance module extends rather than competes (see §5).
- **Design Handoff** — the frozen `design-handoff/` package: routes, modals, `prototype_graph.json`, tokens, screen PNGs. Ground truth for what v1 builds; the owner overrides in §0 and CG-5 are the only deviations.
- **GH₵** — cedi prefix for every money figure, thin space after, tabular-nums (overrides the handoff's "$" placeholder).

## 4. Features

Feature groups below map the frozen design to capability, plus the one new staff capability the owner override introduces (attendance, §4.6). Where the design is silent on behavior (only on appearance), requirements state the behavior with an assumption tag. The handoff acceptance test stands for every v1-built screen — NFR-X1 — with the cut surfaces listed as documented deviations.

### 4.1 Access & Shell

**Description:** The app is staff-only. One login, one role in v1 `[ASSUMPTION: v1 has a single flat staff role — everyone who can log in can do everything; the handoff implies no RBAC and the real team is a handful of trusted people; roles are OQ-1]`. Inside the shell, everything is reachable from the top nav everywhere (the handoff specifies full nav on every admin screen); /ops lives outside the shell with its own dark chrome. Realizes UJ-1, UJ-4.

**Functional Requirements:**

#### FR-1: Staff sign-in

A Staff User can sign in with email + password and hold a session across the admin shell. Realizes UJ-1.

**Consequences (testable):**
- Every admin route (and /ops) requires auth; unauthenticated visits redirect to sign-in. There is no unauthenticated surface in v1.
- Sessions expire after inactivity; expiry returns to sign-in without data loss in progress. `[ASSUMPTION: 12-hour session, matching a Sunday-service-plus-weekday-admin use window]`
- Failed sign-in gives no signal distinguishing unknown email from wrong password.

#### FR-2: Admin shell and navigation

A Staff User can reach every v1-built admin route from the top nav on every admin route, with active-state feedback, plus the global search pill. Realizes UJ-1, UJ-3.

**Consequences (testable):**
- All nav destinations work from every admin route; active item shows white text + 4px gold underline.
- The search pill accepts free text and resolves to matching Members (FR-6). `[ASSUMPTION: the pill searches Members only in v1; handoff shows no other result type]`
- Wordmark renders "Logos" (root AGENTS.md override of the handoff's "Logo").

#### FR-3: Per-route theming

The app renders /ops dark (Electric Ink: lime #C6FF3D / violet #8B7BFF, Space Grotesk, `data-theme="dark"`) and every other admin route light ("Midnight Frost", Sora), regardless of any future app-wide dark mode.

**Consequences (testable):**
- /ops has no light-mode rendering path; no other route flips dark.
- All colors/typography come from the handoff tokens (`tailwind.theme.json` copied into the app theme); zero hand-picked hex values.

**Feature-specific NFRs:**
- Sign-in and session handling over HTTPS only; passwords hashed with a current adaptive KDF (bcrypt/argon2).

### 4.2 People: the Register

**Description:** The center of the system. A paginated Member table (scale hint from the design: 2,384 members; real page size is an architecture choice) with checkbox selection, filter toolbar (Members/Tags/Age/Joined/Status + Clear), bulk-action bar, and row-through to the Member profile: header card (status, household, membership %), Tags, Groups, Notes timeline, contribution summary, and last seen. Realizes UJ-1, UJ-3.

**Functional Requirements:**

#### FR-4: Add Person

A Staff User can create a person with name, email, phone, Household, and Tags from the Add Person modal on /people. Realizes UJ-1, UJ-2.

**Consequences (testable):**
- Save persists the Member and returns them to the directory with Tag pills and subline rendered per the handoff.
- Name is required; email and phone each optional but format-validated when present; a phone or email that exactly matches an existing Member surfaces a duplicate-warning step (not a hard block). `[ASSUMPTION: warn-not-block duplicate detection on exact phone/email match; full merge tooling is OQ-4]`
- The modal closes on Cancel, on Save, and on scrim click (handoff rule for all modals).

#### FR-5: Member directory

A Staff User can browse the Member table with pagination and per-row summary (avatar, name + subline, Tag pills, last seen). Realizes UJ-1.

**Consequences (testable):**
- Directory stays responsive at 5,000 Members: server-side pagination, page render under 2s cold (NFR-P1).
- "Last seen" reflects the newest Attendance Record (FR-21).

#### FR-6: Search and filter

A Staff User can filter by member type, Tags, Age, Joined date, Status (stackable, with Clear), and free-text search by name/household/phone from any admin route via the search pill. Realizes UJ-1.

**Consequences (testable):**
- Combined filters intersect; Clear restores the full list; the result count updates.
- A search for any exact Member name in a 2,384-member dataset returns them in ≤500ms and their profile in one tap. `[ASSUMPTION: name/household/phone substring match; no fuzzy matching in v1]`

#### FR-7: Bulk actions

A Staff User can select Members via checkboxes and act on the selection from the bulk-action bar ("N selected"). Realizes UJ-3.

**Consequences (testable):**
- The bulk bar appears on first checkbox and offers, at minimum: apply Tag, add to Group, create Follow-Up for all, open Message All pre-targeted at the selection. `[ASSUMPTION: this is the minimum bulk action set; the handoff draws the bar without enumerating its actions]`
- Each bulk action previews its affected count before executing.

#### FR-8: Member profile (person 360)

A Staff User can view one Member's full picture — header card (avatar, status, Household, membership %), Tags, Groups, Notes timeline, contribution summary, attendance history, and last seen — and act from it: + New note, Add tag. Realizes UJ-1, UJ-3.

**Consequences (testable):**
- Contribution summary matches the Contributions ledger exactly (same source, no second tally); attendance history matches Attendance Records exactly.
- "< People" returns to the directory with prior filters/page intact. `[ASSUMPTION: filters/page preserved on return]`

#### FR-9: Notes timeline

A Staff User can add timestamped, attributed Notes to a Member; the timeline renders newest-first. Realizes UJ-1.

**Consequences (testable):**
- Each Note shows author Staff User and time; Notes are append-only in v1 (no edit/delete). `[ASSUMPTION: Notes are immutable; deletion is OQ-5]`

#### FR-10: Households

A Staff User can group Members into a Household; the Household is the tick-unit of the attendance roll and disambiguates same-surname Members. Realizes UJ-1, UJ-2.

**Consequences (testable):**
- A Member belongs to ≤1 Household; ticking a Household on the roll marks all its Members present (FR-19).
- Household membership is editable from the Member profile and Add Person.

#### FR-11: Statuses and membership tracking

The system distinguishes Visitor and Member (plus a "departed/inactive" state) and shows a membership % on the profile. Realizes UJ-3.

**Consequences (testable):**
- Status is a required, filterable field; staff intake of a new visitor (FR-26) defaults to Visitor.
- `[ASSUMPTION: membership % is a computed progress indicator (e.g., membership class/baptism stages tracked by Tags) rather than a stored number — its exact formula is OQ-6; v1 renders whatever the configured stage checklist yields]`

### 4.3 Tags

**Description:** Folders organize colored labels; Tag pills appear on every person surface; counts drive ministry insight. Simple, but the assignment paths are the real feature — Tags must attach everywhere a person is touched.

**Functional Requirements:**

#### FR-12: Tag management

A Staff User can create/rename/recolor/delete Tags, organize them into Tag Folders, and see each Tag's live member count. Realizes UJ-3.

**Consequences (testable):**
- New Tag modal offers exactly the 5 handoff colors; color is required.
- Deleting a Tag removes its pills from all Members and updates counts; the delete warns with the affected member count first.

#### FR-13: Tag assignment

A Staff User can add/remove Tags on a Member from Add Person, the Member profile, and bulk actions (FR-7). Realizes UJ-1.

**Consequences (testable):**
- Pills update instantly on directory rows and profile; per-tag counts update.
- Filtering by Tag returns exactly the assigned set.

### 4.4 Groups

**Description:** Ministries and small groups with category chips, leader, meeting schedule, capacity bar, and member avatar stacks. Groups are rosters with a ceiling, not just lists.

**Functional Requirements:**

#### FR-14: Group management

A Staff User can create/edit Groups (name, category, meets, leader, capacity) and archive them. Realizes UJ-3.

**Consequences (testable):**
- Category chips filter the /groups grid; capacity bar reflects roster size / capacity.

#### FR-15: Group rosters

A Staff User can add and remove Members from a Group's roster; Groups appear on the Member profile. Realizes UJ-3.

**Consequences (testable):**
- Adding past capacity is allowed but shows the bar at/over limit with a warning (soft limit). `[ASSUMPTION: capacity is advisory, not a hard block — rosters get filled by phone calls in the real world]`

### 4.5 Events & Serving

**Description:** Events (services, programs) carry teams needed and a Serve rota with a Coverage bar; a live Event is what attendance and the Ops Center key off. The handoff's "Open Kiosk Screen ›" CTA is cut (owner override); the badge and live-state logic remain.

**Functional Requirements:**

#### FR-16: Event management

A Staff User can create/edit Events (title, start/end, location, teams needed). Realizes UJ-2, UJ-6.

**Consequences (testable):**
- New Event modal saves and the card appears on /events; past events remain listed.
- Teams-needed names drive the dashboard "serving needs" slots (FR-38).

#### FR-17: Live-event detection

The system derives an Event's live state from its start/end window; attendance rolls and Ops context follow the live Event. Realizes UJ-2, UJ-6.

**Consequences (testable):**
- The handoff's live badge appears at start and clears at end without reload longer than the poll interval (≤60s). `[ASSUMPTION: badge text may drop "Check-in" (badge now signals a live service, not kiosk check-ins) — text change needs design sign-off, CG-5]`
- Attendance Records always attribute to the live Event; with no live Event, staff pick the Event when opening the roll (no silent fallback). `[ASSUMPTION: explicit pick replaces the kiosk-era nearest-Event fallback, now that a human is always in the loop]`

#### FR-18: Serve rota and Invite to Serve

A Staff User can fill Serve slots per Event, and from the dashboard's serving-need "Invite ›" links search Members and invite candidates to slots; the Coverage bar tracks filled/needed. Realizes UJ-6.

**Consequences (testable):**
- Invite to Serve modal: slot header, member search, candidate rows; confirming an invite records the assignment and updates coverage.
- `[ASSUMPTION: v1 invites are recorded in-app and communicated by staff off-system (call/WhatsApp manually); automated invite delivery via Messaging is deferred — see OQ-7]`

### 4.6 Attendance (manual, staff-operated)

**Description:** Replaces the cut Check-in Kiosk (owner override): staff open the live Event's Attendance Roll and tick Households/Individuals present, with quick-add/search to capture walk-ins inline. It is deliberately a *roll marked by a human* — fast, forgiving, and honest about who did what. Clocking/biometric-style capture is a later version (§5) and this capability is designed so records survive the switch: the Attendance Record is the durable unit, not the input method. Realizes UJ-2.

**Functional Requirements:**

#### FR-19: Attendance roll

A Staff User can open an Event's attendance roll and mark Households or individual Members present with a tap per row. Realizes UJ-2.

**Consequences (testable):**
- Ticking a Household marks all its Members present for that Event, once; re-ticking shows "already marked" — no double count.
- Members whose Status is departed/inactive are **not** auto-marked by a Household tick — they show greyed in the expanded household, tickable by explicit override only. `[ASSUMPTION: prevents roll inflation from lapsed records; SM-2 roster hygiene keeps the greyed set small]`
- The roll supports 2–3 staff marking concurrently (per-row last-write-wins; a tick on one device appears on another ≤5s) — a 2,400-member roll across 2+ entrances with one laptop and one operator is not a serious Sunday. `[ASSUMPTION: 2 staff + 2 devices is the planned staffing; drives SM-6]`
- The roll header shows a running present-count / roster-count (e.g. "412 of 2,384"); marking a row updates counts ≤2s. `[ASSUMPTION: roll groups by Household with expand-to-individuals; undesigned surface — CG-5]`
- Every Attendance Record stores the authoring Staff User and timestamp.

#### FR-20: Walk-in capture

From the roll, a Staff User can search for a person and, if absent from the register, add them as a Visitor (name + phone minimum) and mark them present in the same flow. Realizes UJ-2.

**Consequences (testable):**
- A walk-in created on the roll appears immediately in /people with Visitor status and today as both first and last seen.
- The created Visitor auto-gets a Follow-Up in New (origin: roll walk-in) — the same nothing-falls-through guarantee as FR-26 intake — and the origin is recorded as a system Note. (Validates SM-3, closing the FR-20/SM-3 contradiction.)

#### FR-21: Attendance history and feeds

Attendance Records power the dashboard attendance bars, the Ops Center heatmap, each Member's attendance history and "last seen," and per-Event attendance reports. Realizes UJ-2, UJ-6.

**Consequences (testable):**
- A marked Member appears in dashboard/ops views ≤60s later. `[ASSUMPTION: polling suffices; no websocket requirement in v1]`
- Weekly attendance (last N services, per Member and totals) is answerable from profile and Event views. `[ASSUMPTION: N=12 services shown; exact window is design detail]`

**Feature-specific NFRs:**
- The roll must survive a 3-second connectivity blip without losing ticks (retry/queue the write); it is not required to work offline (NFR-R1).
- Every Attendance Record carries a capture-source field (v1: `staff-marked` only) so the deferred Check-in Kiosk or a later clocking system writes the same records with no schema migration or report rework.

### 4.7 Follow-Ups

**Description:** A four-column kanban (New / Assigned / Waiting / Done) of care and follow-up tasks, each tied to a person, with type chips (Call / Visit / Pray / Baptism prep), due-date chips (Today = accent), and assignee avatars. This is the "nothing falls through" system.

**Functional Requirements:**

#### FR-22: Create Follow-Up

A Staff User can create a Follow-Up from /follow-ups (+ New Task) or a Member profile (+ New note opens New Follow-Up per the handoff), setting person, type, due, assignee. Realizes UJ-3.

**Consequences (testable):**
- A Follow-Up with assignee set lands directly in Assigned; without, in New.
- Creating from a profile pre-fills the person; the task is visible on both the board and the profile.

#### FR-23: Kanban transitions

A Staff User can move a Follow-Up between New / Assigned / Waiting / Done by drag (and by status control for touch/touchpad-poor input). Realizes UJ-3.

**Consequences (testable):**
- Transitions persist across reload and are attributed (who moved it, when) in the task history. `[ASSUMPTION: card drag is the primary interaction; a tap-to-move control is also required since low-end laptops are real]`

#### FR-24: Due dates and workload view

Follow-Ups carry due dates; overdue and due-today are visually distinct (Today = accent chip), the dashboard lists open items, and each assignee's load is visible via avatars. Realizes UJ-3.

**Consequences (testable):**
- Dashboard "open follow-ups" count equals board cards not Done.
- Overdue cards sort to the top of their column. `[ASSUMPTION: within-column sort by due date, overdue first]`

### 4.8 Forms & Visitor Intake

**Description:** Forms exist in v1 as **in-app intake definitions**: staff build a form (title + ordered fields) and use it to capture visitor details consistently as they enter them from paper cards. The public/submittable form surface is cut (owner override); "forms feed the register" now means staff-driven intake that follows the form definition. Realizes UJ-3.

**Functional Requirements:**

#### FR-25: Form builder

A Staff User can create a Form (title + ordered custom fields of standard types: text, phone, email, choice, date), preview it live, and set it active/inactive. Realizes UJ-3.

**Consequences (testable):**
- New Form modal supports + Add field and reordering; state visible on /forms (active/inactive). The handoff modal's "Publish" CTA ships as "Activate" — logged deviation (NFR-X1); nothing becomes publicly reachable by any label.
- No public URL exists for any Form in v1; a request to a would-be public path returns not-found. `[ASSUMPTION: v1 Forms are staff-tool templates, not publication artifacts]`

#### FR-26: Visitor intake

A Staff User can enter a submitted paper card against an active Form: the intake flow shows the form's fields, creates-or-matches the person as a Visitor, attaches the answers to their profile, and creates a Follow-Up. Realizes UJ-3.

**Consequences (testable):**
- Each intake appears as a Visitor in the directory linked to the Form and dated.
- An intake matching an existing Member by exact phone attaches to that Member instead of duplicating (FR-4 duplicate rule) and can still create the Follow-Up.
- The auto-created Follow-Up lands in New with the Form name as origin; auto-Follow-Up is toggleable per Form. `[ASSUMPTION: per-form toggle exists; default on]`
- Intake is fast: entering a completed visitor card (name, phone, address, one choice) takes ≤60 seconds of staff typing. `[ASSUMPTION: intake entry screen is undesigned — CG-5]`

### 4.9 Contributions & Welfare Ledger

**Description:** The money heart. Staff-recorded gifts with auto Receipt #s and methods (Cash/MoMo/Cheque) grouped into Batches (typically one Sunday's tally), plus the per-Member Welfare Contribution ledger — pledged vs paid — with Remind/Call actions. The design shows the screens; the trust lives in the audit trail. No money moves: the system records, staff reconcile against bank/MoMo statements. Kiosk and public giving are cut — **staff record every gift** (cash bag tally, MoMo credits, cheques) on /contributions.

**Functional Requirements:**

#### FR-27: Record gift

A Staff User can record a Contribution (Member optional, amount, Fund, date, method Cash/MoMo/Cheque) from Add Contribution; the system assigns a sequential Receipt # and files it into a Batch. Realizes UJ-4.

**Consequences (testable):**
- Amount > 0 required; date defaults to today; Receipt # is unique, gapless per Assembly, and never reused. `[ASSUMPTION: gapless sequential receipt numbers per Assembly (Ghana audit practice favors this); voided gifts keep their number with void state]`
- Anonymous gifts (the cash bag) record with no Member; identified gifts (MoMo credits, envelopes) attach to a Member.

#### FR-28: Batches and ledger views

A Staff User sees Contributions as Batches with totals, individual rows, and summary KPIs on /contributions; Fund is a filterable dimension. Realizes UJ-4.

**Consequences (testable):**
- Batch totals equal the sum of their rows exactly (no rounding drift: amounts stored in pesewas). `[ASSUMPTION: money stored as integer pesewas]`
- KPI trend figures match a filter of the underlying rows.

#### FR-29: Welfare Ledger (pledged vs paid)

The system maintains per-Member Welfare Contribution accounts with pledged and paid amounts; staff can record a pledge, record payments against it, and see shortfall per Member. Realizes UJ-1, UJ-4.

**Consequences (testable):**
- Ledger row shows pledged, paid, balance, last payment date/method — summing exactly to Contribution records.
- On migration import, each Member's welfare ledger starts from **today's paper-notebook total** (owner decision, 2026-11-21): balances are labeled migration-origin, dated, and individually attested by the treasurer in a sign-off sheet before go-live.
- "Who is in shortfall?" is answerable as a sorted/filtered view. `[ASSUMPTION: shortfall filter on the ledger; handoff shows the "collect" rows in /ops, same data]`

#### FR-30: Reconciliation

A Staff User can confirm Contributions against bank/MoMo statements, flipping them Unconfirmed → Confirmed; unconfirmed amounts never count as paid or as confirmed totals. Realizes UJ-4.

**Consequences (testable):**
- Confirmed/unconfirmed state is visible and filterable; KPIs distinguish recorded vs confirmed amounts. `[ASSUMPTION: dashboard/KPI "giving trend" uses confirmed money with unconfirmed shown separately; verify at design review]`
- Reconciliation is attributed (who confirmed, when). `[ASSUMPTION: staff-recorded cash gifts start confirmed at entry (the treasurer counted the cash himself); MoMo/cheque gifts start Unconfirmed until statement match]`

#### FR-31: Remind and Call from the Ledger

From a ledger row (admin or /ops), a Staff User can **Remind** — queue the reminder message to that Member (FR-33–FR-35) — and **Call** — log a call attempt as a Note on the Member. Realizes UJ-4, UJ-6.

**Consequences (testable):**
- Remind composes/queues per the active Delivery Rail for the chosen channel and appears in the Message Log linked to the Member (FR-35).
- Call records a dated, attributed entry visible on the Member profile; both close via the handoff's cancel/send and cancel/called controls.
- Remind pre-fills from an editable reminder template: specific (amount, date, how to pay), courteous, never accusatory — "reminders that stop being awkward" is a requirement on the composed copy, not a hope. `[ASSUMPTION: one default template per channel, staff-editable per send]`
- Remind/Call are equally available from an open Follow-Up card (same rails, same log), per the brief's follow-up-list reminders.
- Remind/Call also ship as light-theme variants on the /contributions ledger (not only the designed dark /ops overlays) — a new surface per CG-5.

#### FR-32: Contribution integrity and audit

Contributions are correctable but never silently: edits and voids are attributed and preserved. Realizes UJ-4.

**Consequences (testable):**
- Every create/edit/void stores author Staff User, timestamp, and before→after values; the batch totals reflect edits after the fact.
- Voids keep the Receipt # and mark state; batch totals distinguish net-of-void.
- Audit entries are readable in-app per Contribution (who/when/before→after) — a simple list on the contribution view (lightweight CG-5 pass), and included in CSV export (CG-4).
- Honest limitation: the solo developer-operator can reach the database directly; the in-app audit trail disciplines staff behavior, not the operator's — CG-6's runbook and named-officer key custody are the human control on that. `[NOTE FOR PM: treasurer trust rises or falls here; dedicated review of the audit view once built]`

### 4.10 Messaging

**Description:** Message All: one composition, channel chips (SMS / Email / WhatsApp), `{first_name}` merge, targeted at a filter, a selection, or the whole roll — plus per-Member Reminds from the Ledger and Follow-Ups. **Delivery is deliberately an abstraction:** v1 starts on free/near-free rails per the owner's cost policy, and each channel's rail must be swappable to a paid aggregator without rebuilding compose, targeting, logging, or consent. `[ASSUMPTION: the brief said "real messaging"; the owner overrode to free-first, mechanism-per-channel-deferred (memlog 2026-11-21). This PRD specifies the product surface; the rail choice is architecture, constrained by §9 OQ-2 and the cost guardrail CG-2.]`

Candidate rails (context for architecture, not requirements): Email — a free transactional tier (e.g. Resend ~3k/mo, SPF+DKIM configured). WhatsApp — the free WhatsApp Business app with app-composed copy/deep-link handoff to staff (not Meta's paid Cloud API). SMS — no free tier exists in Ghana (~GH₵0.02–0.03/message); either pay-as-you-go (≈GH₵40 per 1,500-recipient broadcast) or manual share-to-SMS handoff. Twilio-class foreign CPaaS is ruled out on price (~100× local SMS price).

**WhatsApp reach honesty:** the free WhatsApp Business app delivers broadcasts *only to recipients who have saved the church's number in their own contacts*, and broadcast lists cap at ~256. A broadcast to members who never saved the number silently goes nowhere. So: the composer shows the known-reachable subset before dispatch (FR-33), a "save our number" campaign is a launch-gate item (CG-7, OQ-13), the number has a named custodian (FR-34), and until reach is rebuilt, **SMS + email are the announcement carriers and WhatsApp complements** — UJ-5 shows this honestly.

**Functional Requirements:**

#### FR-33: Message All composer

A Staff User opens Message All from /people (or a bulk selection), sets channel(s), subject (email only), and body with `{first_name}` merge, and sees an exact recipient count before sending. Realizes UJ-3, UJ-5.

**Consequences (testable):**
- "Send to N" count is computed live from the current filter/selection and equals the logged recipient list length.
- For handoff rails, the preview separates reachable-known from reach-unknown recipients (e.g. "312 targeted · 187 reachable on WhatsApp") before dispatch — no silent-failure theater.
- `{first_name}` renders per-recipient where the rail supports personalization; on rails that send one shared text (e.g. WhatsApp handoff), the composer says so and adapts (per-recipient preview list or generic salutation). `[ASSUMPTION: mechanism-dependent personalization]`

#### FR-34: Delivery Rail abstraction

The system defines a per-channel Delivery Rail interface (compose → dispatch → record result); at least one free rail per channel ships in v1, and rails are configuration-swappable per channel. Realizes UJ-4, UJ-5.

**Consequences (testable):**
- Swapping a channel's rail requires no change to composer, targeting, logging, or consent behavior.
- Email ships on an automated free rail (API-sent). WhatsApp ships on a staff-handoff rail (app composes message + recipient list; staff executes in the WhatsApp Business app and marks sent). SMS ships on either a pay-as-you-go rail or a staff-handoff rail per OQ-2. `[ASSUMPTION: handoff rails record "marked sent by staff" as best-effort delivery status; automated delivery receipts exist only on API rails]`
- The WhatsApp handoff rail states its real constraints in-product: ~256-per-list cap, delivered only to recipients who saved the church's number, staff labor ≈2 staff-hours for a full-church send. `[ASSUMPTION: labor figure from batch math; time it on the first real broadcast and correct]`
- The church's WhatsApp number has a named human custodian outside the build team (CG-6).

#### FR-35: Message log and targeting from the Ledger

Every send (broadcast, Remind, or handoff-marked send) is logged with channel, audience definition, body snapshot, per-recipient status, and attribution; Remind actions link to the Member and ledger context. Realizes UJ-4, UJ-5.

**Consequences (testable):**
- The log answers "what did we send whom, when, by what rail, and to what status" for the last 12 months — status granularity is rail-honest (API rails: delivered/failed; handoff rails: staff-marked).
- Per-recipient message history is visible on the Member profile. `[ASSUMPTION: per-Member Message history on profile]`

#### FR-36: Consent flags and suppression

Every Member carries per-channel marketing consent state; Message All excludes non-consented recipients per channel and the exclusion is visible in the send preview. `[ASSUMPTION: consent captured at intake/register; Ghana Act 843 direct-marketing consent + WhatsApp/Meta opt-in policy — see CG-3]`

**Consequences (testable):**
- Attempting a send with opted-out Members in the audience shows the excluded count before dispatch; opted-out recipients provably receive nothing (log shows suppression reason).
- Consent changes are attributed and dated (audit).

**Feature-specific NFRs:**
- Broadcast of 1,500 recipients on an API rail dispatches within 15 minutes (throttled to rail limits); handoff rails chunk recipient lists into staff-executable batches (e.g. 200) with progress tracking. `[ASSUMPTION: batch size sized around WhatsApp Business app practical limits]`

### 4.11 Dashboard

**Description:** The landing "day at a glance": greeting + date, KPI cards (12px uppercase label / 28px bold number / delta line), giving trend chart, attendance bars, open follow-ups list, upcoming services, and serving-need slots with "Invite ›" links ×4. Every number is a real query; every link goes somewhere that exists.

**Functional Requirements:**

#### FR-37: Day at a glance

A Staff User lands on real, current figures: giving trend, attendance (from Attendance Records), open follow-ups count, upcoming services, serving needs. Realizes UJ-2, UJ-3, UJ-6.

**Consequences (testable):**
- Each KPI equals the same query run against its source list/ledger; stale-cache window ≤5 minutes. `[ASSUMPTION: ≤5-min staleness acceptable on aggregates]`
- "View all 7 ›" (and equivalents) navigates to /people with the matching filter applied.

#### FR-38: Serving needs and invites from the dashboard

Serving-need slots show open needs for upcoming Events and open Invite to Serve (FR-18) from each. Realizes UJ-6.

**Consequences (testable):**
- Filling a slot via Invite updates the slot and Coverage bar without manual refresh longer than the poll interval.

### 4.12 Ops Center

**Description:** `/ops`: the dark wall display for live services — service-order timeline with live node, attendance heatmap, welfare fund card, prayer wall, 5-KPI strip, and the Member welfare Ledger with Remind/Call dark overlays. It is a display first and an action surface second. Its attendance data comes from the staff-marked roll (FR-19/FR-21), not kiosks.

**Functional Requirements:**

#### FR-39: Live service timeline

A Staff User runs the service timeline on /ops: ordered nodes advancing to a live node. Realizes UJ-6.

**Consequences (testable):**
- Advancing the live node is instant on the wall display (single display) and persists. `[ASSUMPTION: one controller operates the wall; multi-device sync of /ops is not required in v1]`

#### FR-40: Live attendance and welfare views

/ops shows the attendance heatmap, welfare fund card and per-member Ledger updating from staff-marked attendance and recorded Contributions. Realizes UJ-2, UJ-4, UJ-6.

**Consequences (testable):**
- A roll tick appears on the heatmap ≤60s later; a recorded gift appears on the fund card ≤60s later.
- Remind/Call overlays function exactly as FR-31 in the dark theme.

#### FR-41: Prayer wall and KPI strip

/ops shows the prayed-for list and a 5-KPI strip for the service context. Realizes UJ-6.

**Consequences (testable):**
- Prayer requests can be added by staff (from /ops or profile context) and render newest-first. `[ASSUMPTION: prayer wall items are staff-entered prayer requests, not public submissions — no public input surface exists in v1]`

### 4.13 Assembly-Aware Data Model

**Description:** Unseen in v1, expensive to retrofit later: every domain record belongs to an Assembly, and the Assembly hangs in the denomination's real hierarchy. This is the difference between "grows upward" and "gets rebuilt."

**Functional Requirements:**

#### FR-42: Assembly stamp

Every domain record (Member, Household, Tag, Group, Event, Attendance Record, Contribution, Follow-Up, Form, Message) carries its owning Assembly; all queries are Assembly-scoped by construction.

**Consequences (testable):**
- No query path can return another Assembly's records even if more exist in the database; unique indexes (e.g. Receipt #) are scoped per Assembly.
- v1 operates with exactly one configured Assembly; no Assembly picker appears in the UI. `[ASSUMPTION: single-assembly configuration via seed/config, not a settings screen — no design exists for one]`

#### FR-43: Hierarchy-ready org model

The database represents Assembly inside a parent hierarchy table (national → region → district → zone → assembly) with no "there is only one church" assumptions in identifiers, indexes, or routes.

**Consequences (testable):**
- A second Assembly row can be inserted with parent-chain without schema change. `[ASSUMPTION: hierarchy is modeled but headless in v1 — no roll-up UI, per brief scope]`

## 5. Non-Goals (Explicit)

- **Any member- or congregation-facing surface — in v1.** No logins, no member app, no kiosks (check-in or giving), no public /give, no public form links in v1, and no staff bypass that pretends otherwise. The system for v1 is for pastoral and admin staff; members interact with it only through staff hands. **These surfaces are deferred, not dead:** the Check-in Kiosk, Giving Kiosk, and /give already have frozen handoff designs awaiting their version (owner refinement, memlog 2026-11-21); public forms will need a design then. v1 only guarantees they *can* arrive: records are source-stamped (FR-21, FR-27) so a kiosk or public page writing them later needs no migration.
- **Automated attendance capture.** No kiosk, no clock-in, no biometrics in v1 — attendance is a staff-marked roll. The Attendance Record model is the durable unit (FR-21) so deferred capture — the designed Check-in Kiosk, or a clocking system — writes the same records in a later version.
- **Payment processing.** No card/MoMo gateway integrations, no charging, no payouts. The system *records* gifts; staff reconcile against statements. Permanent v1 positioning.
- **General church finances.** Tithes/offering/proceeds bookkeeping, expenditures, budgets, financial statements: Phase 2, requires new design. v1's Funds/Contributions model is built to be extended by it (Glossary: Fund), not to compete with it.
- **Multi-assembly live operation, roll-up reporting, hierarchy navigation UI.** Data-model only (FR-42/FR-43); no other assembly exists in v1.
- **Native mobile apps.** Web app on the church's laptops only.
- **Automated paid messaging rails.** v1 ships free-first rails; paid aggregators are a config swap, not a v1 launch item (owner override, memlog 2026-11-21).
- **Duplicate-merge tooling, event ticketing, document/media management, accounting export formats** beyond CSV data export (CG-4).

## 6. MVP Scope

### 6.1 In Scope

- The 10 admin routes + 11 modals of the Design Handoff at handoff acceptance fidelity (NFR-X1), wired to real data end-to-end — minus the cut surfaces (§0 deviations).
- People register (add/search/filter/bulk/profile/notes/households), Tags, Groups, Events + Serve rota + Invite to Serve, **manual Attendance Roll + walk-in capture + attendance feeds**, Follow-Ups kanban, Forms builder + staff Visitor intake, Contributions + Batches + Welfare Ledger + reconciliation + audit, Message All + Remind/Call + Message Log + consent flags, Dashboard, Ops Center, Assembly-stamped data model with hierarchy table.
- Free-first messaging rails per FR-34; Ghana cedis formatting; "Logos" wordmark.
- Rollout essentials: staff sign-in for the handful of trusted users, daily backups (NFR-R2), CSV data export (CG-4), the CG-6 runbook + named operator + credential custody, **a staff training day before launch plus a one-page cheat-sheet per role — the brief's "training is a day, not a course" promise, now load-bearing because every Sunday flow is staff-operated software (SM-1/SM-6 depend on it)**.
- **Register migration is a launch work-package, not a footnote:** scripted CSV import into the Assembly-stamped model + hand-transcription/data-prep effort (~80+ staff-hours across the paper register, owner: Efua + volunteers) + **welfare opening balances = the paper notebook's totals on import day** (owner decision, FR-29; treasurer sign-off sheet) + one dry-run import into a staging copy + a dedupe pass against FR-4's rules. Gate order per CG-7.

### 6.2 Out of Scope for MVP

- Kiosks, public /give, public forms, member logins/apps (per §5 — deferred by plan to later versions, designs retained; not built in v1 by owner conviction).
- Automated/clocking attendance (later version, per §5).
- Payment gateways; general finances (Phase 2, needs design).
- Multi-assembly UI; roll-up reports; mobile apps (per §5).
- RBAC/roles — flat staff role (OQ-1); revisit when the team grows or the denomination pilots.
- Fuzzy/duplicate-merge tooling for Members beyond exact-match warning (OQ-4).
- Automated invite delivery via Messaging (FR-18 note).
- Multi-display Ops Center sync (FR-39 note).
- Message thread/reply handling — sends are one-way; replies land in WhatsApp/SMS outside the system.

## 7. Success Metrics

**Primary**

- **SM-1 Paper retreat:** attendance for every service is marked in the Roll (not a paper tally), all Sunday giving is recorded in the ledger the same day, and staff say they would not go back — measured at 90 days post-launch via usage + a 5-question staff interview. Validates FR-19..FR-21, FR-27..FR-32.
- **SM-2 The register answers:** any Staff User finds a Member's full picture in ≤10 seconds (timed spot-checks with Efua, 10 queries), and the roster matches reality within 1 week (audit: sample 20 recent life-events). Validates FR-4..FR-11.
- **SM-3 Nothing falls through:** 100% of new Visitors (intake, FR-26, or roll walk-ins, FR-20) have a Follow-Up within 48h of first appearance. Validates FR-26, FR-20, FR-22.
- **SM-4 The ledger is trusted:** ≥95% of welfare reminders originate from Remind (not memory), and disputed reminders <2 per quarter. Validates FR-29..FR-32.

**Secondary**

- **SM-5 Costs stay church-shaped:** monthly running cost (hosting + messaging + email) ≤ GH₵ 400, tracked monthly from provider receipts. Validates FR-34, CG-2.
- **SM-6 Roll speed:** with planned staffing (2 staff, 2 devices), a normal Sunday (≈1,200 attendees ≈ 300+ Household ticks + walk-ins) is fully marked within 45 minutes of service start, and marking is not the reason anyone misses the first hymn (operator self-report). Measured with Ama for 4 consecutive Sundays. Validates FR-19, FR-20. `[ASSUMPTION: realistic single-hour budget replaces the original optimistic ≤10 min — the arithmetic of ticking 300+ rows was fiction with one operator]`

**Counter-metrics (do not optimize)**

- **SM-C1 Messages per month** — more broadcasts is spam, not success; the goal is fewer, better-targeted sends. Counterbalances SM-4's reminder volume.
- **SM-C2 Data-entry completeness** — don't maximize captured fields/notes per Member; staff time is the scarce resource, and empty vanity fields rot trust. Counterbalances SM-2.
- **SM-C3 Attendance-granularity perfection** — don't optimize for ticking every child precisely; an honest ~95% roll beats a perfect one staff abandon by week 3. Counterbalances SM-1, SM-6.

## 8. Cross-Cutting NFRs & Constraints

### NFRs

- **NFR-X1 Design fidelity (the acceptance bar):** every `interactions[]` entry in `prototype_graph.json` works **for v1-built surfaces**; each built route is compared side-by-side against its screen PNG — **token-exact colors/typography (imported `tailwind.theme.json`, zero hand-picked hex), handoff spacing/layout; any visual delta is a bug unless logged as a deviation below**; /ops dark, all else light; wordmark "Logos"; money as `GH₵ ` + tabular-nums. **Logged deviations (owner overrides + reconciliation):** /kiosk/checkin, /kiosk/giving, and /give are not built (deferred, designs retained); the /events "Open Kiosk Screen ›" CTA is not built; the New Form modal's "Publish" CTA ships as "Activate" (FR-25); Remind/Call gain light-theme variants on /contributions beyond the designed dark /ops overlays (FR-31); the FR-17 badge may re-word (OQ-12); new staff surfaces (attendance roll §4.6, intake entry §4.8, audit view FR-32) have no handoff design and follow tokens + shell rules (§0, CG-5). This is testable per the handoff's own acceptance test, adjusted, and gates release.
- **NFR-P1 Performance:** member operations (search, filter, page) ≤500ms at 5,000 Members (≈2× current roster); server-side pagination everywhere; roll marking (tick → persisted) ≤2s at 2,400-row roster.
- **NFR-R1 Availability (honest):** v1 runs on free/low-cost tiers (Atlas M0, Vercel hobby-class) per CG-2 — tiers that carry no availability promise. So v1 claims no percentage; it claims a *drilled fallback*: if hosting or connectivity is down on Sunday, staff execute the paper-sheet protocol (attendance + gifts on paper, entered within the week — FR-19's queue covers blips, not outages), and the runbook (CG-6) names the person who checks the platform. If free-tier behavior (Atlas pause-on-idle, Vercel soft limits) causes one service-day outage, the first paid tier upgrade moves into CG-2's envelope — cost policy then yields to Sunday.
- **NFR-R2 Backup & recovery:** nightly automated Atlas backup, 30-day retention; restore rehearsed once before launch (a restore you haven't run is a hope). RPO 24h, RTO 4h.
- **NFR-S1 Security:** the entire system is behind auth — no unauthenticated surface exists in v1; secrets in env only; rate-limited sign-in; data export restricted to Staff Users; HTTPS everywhere.
- **NFR-A1 Accessibility & devices:** admin app works on the church's existing hardware `[ASSUMPTION: two laptops (office + Ops) — kiosks cut; confirm exact models — drives browser support floor]`; /ops legible at 3m wall-display distance; roll marking usable with a trackpad one-handed while standing (it will be done standing).

### Constraints & Guardrails

- **CG-1 Data protection (Ghana Act 843) — launch-blocking checklist:** register the church as a data controller with the Data Protection Commission before holding member data (fees ~GH₵156–2,340 biennial; tier classification has a ≥250-member trap — budget top tier, argue down); publish a privacy policy; name a data protection supervisor; record foreign-processing declaration (Vercel/AWS regions).
- **CG-2 Cost envelope:** messaging rails free-first; total infrastructure + messaging ≤ GH₵400/mo; any rail switch must state its monthly cost before adoption. Provider economics as of Nov 2026: local SMS ~GH₵0.02–0.03/msg (a 1,500 broadcast ≈ GH₵34–45); email free tiers cover volume; WhatsApp Cloud API marketing ≈ US$0.0225/delivered msg — deliberately not used in v1; foreign CPaaS ruled out (~100× local SMS price).
- **CG-3 Consent:** per-channel marketing consent on every Member (FR-36), with opt-in audit records; required by Act 843 direct-marketing rules and Meta policy regardless of rail.
- **CG-4 Ownership (code and data):** the church owns the code and the database — the repo lives in the church's account, not a personal one, and the brief's honesty stands: not zero-dependency (standard cloud hosting), but no vendor can hold anything hostage. Export without vendor assistance, any time, documented format: CSV of every entity class (Members, Households, Tags/Tag Folders, Groups, Events, Attendance Records, Contributions + Ledger, Follow-Ups, Notes, Forms + responses, Messages, audit trail) **plus** a full `mongodump`/Atlas-native dump. The export exists and is rehearsed (NFR-R2 restore drill covers the reverse direction; the export drill is part of it).
- **CG-6 Bus factor & custody (church survives its developer):** before launch — a written runbook a named non-developer operator can follow (deploy, restart, restore, add user); all credentials (Atlas, Vercel, domain, email, WhatsApp number, DPC account) held by a named church officer, not only the developer; the app deployed to an account the church controls; a one-page "Sunday is down" card at the treasurer's table. Solo-developer bus factor is the church's largest single risk; this is the cheap insurance.
- **CG-7 Launch-gate order:** gates have owners and a sequence — (1) DPC registration + privacy policy + supervisor (CG-1) → (2) paper-register data prep + welfare opening balances agreed (OQ-8) → (3) attendance-roll + intake designs (OQ-3) → (4) sender-ID decision & registration lead-time if paid SMS rail (OQ-2) → (5) WhatsApp number custody + "save our number" campaign start (FR-34, OQ-13) → (6) staff training day scheduled (§6.1). OQ-9's calendar risk is only real if this order stays unowned; it may not.
- **CG-5 Design deviation control:** `design-handoff/` is frozen; the app matches it. The only authorized deviations are the §0 owner overrides (cut surfaces) and the genuinely new staff surfaces (attendance roll, intake entry) — each of which must get a lightweight design pass in handoff style (tokens, shell, modals) before build, not after.

## 9. Open Questions

Owner disposition (2026-11-21): *"keep every other thing intact."* No further owner decisions are pending — the items below are execution notes for architecture/epics, not questions blocking the handoff. Items marked ⛔ are resolved by documented default: **OQ-1** flat staff role stands as assumed; **OQ-2** SMS rail is an architecture decision within CG-2's envelope; **OQ-3** owner-solo-developer draws the roll/intake designs per the stated assumption.

1. ⛔ **RBAC:** is the flat staff role actually acceptable to the pastoral board (treasurer-only money views? pastor-only notes)? Assumed yes for v1; ask before epics.
2. ⛔ **SMS rail choice:** pay-as-you-go local aggregator (~GH₵0.02–0.03/msg; sender-ID registration lead time ≥3 weeks — a real calendar item) vs manual share-to-SMS handoff. Decide per owner budget; blocks messaging epics only, not the rest.
3. ⛔ **Attendance roll + intake designs:** §4.6 and §4.8 are undesigned surfaces per CG-5. `[ASSUMPTION: the owner-solo-developer draws them himself in handoff style, reviewed by Ama (roll) and Efua (intake) before epics — there is no other designer, and pretending otherwise helps no one]` When? Architecture can start on the record model, but epics can't write UI stories without them.
4. **Duplicate Members:** exact-match warn exists (FR-4); is a merge tool needed for the paper→digital migration, or is manual dedupe acceptable once?
5. **Note deletion:** assumed immutable in v1; any real need (pastoral sensitivity, Act 843 correction requests) to allow deletion with audit instead?
6. **Membership %:** what is the actual membership-progress checklist in this denomination, and does it map to Tags or a dedicated stage model?
7. **Invite to Serve delivery:** in-app-only invites assume staff relay by phone; acceptable, or is Messaging-backed invites a small v1 add?
8. **Register migration execution:** opening balances **decided** — paper notebook totals on import day (FR-29). Remaining: schedule the transcription crew and the treasurer's sign-off pass; no design or build dependency.
9. **Launch calendar owners:** CG-7 sets the gate order; each gate still needs a named owner (some are the developer, some are church officers — e.g. the DPC application, the register data-prep crew, the WhatsApp number custodian). Names before build starts.
10. **Global search scope:** Members-only assumed for the search pill; Groups/Events included?
11. **Ops prayer wall source:** staff-entered assumed (FR-41); any expectation of member-submitted requests would be a public surface — a §5 non-goal — so presumed no.
12. **Live badge wording:** "Check-in LIVE" made sense with kiosks; with manual attendance, confirm new badge text with design sign-off (FR-17).
13. **Wave-2 launch discretion:** if launch week finds staff bandwidth thin, Ops Center and/or Messaging may activate in a second wave after People/Attendance/Contributions prove stable — same build, sequenced go-live. Sequencing option, not a scope cut (raised by rubric review).
14. **"Save our number" campaign:** WhatsApp reaches only people who saved the church's number. Who runs the campaign (pulpit announcement, service bulletins, follow-up calls asking), and what's the 90-day reach target before WhatsApp broadcasts can be called a real channel (FR-34)?
15. **Code-ownership formality:** CG-4 says the church owns the code — in what legal form (copyright assignment, escrow, written license)? Substance is covered in-product; the paperwork isn't a PRD call but must exist before any denomination conversation.

## 10. Assumptions Index

- §4.1 — Flat single staff role in v1 (OQ-1).
- §4.1 FR-1 — 12-hour inactivity session window.
- §4.1 FR-2 — Search pill searches Members only.
- §4.2 FR-4 — Duplicate detection = exact phone/email match, warn-not-block.
- §4.2 FR-6 — Substring matching; no fuzzy search in v1.
- §4.2 FR-7 — Minimum bulk action set: tag / group / follow-up / message-all on selection.
- §4.2 FR-8 — Filters/page preserved on back-navigation.
- §4.2 FR-9 — Notes append-only.
- §4.2 FR-11 — Membership % = computed from a configured stage checklist (formula OQ-6).
- §4.4 FR-15 — Group capacity is a soft limit (warn at/over).
- §4.5 FR-17 — Live state time-derived; badge text needs sign-off; no-live-Event → explicit staff pick.
- §4.5 FR-18 — Invites recorded in-app, relayed by staff off-system (OQ-7).
- §4.6 FR-19 — Household tick excludes departed/inactive (explicit override tick); 2–3 concurrent roll markers; 2 staff + 2 devices is the planned Sunday staffing.
- §4.6 FR-19 — Roll groups by Household, expand-to-individuals; undesigned surface (CG-5).
- §4.6 FR-20 — Walk-in origin recorded as system Note.
- §4.6 FR-21 — ≤60s polling; attendance history window ≈12 services.
- §4.7 FR-23 — Kanban needs a tap-to-move control alongside drag.
- §4.7 FR-24 — Overdue sorts to column top.
- §4.8 FR-25 — v1 Forms are staff templates, not publication artifacts.
- §4.8 FR-26 — Per-form auto-Follow-Up toggle; ≤60s per card entry; entry screen undesigned.
- §4.9 FR-27 — Gapless per-Assembly receipt numbering; voids keep numbers; anonymous cash gifts record without Member.
- §4.9 FR-28 — Money stored as integer pesewas.
- §4.9 FR-29 — Ledger shortfall filter view.
- §4.9 FR-30 — Cash gifts start Confirmed at entry; MoMo/cheque start Unconfirmed; KPIs emphasize confirmed.
- §4.10 — Free-first messaging per owner override; rails swappable; handoff rails record staff-marked status only; WhatsApp reaches only saved-number contacts (~256/list cap) — SMS+email are the announcement carriers.
- §4.9 FR-31 — One editable reminder template per channel; Remind also from Follow-Up cards; light-theme Remind/Call variants are new surfaces.
- §4.10 FR-34 — Handoff labor ≈2 staff-hours/full send (time and correct); named custodian for the WhatsApp number.
- SM-6 — ≤45-min-with-2-staff budget replaces the original ≤10-min fiction.
- NFR-R1 — free tiers carry no availability claim; drilled paper fallback instead; paid tier after one service-day outage.
- §9 OQ-3 — Owner-solo-developer draws roll/intake designs; Ama/Efua review.
- §4.10 FR-33 — Personalization only where the rail supports it.
- §4.10 FR-35 — Per-Member message history on profile.
- §4.10 FR-36 — Consent captured at intake; per-channel.
- §4.10 NFR — 15-min broadcast dispatch ceiling; handoff batches of ~200.
- §4.11 FR-37 — Aggregate staleness ≤5 min.
- §4.12 FR-39 — Single controller device for /ops.
- §4.12 FR-41 — Prayer wall = staff-entered requests.
- §4.13 FR-42 — Single Assembly configured by seed/config, no picker UI.
- §4.13 FR-43 — Hierarchy headless in v1.
- NFR-A1 — Existing hardware: office laptop + Ops laptop (tablets cut with kiosks).
