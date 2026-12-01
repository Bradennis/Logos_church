# Design-Handoff Reconcile Extract - Logos ChM
Source: design-handoff/AGENTS.md + prototype_graph.json (read in full), flow-map.html (skimmed), screens/ (listed).
Token files exist (not detailed per instruction): tokens.css, tokens.json, tailwind.theme.json - exact colors/type ground truth; copy into app theme, never re-derive by eye.
Root repo AGENTS.md overrides two handoff items: wordmark is "Logos" (handoff says keep "Logo"); currency prefix is "GH&#8353; " with thin space (handoff says "$ "). All other handoff rules stand.

## 1. Route inventory (13 routes)

### Admin shell. Chrome: top nav 64px indigo-900; wordmark left; 8 nav items, active = white text + 4px gold underline; right: search pill (#322C6B field) + 40px avatar circle; content max-width 1440px on page bg; cards crystal #F0F6FC radius 12 + 1px line border; light "Midnight Frost" theme; Sora font.
| Route | Purpose | Key UI elements | Theme |
|---|---|---|---|
| /dashboard | Landing overview | KPI cards (12px/600 uppercase label, 28px/700 number, 13px delta line), giving trend chart, attendance bars, follow-ups list, upcoming, serving needs with "Invite >" links x4, greeting header + date line, "View all 7 >" link | light |
| /people | Member table | Table: checkbox, avatar, name+subline, tag pills, last seen; filter toolbar (Members/Tags/Age/Joined/Status + Clear); bulk-action bar on selection ("2 selected" pill bottom-center); pagination "1-7 of 2,384"; row click to /people/:id; + Add Person; Email People | light |
| /people/:id | Member 360 view | Header card (avatar, status, household, membership %), notes timeline, tags, contribution summary; actions + New note, Add tag; "< People" back link | light |
| /contributions | Giving ledger | Summary KPIs + batch list + ledger rows; + Add Gift opens modal | light |
| /tags | Tag management | Folder sidebar + tag card grid, counts per tag; + New Tag opens modal | light |
| /groups | Groups/ministries | Group cards: category chips, capacity bars, member avatar stacks; + New Group opens modal | light |
| /events | Events | Event cards; live event shows "Check-in LIVE" badge; "Open Kiosk Screen >" CTA opens kiosk; + Add Event opens modal | light |
| /follow-ups | Task kanban | 4-column kanban New/Assigned/Waiting/Done; cards with due chips (Today = accent), assignee avatars; + New Task opens modal | light |
| /forms | Forms | Active form list + live builder preview panel; + Create Form opens modal | light |
| /ops | Ops Center (wall display) | Service timeline with live node, welfare fund card, check-in heatmap, prayer wall, 5-KPI strip, member welfare ledger with Remind/Call opening overlays | DARK only: data-theme="dark", Electric Ink (lime #C6FF3D, violet #8B7BFF), Space Grotesk |

### Kiosk shell (tablet fullscreen, huge touch targets, NO top nav, different chrome)
| Route | Purpose | Key UI elements |
|---|---|---|
| /kiosk/checkin | Lobby check-in kiosk | Family cards; tap card to Check-In Success; auto-return after 15s |
| /kiosk/giving | Lobby giving kiosk | Amount presets, confirm, Payment Complete; auto-return 20s / tap anywhere / "again" link |

### Public (no admin chrome)
| Route | Purpose | Key UI elements |
|---|---|---|
| /give | Online Giving (public web) | Split hero (left message / right card form), fund presets, recurring toggle; give action goes to Payment Complete |

## 2. Modal inventory (11 modals; centered, scrim, close on Cancel/CTA/outside click)
| Modal | Opens from | Does |
|---|---|---|
| Add Person | /people (+ Add Person) | name/email/phone/household fields, tag chips, Save member |
| Add Contribution | /contributions (+ Add Gift) | member, amount, fund, date, method chips (Cash/MoMo/Cheque), auto receipt # |
| New Tag | /tags (+ New Tag) | name + 5 color dots |
| New Group | /groups (+ New Group) | name, category, meets, leader, capacity |
| New Event | /events (+ Add Event) | title, start/end, location, teams needed |
| New Follow-Up | /follow-ups (+ New Task) AND /people/:id (+ New note) | person, type chips (Call/Visit/Pray/Baptism prep), due, assignee |
| New Form | /forms (+ Create Form) | title, field rows, + Add field, publish |
| Message All | /people (Email People) | channel chips (SMS/Email/WhatsApp), subject, body with {first_name} merge, "Send to 2,384 members" gold CTA |
| Invite to Serve | /dashboard (Invite > on 4 serving-need slots) | slot header, member search, candidate rows |
| Remind Member (dark) | /ops welfare ledger "collect" row | send reminder; closes via ov-cancel / ov-send |
| Call Member (dark) | /ops welfare ledger "collect" row | log a call; closes via ov-cancel / ov-called |

## 3. Interaction spec summary - prototype_graph.json
Total: 129 interactions, 26 boards (screens + overlays), 4 flows (Admin App; Kiosk Check-In; Kiosk Giving; Online Giving Web). Acceptance bar = every interactions[] entry works.

Per source-screen grouping:
- Dashboard (14): Logo to /dashboard; nav to People/Tags/Groups/Events/Contributions/Follow-Ups/Forms (7); "View all 7 >" to /people; "Invite >" x4 open Invite to Serve overlay.
- People (17): Logo + nav Dashboard/Tags/Groups/Events/Contributions/Follow-Ups/Forms (8); + Add Person opens overlay; Email People opens Message All overlay; row x7 navigate to Person Profile.
- Person Profile (12): full nav x9 (Logo, Dashboard, People, Tags, Groups, Events, Contributions, Follow-Ups, Forms); "< People" back to /people; + New note opens New Follow-Up overlay.
- Contributions (9): nav x8; + Add Gift opens Add Contribution overlay.
- Tags (9): nav x8; + New Tag opens overlay.
- Groups (9): nav x8; + New Group opens overlay.
- Events (10): nav x8; + Add Event opens overlay; "Open Kiosk Screen >" has dest null in graph (per AGENTS.md = opens check-in kiosk).
- Follow-Ups (9): nav x8; + New Task opens New Follow-Up overlay.
- Forms (9): nav x8; + Create Form opens New Form overlay.
- Overlay closes (18): 9 admin overlays x 2 (ov-cancel, ov-cta both close).
- Check-In Kiosk (3): family card x3 navigate to Check-In Success.
- Check-In Success (1): after-delay 15000ms auto-return to Check-In Kiosk.
- Giving Kiosk (1): give navigates to Payment Complete.
- Online Giving (1): give navigates to Payment Complete.
- Payment Complete (3): whole-screen click returns to Giving Kiosk; after-delay 20000ms auto-return; "again" link returns to Giving Kiosk.
- Ops Center REMIX (2): "collect" x2 open Remind Member / Call Member overlays.
- Remind Member overlay (2): ov-cancel, ov-send close. Call Member overlay (2): ov-cancel, ov-called close.

### Backend-implying capabilities (implied by interactions/fields/screens)
1. Save member: Add Person modal creates person with contact fields, household, tags.
2. Record contribution/gift: member + amount + fund + date + method (Cash/MoMo/Cheque), auto receipt #; feeds ledger + batches.
3. Send message (Message All): SMS/Email/WhatsApp fan-out to 2,384 members with {first_name} merge (real messaging is v1 scope per root AGENTS.md).
4. Check-in: kiosk family card tap records attendance; feeds attendance bars + check-in heatmap on /ops.
5. Search and filter: /people filter toolbar (Members/Tags/Age/Joined/Status + Clear); global search pill; Invite-to-Serve member search.
6. Bulk actions: /people checkbox selection + bulk-action bar ("2 selected").
7. Kanban status transitions: follow-ups New/Assigned/Waiting/Done, assignees, due dates (drag implied by kanban even though not a graph interaction).
8. Serving rota / Invite to Serve: event teams needed, serve slots, invitations to candidates, coverage bar.
9. Capacity limits: group capacity bars.
10. Welfare pledged-vs-paid ledger: per-member ledger, mark paid, Remind (send reminder) / Call (log call) actions.
11. Giving recording: kiosk + public /give record gifts (presets, custom amount, recurring toggle flag); NO payment processing.
12. Tags CRUD + assignment everywhere (tag pills), tag folders, per-tag counts.
13. Groups CRUD + membership, leaders, meeting schedule.
14. Events CRUD + live-state ("Check-in LIVE") detection by start/end time.
15. Forms: create/publish, custom field definitions, live builder preview.
16. Notes timeline on person profile (add note entries).
17. Pagination over member data (2,384 members).
18. Ops live data: service timeline with live node, prayer wall, 5-KPI strip, check-in heatmap.

## 4. Product rules / vocabulary (AGENTS.md)
### Hard rules
1. Admin-only web app; members NEVER log in; no member dashboard / member giving screens inside the app.
2. Public/kiosk surfaces exist OUTSIDE the admin shell (no top nav, different chrome): Check-In kiosk, Giving kiosk, Online Giving.
3. Welfare contributions tracked PER MEMBER ACCOUNT (pledged vs paid ledger); Ops Center shows welfare fund + per-member ledger with Remind/Call; NO live public giving ticker in the admin app.
4. People are the center of the system: tags, groups, events, contributions, follow-ups, forms all hang off person records.

### Naming vocabulary (use these terms)
Members (not "people records"), Follow-Ups/Tasks, Welfare Contribution (per-member), Message All (not email blast), Invite to Serve, Serve rota, Ledger, Coverage bar. Handoff says keep wordmark "Logo" until brand ships; root AGENTS.md overrides to "Logos".

### State models
- Welfare contribution: pledged vs paid (ledger states).
- Follow-up statuses: New / Assigned / Waiting / Done.
- Event live state ("Check-in LIVE" badge).
- Form states: active / published.

### Data model hints
- Person/member: name, subline, email, phone, avatar, status, household, membership %, last seen, tags, notes, contribution summary, group membership.
- Tag: name, color (choose from 5 dots), folder, member count. Household: grouping entity shown on person profile.
- Group: name, category, meets, leader, capacity, members.
- Event: title, start/end, location, teams needed, live badge.
- Contribution: member, amount, fund, date, method (Cash/MoMo/Cheque), receipt # (auto), batch.
- Follow-up: person, type (Call/Visit/Pray/Baptism prep), due date, assignee, status.
- Form: title, ordered field list, published state. Message: channel (SMS/Email/WhatsApp), subject, body with {first_name} merge.
- Serving slots/rota per event; check-in records per family/person. Assemblies are not explicitly named in the handoff (households + groups are the grouping concepts) - open question for PRD.

### Acceptance test definition
The app is correct when: every interactions[] entry in prototype_graph.json works (nav everywhere, each action button opens its modal, modals close, kiosk timers auto-return); the pixel appearance of each route matches its PNG within reasonable fidelity; /ops renders dark and everything else light.

## 5. Constraints / edge cases
- Kiosk auto-return timers: check-in success 15s; payment complete 20s OR tap anywhere OR "again" link. Kiosk flow must never dead-end; huge touch targets; tablet fullscreen.
- /ops is the only dark route even after an app-wide dark mode later lands; Space Grotesk there only, Sora elsewhere (32/700 xl heading, 24/700 lg, 20/600 md, 16/400 body, 14/400 body-sm, 12/600 uppercase label, 28/700 big numbers).
- Money/figures: tabular-nums, currency prefix with thin space (GH&#8353; per root AGENTS.md override; handoff says "$ "); accent color for money numbers in KPI cards.
- "Open Kiosk Screen >" on /events has dest null in the graph; PRD must define behavior: opens /kiosk/checkin (per AGENTS.md "CTA opens kiosk").
- /give is public/unauthenticated; recurring giving is a recorded intent/flag only (no payment processing in v1).
- No offline tolerance is mentioned anywhere in the handoff (kiosks assumed online) - flag as open question.
- Empty states are not specified in the handoff - flag for PRD.
- Modals must close on three paths: Cancel, CTA, and outside (scrim) click.
- Scale hints: 2,384 members, "1-7 of 2,384" pagination; list performance / server-side pagination matters.
- Roles/permissions: only a single admin role is implied (admin-only rule, avatar circle in nav); no RBAC specified - open question.
- Validation hints: receipt # auto-generated; capacity is numeric; due dates ("Today = accent" chip); membership % on profile.
- Not specified (PRD open questions): offline/failure states, duplicate-member handling, Message All delivery guarantees.
