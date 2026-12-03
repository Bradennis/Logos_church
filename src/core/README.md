# core — shared kernel

Shared kernel (AD-2): db + repositories, audit/`mutate()`, assembly scope,
money, time, domain enums/state machines, ports, messaging rail interface,
auth, export. **core never imports `src/features/**`** — ESLint enforces it.

| File | Purpose |
| --- | --- |
| `env.ts` | Zod-parsed boot environment (`ASSEMBLY_ID`, `MONGODB_URI`, `BETTER_AUTH_SECRET`, `AUTH_URL`), fail-fast with named keys. |

Everything else (db, audit, money, time, domain…) arrives in Stories 1.6–1.8 and later epics.
