---
title: "Product Brief: Logos ChM"
status: approved
created: 2026-11-20
updated: 2026-11-21
---

# Product Brief: Logos ChM

## Executive Summary

Logos ChM is a church membership and administration system (ChM = church management) for one local assembly of a Ghanaian church — and the first working instance of what the whole denomination could one day run on.

Today the assembly runs on paper: registers for membership, notebooks for welfare pledges, sheets passed on Sunday that someone types up later or never. Records are slow to find, impossible to search, easy to lose, and invisible until someone needs them. Logos ChM replaces the paper with a single system of record, in Ghana cedis: every member, household, tag, group, event, contribution, follow-up and form in one place, centered on the person record — plus the two surfaces where paper actually touches Sunday: a check-in kiosk at the door and a giving kiosk in the lobby, and a public page where giving can be declared from anywhere.

The system is deliberately **staff-only**: pastors and admin create and manage everything; members never need accounts or passwords. It ships with a complete, approved visual design already in hand, so what the church sees is exactly what was signed off. And unlike every subscription product on the Ghanaian market, the church **owns the software and its data outright** — no per-member fees, no vendor holding the registers hostage.

One local assembly is the customer for version 1. The denomination's national → regional → district → zonal → assembly structure is designed into the data model from day one, so if the wider church ever adopts it, the system grows upward instead of being rebuilt.

## The Problem

- **The register is the database, and it lives in a drawer.** Finding a member's history means leafing; a lost notebook is a lost record. New visitors who fill a card today may never appear in any system.
- **Welfare giving is tracked by hand, per member, pledged vs paid** — the ledger everyone relies on for reminders is the one most likely to be wrong, and reconciliation happens (if at all) long after Sunday.
- **Follow-up runs on memory.** A visitor's card, a member's care request, a baptism-in-progress: without a shared task list, they live in one person's head and die there.
- **Sunday operations are paper every week**: attendance counted by eye, serving rota by phone calls, giving tallied on tissue paper.
- **Commercial alternatives don't fit.** Pricing scales with church size while the service stays opaque or foreign: Asoriba goes quote-only above 50 members; ChurchPlus publishes tiers in Nigerian naira (up to ₦15,000/mo for 2,000 members); US tools bill USD on cards with no Mobile Money anywhere in the picture. None of them understand a denomination with regional, district and zonal tiers above the local church — they stop at two-level branch management. And all of them hold the church's own records on someone else's platform.

## The Solution

An admin web app plus three public/special-purpose surfaces, all matching an approved design exactly:

- **Dashboard** — the day at a glance: giving trend, attendance, open follow-ups, upcoming services, serving needs.
- **People** — the center of the system. Members, visitors and households with tags, notes, attendance history, contribution summary; search, filters, bulk actions.
- **Tags, Groups, Events, Follow-Ups, Forms** — everything hangs off the person record: ministries and small groups with capacity and rosters, events with serving rotas, a kanban of care and follow-up tasks, forms that feed people straight into the register.
- **Contributions** — gift batches and the per-member welfare ledger (pledged vs paid) with Remind/Call actions.
- **Ops Center** — a dark, wall-display view for live services: order-of-service timeline, who's checked in, welfare ledger updates as they land.
- **Check-in kiosk** (lobby tablet, huge touch targets) and **Giving kiosk** — Sunday paper, deleted. Public **/give** page — visitors and members declare gifts from home; staff reconcile against bank and Mobile Money statements.
- **Messaging** — one broadcast to a filtered group by SMS, WhatsApp and email; per-member reminders from the ledger and follow-up list.

Staff are the only users. Training is a day, not a course.

## What Makes This Different

- **Ownership, honestly stated.** The church owns the code and the database. No per-member subscription; running costs are hosting and message credits, not a vendor's pricing page. (Not zero-dependency: the app runs on standard cloud hosting — but the data exports and the code belong to the church.)
- **Built for this denomination's shape.** Every record belongs to an assembly, and assemblies sit inside the real governance hierarchy — national to region to district to zone. No established product models this; a wave of new Ghanaian tools is starting to gesture at regional oversight, so this window is real but won't stay open forever.
- **Staff-only by conviction.** Competitors sell apps to members and price by membership size. This charges for nothing per head: members interact through kiosks, cards and forms; staff do the rest.
- **A finished design already exists.** A complete, reviewed visual system — screens, interactions, two themes — means no design drift and a hard acceptance bar: the built app must match it.
- **Built at the speed of one committed developer who knows the customer.** The customer is the developer's own assembly; feedback is a corridor conversation.

## Who This Serves

- **Primary: pastoral and admin staff** (a handful of users, mixed comfort with technology, training provided). Success for them: the answer to "when did family X join, and what do we owe them on welfare?" in under ten seconds.
- **Secondary, indirect: the congregation** — through faster check-in, accurate welfare reminders that stop being awkward, and message broadcasts that actually reach them on their channels (SMS/WhatsApp).

## Success Criteria

- **Paper retreats.** Within one quarter of rollout: Sunday attendance comes from the kiosk, welfare from the ledger, new members from a form — and the staff would not go back. (The testimony test, made checkable.)
- **The register answers.** Any staff member finds a person's full picture — tags, groups, attendance, giving, notes — in seconds, and the member roster is current within a week of reality.
- **Nothing falls through.** Every new visitor appears as a follow-up within 48 hours of their first service.
- **The ledger is trusted.** Welfare reminders come from the system, not memory, and members don't dispute them.
- **Costs stay church-shaped.** Monthly running cost (hosting + messaging) fits a small line in the assembly budget.

## Scope

**In (v1):** all 13 designed routes and 11 modals as per the frozen design — People/Tags/Groups/Events/Follow-Ups/Forms/Contributions/People-profile/Dashboard/Ops Center, two kiosks, public /give; real SMS/WhatsApp/Email messaging; pledge-and-reconcile giving (records declarations; staff mark paid against bank/MoMo statements); assembly-stamped data model.

**Out (explicitly):** payment gateway processing; general church finances (offerings/proceeds, expenditures, budgets — Phase 2, needs new design); member logins and member apps; multi-assembly live operation and roll-up reporting; mobile apps.

## Vision

If v1 sticks, the obvious next acts are: **Finance** — budgets, offerings, expenditures and reports on the same ledger bones; **multi-assembly** — neighbouring assemblies on their own instance, then the district and region above them seeing roll-ups, which turns a local tool into denominational infrastructure; and **live operations** — deeper Ops Center integrations on service days. The north star: the day a regional pastor asks for a report, and it takes ten seconds instead of ten phone calls.
