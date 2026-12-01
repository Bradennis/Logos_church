# Addendum: Logos ChM v1 PRD — Supporting Depth

Depth that earned its place but doesn't fit the PRD's requirements shape. Downstream (architecture, UX, epics) may consume directly. Nothing here is an override; the memlog is the audit trail.

## Build sequencing (from brief addendum, retained)

Mock-first: pixel-perfect UI against `design-handoff/` with mock data, then real backend wired feature-by-feature. The deferred surfaces (kiosks, /give) keep their handoff designs; when they return in a later version they follow the same sequence.

## Market timing (why now, per brief)

A 2025–26 cohort of Ghana-built church tools (Churchy, FlockSuite, EcclesiaSync…) is racing both the GH₵/MoMo fit (now table stakes) and gestures at regional/denominational oversight. The five-level governance model (HQ→region→district→zone→assembly) remains unclaimed by incumbents but won't stay unclaimed. This doesn't change v1 requirements — it argues against gold-plating and for shipping the register + ledger + attendance core first.

## Feedback loop

The customer is the developer's own assembly — "feedback is a corridor conversation." Keep it: findings land as memlog entries, changes go through the PRD, the frozen design stays frozen until a version reopens it. The corridor is the fastest research tool available; it is not a substitute for the logged-decision discipline.

## Messaging rail operational detail (beyond PRD FRs)

- WhatsApp Business app: broadcast lists ≤256; delivery only to recipients who saved the church's number; quality/ban norms make spam-adjacent content risky even on the free app. The "save our number" campaign (OQ-13) is the only lever; expect months, not weeks.
- Handoff rail labor estimate: ~2 staff-hours per full-church send (batch execution + marking sent); time on first real broadcast, then correct the PRD assumption.
- If/when Cloud API is adopted (future version): Ghana "Rest of Africa" rates — Marketing $0.0225, Utility $0.0040/delivered (Oct 2026 card — re-verify); business verification + messaging-limit upgrade required before >250 recipients/day. See `research-messaging-ghana.md` for full economics.

## Undesigned-surface designs (CG-5 list)

1. Attendance Roll (§4.6) — household rows, running count, walk-in quick-add; drawn in handoff style; Ama reviews on the real flow.
2. Visitor intake entry (§4.8) — form-field-driven entry screen; Efua reviews.
3. Light-theme Remind/Call variants (FR-31) — port of the dark overlays to the /contributions ledger.
4. Audit view (FR-32) — per-contribution who/when/before→after list.

## Rejected/deferred alternatives on record

- Check-in/Giving kiosks and public /give: deferred (owner, 2026-11-21) — designs retained in handoff; Attendance Record and Contribution carry capture-source fields so deferred capture needs no migration.
- Clocking/biometric attendance: later version; same Attendance Record model.
- Meta Cloud API for WhatsApp in v1: rejected on cost + free-first policy (memlog).
- Twilio-class SMS: rejected, ~100× local aggregator price.
- ≤10-minute attendance-roll success target: replaced — arithmetic fiction at 2,400 members/300+ households.
