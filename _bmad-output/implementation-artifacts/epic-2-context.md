# Epic 2 Context: The People Register

<!-- Compiled from planning artifacts. Edit freely. Regenerate with compile-epic-context if planning docs change. -->

## Goal

Make the member register the center of the system: staff can add, find, filter, bulk-act on, and fully understand every person — including households, statuses, and tags. Every person write from this epic onward is audited and Assembly-scoped, so the paper register starts retiring on day one and later epics (attendance, follow-ups, money, messaging) hang off a trustworthy person record.

## Stories

- Story 2.1: Add Person and the Member directory
- Story 2.2: Households
- Story 2.3: Tag folders, tag management and assignment from Add Person
- Story 2.4: Filters, search pill and result counts
- Story 2.5: Member profile — person 360
- Story 2.6: Notes timeline
- Story 2.7: Statuses and membership progress
- Story 2.8: Bulk selection bar and apply-Tag

## Requirements & Constraints

- Person records: name required; email/phone optional but format-validated when present; an exact phone/email match against an existing Member must surface a warn-not-block duplicate step — saving anyway is allowed.
- Directory: server-side pagination everywhere with a visible result range ("1–7 of 2,384"); responsive at 5,000 Members — member operations (search, filter, page) ≤500ms, page render under 2s cold.
- Search: substring match on name/household/phone only — no fuzzy matching in v1 — reachable from the shell search pill on any admin route, landing on `/people` filtered; the URL must be deep-linkable (later epics link into it).
- Filters stack and intersect (Members/Tags/Age/Joined/Status) with a Clear action restoring the full list and a live result count.
- Households: at most one per Member; assignable from Add Person and the profile; moves are audited; the model must be ready for the attendance roll to tick one household row per home.
- Statuses: Visitor / Member / departed-inactive are required and filterable; intake and Add Person default to Visitor; changing status is audited. Membership % renders from a configurable, Tags-backed stage checklist (exact formula deferred).
- Tags: exactly five handoff colors, one required at creation; Tag Folders organize them; counts are live; deleting warns with the affected member count before removing pills everywhere; assignment works from Add Person, profile, and bulk — pills and counts update instantly.
- Notes: timestamped, attributed (author name + time), newest-first, append-only in v1 — no edit or delete affordance; storage must support a system actor today (later system flows write visibly system-styled notes).
- Bulk actions: checkbox selection with an affected-count preview before executing; apply Tag is the live action in this epic; Add to Group, Create Follow-Ups, and Message All appear as disabled-with-tooltip slots only (no dead buttons).
- Bulk "Message All" entry point deliberately lands in Epic 7; the other three bulk buttons fill in via Epics 3, 4, 7.

## Technical Decisions

- All writes go through the audited mutation path (`core/audit.mutate()`): domain change + audit row commit in one MongoDB transaction; every person-related schema carries `assemblyId` (required, first field of compound indexes); repositories take an `AssemblyContext`, never raw filters.
- Feature-sliced structure: `features/people` owns the person aggregate, households, and notes — including the `logCall` port implementation; `features/tags` owns tags. Features never import each other; cross-feature needs go through `core/` domain types or ports. Other features reference `MemberId`, never Person internals.
- Shared Zod schemas per feature; `ActionResult<T>` return shape with an ErrorCode enum including `CONFLICT_DUPLICATE` (used by the duplicate warning step).
- ObjectId ids are stringified at boundaries; timestamps persisted UTC.
- Money/time/domain primitives from Epic 1 are used as-is; this epic adds no new core primitives.

## UX & Interaction Patterns

- All modals use one primitive: centered overlay + scrim, closing on Cancel, the primary CTA, or outside click. Add Person, New Tag, and any follow-up modals share it.
- Directory row pattern per handoff: avatar, name + subline (household disambiguates same-surname members), tag pills as the dominant badge, last seen (shows "—" until attendance data exists — render "nothing recorded yet" honestly rather than faking).
- Profile header card: avatar, status, household, membership %, Tags, Groups (section present but empty until Epic 3 populates it); "< People" restores prior filters and page.
- Bulk bar: bottom-center "N selected" pill per handoff table pattern.
- Token-only styling from the frozen design handoff; light theme; hex literals outside `globals.css` fail lint. Design fidelity acceptance (token-exact, interaction-complete) gates release.

## Cross-Story Dependencies

- Epic 1 must be complete: scaffold, auth shell, theming, `mutate()` audit path, Assembly scope, and shared primitives are all assumed.
- Story 2.2's household model has no reverse dependency on Epic 5's roll, but Story 5.2 consumes it — keep household grouping clean.
- Story 2.3's tag assignment is reused by 2.5 (profile Add tag) and 2.8 (bulk apply Tag); 2.7's membership % is Tags-backed, so it depends on 2.3.
- 2.5's Groups and contribution/attendance sections render as honest empty states; exactness arrives in Epics 3, 5, 6 — don't build forward dependencies in reverse.
- Story 2.4's deep-linkable `/people?q=` is consumed by the dashboard in Epic 8.
- Notes storage must support a system actor now; the `logCall` port (Epic 7) and walk-in notes (Epic 5) write through it later.