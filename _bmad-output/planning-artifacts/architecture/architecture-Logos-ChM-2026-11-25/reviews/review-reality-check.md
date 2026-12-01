# Reality Check — ARCHITECTURE-SPINE.md

- **Reviewed:** `../ARCHITECTURE-SPINE.md` (created/updated 2026-11-25)
- **Reviewed:** 2026-12-01, against live npm registry, vendor docs, and web sources
- **Verdict:** Structurally sound and remarkably current — every version pin resolves to a real, recent release, and most Next 16 / Tailwind v4 / Vercel claims verify. Two factual errors must be fixed (AD-7's M0-transactions claim; AD-9's "Argon2 default"), one policy question (church on Vercel Hobby) must be answered before launch, and a handful of minor staleness notes apply.

Legend: **CONFIRMED** = matches Dec-2026 reality · **STALE** = was true, now changed/partially true · **WRONG** = contradicted by primary sources · **UNVERIFIABLE** = cannot be settled from public sources (→ question).

---

## 1. Stack table pins

Checked via the npm registry on 2026-12-01 (`npm view <pkg> version`).

| Claim | Verdict | Reality | Source |
| --- | --- | --- | --- |
| Next.js 16.4.x | CONFIRMED | latest = **16.4.6** | https://registry.npmjs.org/next/latest |
| React 19.3.x | CONFIRMED | latest = **19.3.1** | https://registry.npmjs.org/react/latest |
| TypeScript 7.0.x | CONFIRMED | latest = **7.0.2** | https://registry.npmjs.org/typescript/latest |
| `@typescript/typescript6` is the right alias for the eslint Compiler-API shim | CONFIRMED | TS 7.0 ships **no programmatic JS API**; typescript-eslint must run on the TS 6 API via the official compat package. Documented split: `"typescript": "npm:@typescript/typescript6@^6.0.2"` + `"@typescript/native": "npm:typescript@^7.0.2"`. `@typescript/typescript6` latest = **6.0.2**. Caveat: 7.0 support in typescript-eslint is tracked (issue #10940) for **7.1**; the alias is the supported pattern today. | Announcing TypeScript 7.0 ("Running Side-by-Side with TypeScript 6.0"), cited in https://devblogs.dewiride.com/blog/fixed-typescript-eslint-does-not-support-ts-7-0, https://loke.dev/writing/typescript-7-typescript-eslint-side-by-side, https://blog.openreplay.com/upgrade-typescript-7 |
| Tailwind CSS 4.3.x | CONFIRMED | latest = **4.3.5** | https://registry.npmjs.org/tailwindcss/latest |
| Mongoose 9.13.x | CONFIRMED | latest = **9.13.1** | https://registry.npmjs.org/mongoose/latest |
| better-auth 1.7.x with working MongoDB adapter | CONFIRMED (with naming nit) | better-auth latest = **1.7.29**. Official MongoDB adapter exists and is actively published as **`@better-auth/mongo-adapter`** (latest 1.7.x; e.g. 1.7.5/1.7.27). Adapter is documented as working, incl. transactional mode when a `MongoClient` is passed. Nit: the spine says "MongoDB adapter" generically — at build time use package `@better-auth/mongo-adapter` (there is no `@better-auth/mongodb`). | https://better-auth.com/docs/adapters/mongo, https://www.npmjs.com/package/@better-auth/mongo-adapter |
| Zod 4.6.x | CONFIRMED | latest = **4.6.7** | https://registry.npmjs.org/zod/latest |
| Recharts 3.11.x | CONFIRMED | latest = **3.11.3** | https://registry.npmjs.org/recharts/latest |
| dnd-kit `core` + `sortable`, frozen pin 6.3.1 | CONFIRMED, imprecise | `@dnd-kit/core@6.3.1` is the latest and installs fine. But **`@dnd-kit/sortable` versions independently** (latest 10.0.0) — a single "6.3.1" pin only covers `core`. Record two pins. | https://registry.npmjs.org/@dnd-kit%2Fcore/latest, https://registry.npmjs.org/@dnd-kit%2Fsortable/latest |
| Vitest 5.1.x | CONFIRMED | latest = **5.1.2** | https://registry.npmjs.org/vitest/latest |
| Playwright 1.65.x | CONFIRMED | `@playwright/test` latest = **1.65.1** | https://registry.npmjs.org/@playwright%2Ftest/latest |
| Node LTS 24 | STALE (low) | Node 24 moved **Active LTS → Maintenance LTS on 2026-10-20**; **Node 26 became Active LTS on 2026-10-28**. Node 24 is still a supported LTS line (security fixes to 2028-04-30), so the pin is safe, but "Node LTS" now points at 26; a fresh build should consider 26. | nodejs/Release schedule, summarized in https://safeguard.sh/resources/blog/nodejs-24-maintenance-nodejs-26-lts-october-2026, https://www.riteshgiri.dev/blog/nodejs-24-leaves-active-lts |

## 2. Next.js 16 claims (AD-3, AD-10, Stack)

| Claim | Verdict | Reality | Source |
| --- | --- | --- | --- |
| `proxy.ts` replaces `middleware.ts` | CONFIRMED | Next 16 renames the file to `proxy.ts` (Node.js runtime only); `middleware.ts` is deprecated (still runs with a deprecation warning; kept for edge-runtime cases). The spine's file name and usage are correct. | https://nextjs.org/docs/app/guides/upgrading/version-16 (upgrade guide), https://makerkit.dev/blog/changelog/nextjs-16, https://shubhra.dev/tutorials/nextjs-16-cache-components |
| Cache Components / `'use cache'` is the **default for new apps** | WRONG (as phrased in the task; spine's own wording stands) | Cache Components **stabilized in 16.0** but is **opt-in**: set `cacheComponents: true` (+ `partialPrefetching: true`) in `next.config.ts`. Docs: "Both features will be enabled everywhere in the next major release" — i.e., not yet default in 16.x. The spine's AD-10 phrasing ("adopted from day 1") is fine; anything claiming it is on by default is wrong. | https://nextjs.org/docs/app/api-reference/config/next-config-js/cacheComponents |
| `revalidateTag` requires a second (`cacheLife` profile) arg | CONFIRMED | Single-arg `revalidateTag(tag)` is a TypeScript error in Next 16; a profile like `'max'`/`'hours'` is required. The spine's `revalidateTag(tag, 'hours')` signature is correct. | https://nextjs.org/docs/app/guides/upgrading/version-16, https://mameara.com/nextjs-16-cache-components-2026, https://moayyadfaris.com/guides/nextjs-16-breaking-changes-migration-guide |
| `updateTag()` exists (read-your-writes in Server Actions) | CONFIRMED | New 16.x caching API alongside `refresh()`; recommended exactly for the spine's Server-Action use. | https://makerkit.dev/blog/changelog/nextjs-16, https://mameara.com/nextjs-16-cache-components-2026 |
| Turbopack default | CONFIRMED | Stable and default for `dev` and `build` in Next 16; fails if a webpack config is present unless `--webpack`. | https://makerkit.dev/blog/changelog/nextjs-16, https://moayyadfaris.com/guides/nextjs-16-breaking-changes-migration-guide |

## 3. AD-7 — Atlas M0 and transactions — **HIGH**

| Claim | Verdict | Reality | Source |
| --- | --- | --- | --- |
| "Atlas M0 does **not** support multi-document transactions" | **WRONG (HIGH)** | Current Atlas docs for Free clusters (M0) list **no transaction limitation**, and state **replication factor is fixed at 3 Nodes** — M0 *is* a 3-node replica set. The MongoDB manual states multi-document transactions are available in replica sets in all supported versions, with no Atlas-tier exclusion; the Free-cluster unsupported-commands list does not include `startTransaction`/`commitTransaction`. MongoDB staff on the official forum: "Yes you can definitely use transactions on an M0 free tier cluster." The spine's own sentence is self-contradictory: transactions exist "on a 3-node replica set — Atlas M0 does not" while M0 is exactly that. | https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/ ("Replication Factor is set to 3 Nodes"); https://www.mongodb.com/docs/manual/core/transactions/; https://www.mongodb.com/docs/atlas/unsupported-commands/; https://www.mongodb.com/community/forums/t/is-there-any-way-to-use-transactions-with-m0-sandbox/7847 |
| Impact on the design rule | Note | The **rule** (single-document atomicity by design; ordered writes + idempotency keys for multi-doc) remains defensible on other grounds — M0's 100 ops/s budget makes transactions costly, and it is the safer default — but the **stated justification is factually false** and will confuse whoever implements `mutate()`. **Fix AD-7:** state that M0 (3-node replica set) *does* support transactions, and that the spine still chooses single-document atomicity for ops-budget and simplicity reasons; multi-doc money flows may use a transaction on M0 if that's simpler than idempotency keys. Also note: better-auth's mongo adapter *uses transactions by default on replica sets* — M0 must support them or AD-9 itself would break. | — |

## 4. Atlas M0 limits & export

| Claim | Verdict | Reality | Source |
| --- | --- | --- | --- |
| 0.5 GB storage | CONFIRMED | "Free clusters: 0.5 GB" (BSON + indexes) | https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/ |
| 100 ops/sec throughput | CONFIRMED | "Free clusters: 100 operations per second" (throttled/queued above) | same URL |
| 30-day idle auto-pause | CONFIRMED | Auto-pause after 30 days with zero connections; resumable | same URL |
| MongoDB 8.0 | CONFIRMED | "Atlas uses MongoDB 8.0 for Free clusters" (Atlas upgrades automatically; user cannot pin) | same URL |
| "no managed backups on M0" | STALE (low) | **Free cluster backups now exist as a private preview** (daily snapshot, up to 4 retained). Not generally available, so the spine's self-built nightly export (AD-15) remains the right call — but soften "silently unavailable"/"no managed backups" to "none outside a private preview; not relied upon". | https://www.mongodb.com/docs/atlas/backup/cloud-backup/free-cluster-backup/ (linked from free-shared-limitations) |
| mongodump via SRV string works on the free tier | CONFIRMED | Free clusters support `mongodump`/`mongorestore` except specific flags (`--dumpDbUsersAndRoles`, `--oplog`, and against the `admin` db). Per-collection JSON export also works. Watch the free-tier transfer cap: 10 GB in + 10 GB out per rolling 7 days — irrelevant at "tens of MB". | https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/ (Command Line Tools, Data Transfer Limits) |

## 5. Vercel Hobby facts (AD-15, AD-1, Stack)

| Claim | Verdict | Reality | Source |
| --- | --- | --- | --- |
| Cron max 1/day on Hobby | CONFIRMED | Hobby: minimum interval "Once per day"; more-frequent expressions fail deployment; timing precision ±59 min. Note: Cron Jobs are now a **legacy** feature being migrated to "Schedules" — build on cron anyway works (AD-15's nightly backup fits exactly 1/day). | https://vercel.com/docs/cron-jobs/usage-and-pricing, https://vercel.com/docs/cron-jobs |
| Fluid compute, 300s max function duration on Hobby | CONFIRMED | "Maximum duration — Hobby: 300s (5 minutes) default and max." (Pro: 300s default, 800s max.) Nightly mongodump export of a sub-GB dataset fits comfortably. | https://vercel.com/docs/limits (Vercel Functions table) |
| Deployment pause on exceeding limits | CONFIRMED (secondary sources) | Hobby cannot buy overages; going over an included allowance generally leaves the affected feature unavailable/paused until the next cycle (commonly cited as ~30 days). Official wording lives in the fair-use/limits docs; the 30-day figure is from multiple Sept–Oct 2026 secondary write-ups of those docs. | https://vercel.com/docs/limits/fair-use-guidelines; https://ployz.dev/blog/is-vercel-free; https://forms submit.app/blog/vercel-free-plan-limits; https://dev.to/abhijais1/is-vercel-free-what-the-hobby-plan-covers-in-2026-2ke |
| **Is a church permitted on Hobby?** | **UNVERIFIABLE → QUESTION (MEDIUM)** | Fair Use Guidelines: "Hobby teams are restricted to **non-commercial personal use only**. All commercial usage of the platform requires either a Pro or Enterprise plan." Explicit carve-out: *asking for donations is not commercial use*, and this app processes no payments. But Hobby's wording is "personal" use, and a staff-only **administrative system for an organization** (whose staff may be salaried, and which is the church's operational backbone) is not plainly "personal," and nonprofits are addressed nowhere. Genuine murk — **resolve before launch**: ask Vercel support in writing, or budget Pro ($20/mo) / plan a self-host migration path (AD-1's church-owned-credentials rule already anticipates this). | https://vercel.com/docs/limits/fair-use-guidelines; https://convika.com/compare/vercel-hobby-commercial-use; https://www.sofast.host/blog/is-vercel-free |

## 6. better-auth (AD-9)

| Claim | Verdict | Reality | Source |
| --- | --- | --- | --- |
| "Argon2 hashing via better-auth default" | **WRONG (MEDIUM)** — spelling and algorithm | better-auth's default password hasher is **`scrypt`** (native Node `crypto`), documented in the official Email & Password guide and Security reference. Argon2/bcrypt are **not built-in toggle options** — they are wired in only by overriding `emailAndPassword.password` with custom `hash`/`verify` (docs show `@node-rs/argon2`; on Node ≥24.7 native `crypto` argon2 is possible). **Fix AD-9:** either accept the scrypt default (OWASP-acceptable when argon2id is unavailable) or state "argon2id via explicit hash/verify override". There is an open issue (#6608) proposing argon2id as default — not implemented. | https://better-auth.com/docs/authentication/email-password, https://better-auth.com/docs/reference/security, https://github.com/better-auth/better-auth/issues/6608 |
| better-auth 1.7.x + MongoDB adapter works | CONFIRMED | See §1; adapter passes `client` to use transactions on replica sets (see also §3). | https://better-auth.com/docs/adapters/mongo |

## 7. Tailwind v4 (AD-12)

| Claim | Verdict | Reality | Source |
| --- | --- | --- | --- |
| Recipe for `data-theme="dark"` scoped dark variant is `@custom-variant dark (&:where([data-theme=dark], [data-theme=dark] *));` | CONFIRMED — verbatim | The official v4.3 Dark Mode docs, "Using a data attribute" section, show exactly this line. Syntax shape matches the spine's plan; scoping it under the `(ops)` layout import is the author's composition (Tailwind's variant is global CSS, so "scoped to `app/(ops)`" means only that layout renders `data-theme="dark"`, which the spine's rule already enforces). | https://tailwindcss.com/docs/dark-mode#using-a-data-attribute |

---

## Summary of findings

| # | Claim | Verdict | Severity | Action |
| --- | --- | --- | --- | --- |
| 1 | AD-7: "Atlas M0 does not support multi-document transactions" | WRONG | **HIGH** | Rewrite AD-7's rationale: M0 is a 3-node replica set and *does* support transactions; the single-document-atomicity rule stays but is re-justified on ops-budget/simplicity grounds (transactions become an allowed option for multi-doc money flows). |
| 2 | AD-9: "Argon2 hashing via better-auth default" | WRONG | MEDIUM | Default is **scrypt**; argon2id requires an explicit `emailAndPassword.password` override. Pick one and correct the spelling. |
| 3 | Church (nonprofit org) on Vercel Hobby | UNVERIFIABLE (murky) | MEDIUM | Open question for Vercel support; document the answer + fallback (Pro or self-host) next to AD-1/AD-15. |
| 4 | Stack: "Node LTS 24" | STALE | LOW | 24 is Maintenance LTS since 2026-10-20; 26 is the new Active LTS. Pin is safe; consider 26 at scaffold. |
| 5 | AD-15: "no managed backups on M0" | STALE | LOW | Free-tier backups now exist as private preview (daily snapshot ×4); keep the export route, soften the claim. |
| 6 | Stack: dnd-kit single pin "6.3.1" for core + sortable | STALE/imprecise | LOW | 6.3.1 pins `@dnd-kit/core` only; `@dnd-kit/sortable` is at 10.0.0 — record both pins. |

Everything else — all thirteen version pins, the TS 7 + `@typescript/typescript6` shim pattern, proxy.ts / revalidateTag / updateTag / Turbopack, Cache Components adoption plan (opt-in flag required), M0's 0.5 GB / 100 ops/s / 30-day pause / MongoDB 8.0, mongodump-on-free-tier export, Vercel Hobby 1/day cron + 300s Fluid duration + limit pausing, and the Tailwind `@custom-variant` recipe — checks out against Dec-2026 reality.
