# core — shared kernel

Shared kernel (AD-2): db + repositories, audit/`mutate()`, assembly scope,
money, time, domain enums/state machines, ports, messaging rail interface,
auth, export. **core never imports `src/features/**`** — ESLint enforces it.

| File | Purpose |
| --- | --- |
| `env.ts` | Zod-parsed boot environment (`ASSEMBLY_ID`, `MONGODB_URI`, `BETTER_AUTH_SECRET`, `AUTH_URL`), fail-fast with named keys. |
| `money.ts` | Branded integer-pesewas type (`Pesewas`) with the `pesewas()` non-negative safe-integer guard, `addPesewas` (exact sum, re-guarded), and `formatCedis` — the app's only money renderer (GH₵ + U+2009 thin space + comma-grouped cedis; BigInt cedi/pesewas split — no floating-point money math). |
| `time.ts` | Africa/Accra calendar math over UTC-persisted instants — the only source of "today"/"this week" (`todayAccra`, `startOfWeekAccra` Monday-start, `utcIso`); UTC accessors only (Accra is fixed UTC+0, no tz database). |
| `domain.ts` | Deferred-capture enums (`CaptureSource` + total `sourceLabel` map), the follow-up kanban transition table + guard, and the cross-app `ErrorCode` enum. |

Repositories, audit/`mutate()`, assembly scope, ports, messaging rail interface and export arrive in Stories 1.6/1.8 and later epics.
