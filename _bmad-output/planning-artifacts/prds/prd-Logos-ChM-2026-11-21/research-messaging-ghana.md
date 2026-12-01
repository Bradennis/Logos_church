# Research Digest — Messaging & Compliance, Ghana (Nov 2026)

Web-research digest run during PRD Discovery (subagent, two topics: messaging rails + data protection). Costs dated as of run; re-verify before quoting externally. Superseded in part by owner override (free-first, no paid APIs in v1) — retained as the economic rationale for CG-2 and the launch calendar items in OQ-9.

## 1. Ghana SMS aggregators (all REST APIs, delivery webhooks, MTN/Telecel/AT coverage)
- Hubtel: per-network ₵0.0151 (AT) / ₵0.0201 (MTN) / ₵0.0303 (Telecel); PAYG ₵0.03; bundles from ₵10/380 msgs — https://hubtel.com/consumer/sms , https://www.sailup.io/blog/sms-api-ghana-comparison
- Arkesel: ₵0.0219–0.031/SMS by tier; cheapest tier expires in 3 months; MoMo top-up; sandbox; sender-ID registration in-account (approval time "varies", cost unverified) — https://arkesel.com/pricing
- Others: Sailup ₵0.02 flat (no expiry); EaziSMSPro ₵0.026–0.034; BMS/mNotify ₵0.027–0.035; eSMS Africa ₵0.065–0.09 (premium). Webxty/mBizz: no current pricing found — unverified, likely stagnant.
- Twilio-for-Ghana is a trap: $0.3741/segment (~₵5+) vs ~₵0.03 local — https://www.twilio.com/en-us/sms/pricing/gh
- Sender IDs: ≤11 chars, one-way (no replies), pre-registration mandatory for MTN on all providers (Twilio quotes 2–3 wks provisioning; local provider fees unpublished — unverified) — https://www.twilio.com/en-us/guidelines/gh/sms
- Shortcodes: not supported in Ghana per Twilio; Arkesel sells dedicated short codes only for reply flows. Assume sender-ID-only for v1.

## 2. WhatsApp Business Cloud API (Ghana) — NOT used in v1 (owner override); economics retained for future rail-swap decisions
- Per-message pricing since 1 Jul 2025; Ghana billed at "Rest of Africa": Marketing $0.0225, Utility/Auth/Service $0.0040 per delivered message (Meta card eff. 1 Oct 2026; third-party mirror — verify on Meta rate card) — https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing , https://wsmartsender.com/whatsapp-api-pricing/ghana
- 1,500-contact marketing broadcast ≈ $33.75 (~₵470–490); same via SMS ≈ ₵34–45. SMS ~10× cheaper per broadcast.
- 24-hour window; approved templates outside it; utility templates that read promotional get re-billed as marketing.
- Ban risk: quality rating from blocks/reports; red templates paused/disabled; new numbers ~250 unique recipients/24h; >250 needs business verification + limit upgrade — https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-pausing
- Opt-in per recipient mandatory (Meta policy + Act 843 direct-marketing consent).
- Reach: WhatsApp ≈92–98% of Ghana's 26.3M internet users, but ~75% of adults online at all → SMS remains the universal floor — https://datareportal.com/reports/digital-2026-ghana
- Note for free-rail rail (WhatsApp Business app): manual broadcast lists cap ~256 recipients and require recipients to have the church's number saved in their contacts (standard app behavior; verify at design/build of the handoff rail).

## 3. Data protection — Act 843 (not 842)
- Registration with the Data Protection Commission mandatory for any data controller processing personal data (Act 843 §27); churches explicitly not exempt — https://dpc.gov.gh/registration , https://iipgh.org/what-does-data-protection-mean-to-the-church
- Fees (L.I. 2512, 2025): Small ₵156 / Medium ₵1,170 / Large ₵2,340, renewed every 2 years — https://dpc.gov.gh/wp-content/uploads/2026/02/DPC-NEW-FEES.pdf
- Tier trap: "Large" criterion includes ≥250 members, which a 1,500-member assembly literally meets; intended criterion is staff/turnover. Expect Small/Medium — unverified; budget ≤₵2,340 and ask DPC via app.dpc.gov.gh.
- Also required: published privacy policy, appointed/trained data protection supervisor, declare foreign processing (Vercel/AWS US regions count), opt-in consent records for marketing, biennial renewal.

## 4. Email
- No Ghana-specific deliverability failures found (unverified absence). Gmail/Yahoo since 2024 require SPF+DKIM (bulk senders also DMARC) — easy via Resend/Postmark/SES with verified subdomain. SES ~$0.10/1,000; Resend free tier 3k/mo fits. Local option Sankofa (~₵5/1,000, MoMo billing) early-stage. Keep transactional on its own subdomain.

## Implications folded into the PRD
1. NFRs/FRs: Delivery Rail abstraction (FR-34); consent flags + audit (FR-36, CG-3); per-send throttling on API rails (FR-34 NFR).
2. Launch checklist (OQ-9, CG-1): sender-ID registration ≥3 weeks pre-launch (if paid SMS rail); DPC registration + privacy policy + supervisor before live member data.
3. Cost ceiling (CG-2): ≤₵400/mo messaging envelope; Twilio-class ruled out; Cloud API deferred.
