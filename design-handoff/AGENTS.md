# ChMS Design Handoff — Build Spec for Coding Agents

You are implementing a **church membership & administration system (ChMS)**. A complete, clickable
design prototype exists. This folder is the ground truth: **tokens.css / tokens.json** (exact colors &
type), **screens/** (1:1 PNG of every screen at 1440px, kiosks at their own sizes),
**prototype_graph.json** (every screen, every click interaction), **flow-map.html** (visual flow map).

Read `prototype_graph.json` first: `boards[]` = screens/overlays with their PNG in `screens/`,
`interactions[]` = trigger → action (navigate-to / open-overlay / close-overlay / after-delay).
Build the app so that behavior matches those interactions.

## Product rules (do not violate)

1. **The web app is ADMIN-ONLY.** Members never log in. There are no member dashboard / member giving screens inside the app.
2. Public/kiosk surfaces exist **outside** the admin shell (no top nav, different chrome):
   Check-In kiosk (lobby tablet), Giving kiosk (lobby tablet), Online Giving (public web page).
3. **Welfare contributions** are tracked **per member account** (pledged vs paid ledger).
   The admin Ops Center shows a welfare fund + per-member ledger with Remind / Call actions.
   There is **no live public giving ticker** in the admin app.
4. People are the center of the system: everything (tags, groups, events, contributions, follow-ups, forms) hangs off person records.

## Routes to build

| Route | Screen PNG | Notes |
|---|---|---|
| `/dashboard` | screen-dashboard.png | KPI cards, giving trend chart, attendance bars, follow-ups list, upcoming, serving needs. Greeting header with date line. |
| `/people` | screen-people.png | Table: checkbox, avatar, name+subline, tag pills, last seen. Filter toolbar (Members/Tags/Age/Joined/Status + Clear), bulk-action bar appears on selection ("2 selected" pill bottom-center), pagination "1–7 of 2,384". Row click → person profile. |
| `/people/:id` | screen-person-profile.png | Header card (avatar, status, household, membership %), notes timeline, tags, contribution summary. Actions: + New note, Add tag. |
| `/contributions` | screen-contributions.png | Summary KPIs + batch list + ledger rows. + Add Gift opens modal. |
| `/tags` | screen-tags.png | Folder sidebar + tag card grid, counts per tag. + New Tag opens modal. |
| `/groups` | screen-groups.png | Group cards with category chips, capacity bars, member avatar stacks. + New Group opens modal. |
| `/events` | screen-events.png | Event cards; live event shows "Check-in LIVE" badge; CTA opens kiosk. + Add Event opens modal. |
| `/follow-ups` | screen-follow-ups.png | 4-column kanban: New / Assigned / Waiting / Done, cards with due chips (Today = accent), assignee avatars. + New Task opens modal. |
| `/forms` | screen-forms.png | Active form list + live builder preview panel. + Create Form opens modal. |
| `/ops` (dark) | screen-ops-center-remix.png | **Dark theme (data-theme="dark")**, wall-display density: service timeline with live node, welfare fund card, check-in heatmap, prayer wall, 5-KPI strip, member welfare ledger with Remind/Call → overlays. |
| `/kiosk/checkin` | screen-check-in-kiosk.png, screen-check-in-success.png | Tablet fullscreen, huge touch targets. Family card → success → auto-return after 15s. |
| `/kiosk/giving` | screen-giving-kiosk.png, screen-payment-complete.png | Amount presets → confirm → complete → auto-return 20s / tap anywhere. |
| `/give` (public) | screen-online-giving.png | Split hero (left message / right card form), fund presets, recurring toggle. |

## Modals (open-overlay, centered, scrim, close on Cancel/CTA/outside click)

- **Add Person** — overlay-add-person.png: name/email/phone/household fields, tag chips, Save member.
- **Add Contribution** — overlay-add-contribution.png: member, amount, fund, date, method chips (Cash/MoMo/Cheque), auto receipt #.
- **New Tag** — overlay-new-tag.png: name + 5 color dots.
- **New Group** — overlay-new-group.png: name, category, meets, leader, capacity.
- **New Event** — overlay-new-event.png: title, start/end, location, teams needed.
- **New Follow-Up** — overlay-new-follow-up.png: person, type chips (Call/Visit/Pray/Baptism prep), due, assignee.
- **New Form** — overlay-new-form.png: title, field rows, + Add field, publish.
- **Message All** — overlay-message-all.png: channel chips (SMS/Email/WhatsApp), subject, body with {first_name} merge, "Send to 2,384 members" gold CTA.
- **Invite to Serve** — overlay-invite-to-serve.png: slot header, member search, candidate rows.
- **Remind Member / Call Member** — overlay-remind-member.png / overlay-call-member.png (dark, used in Ops).

## Global shell

- Top nav 64px `--color-indigo-900`: wordmark **left** (currently "Logo" placeholder), 8 items, active = white text + 4px gold underline; right: search pill (`#322C6B` field) + 40px avatar circle.
- Content max-width 1440px on `--color-page`; cards `--color-card` (crystal #F0F6FC), radius 12, 1px `--color-line` border.
- Buttons: primary = indigo-700 fill / white text; **key positive CTA = gold #D9A22B with dark ink text**; secondary = card fill + line border; danger text = danger.
- Tables: alternating page/card rows; header row on frost-200; tag pills are the dominant badge type.
- KPI card pattern: 12px/600 uppercase letterspaced frost label → 28px/700 number (accent for money) → 13px delta line (success/warning/danger).

## Themes

- **Light "Midnight Frost" (default)** — tokens.css `:root`. Indigo chrome, crystal cards on frost page.
- **Dark "Electric Ink"** — tokens.css `[data-theme="dark"]`. Near-black surfaces, **lime #C6FF3D** + **violet #8B7BFF** accents, Space Grotesk. Used by `/ops` now; will become the app-wide dark mode.

## Typography (Google Fonts)

- **Sora** — entire light app. Scale: 32/700 xl heading, 24/700 lg, 20/600 md, 16/400 body, 14/400 body-sm, 12/600 uppercase label, 28/700 big numbers.
- **Space Grotesk** — dark Ops surfaces only.
- Money/figures: tabular-nums, prefix `$ ` with thin space.

## Naming vocabulary (ours, not the original's)

Members (not "people records"), Follow-Ups/Tasks, Welfare Contribution (per-member),
Message All (not email blast), Invite to Serve, Serve rota, Ledger, Coverage bar.
Keep the visible wordmark as **"Logo"** until the brand name ships.

## Acceptance test

The app is correct when: every `interactions[]` entry in prototype_graph.json works (nav everywhere,
each action button opens its modal, modals close, kiosk timers auto-return), the pixel appearance of
each route matches its PNG within reasonable fidelity, `/ops` renders dark and everything else light.
