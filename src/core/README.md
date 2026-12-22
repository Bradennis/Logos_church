# core — shared kernel

Shared kernel (AD-2): db + repositories, audit/`mutate()`, assembly scope,
money, time, domain enums/state machines, ports, messaging rail interface,
auth, export. **core never imports `src/features/**`** — ESLint enforces it.

| File | Purpose |
| --- | --- |
| `env.ts` | Zod-parsed boot environment (`ASSEMBLY_ID`, `MONGODB_URI`, `BETTER_AUTH_SECRET`, `AUTH_URL`), fail-fast with named keys. |
| `money.ts` | Branded integer-pesewas type (`Pesewas`) with the `pesewas()` non-negative safe-integer guard, `addPesewas` (exact sum, re-guarded), and `formatCedis` — the app's only money renderer (GH₵ + U+2009 thin space + comma-grouped cedis; BigInt cedi/pesewas split — no floating-point money math). |
| `time.ts` | Africa/Accra calendar math over UTC-persisted instants — the only source of "today"/"this week" (`todayAccra`, `startOfWeekAccra` Monday-start, `utcIso`); UTC accessors only (Accra is fixed UTC+0, no tz database). |
| `domain.ts` | Deferred-capture enums (`CaptureSource` + total `sourceLabel` map), the follow-up kanban transition table + guard, the cross-app `ErrorCode` enum, and the AD-14 `ActionResult` shape (`FieldErrors` + `ok()`/`err()` constructors — Story 1.6 completed what 1.7 pre-declared). |
| `db.ts` | The `MongoClient`/`Db` singleton (lazy — import never connects; dead-URI build gate), the `auditLogs`-free `getDb()` accessor, and the kernel's `ObjectId` surface (`newObjectId`, `objectIdFromHexString`) — the only runtime driver import sites outside `assembly.ts` and tests (Story 1.6 lint rule). |
| `assembly.ts` | The `assemblies` document model (five-level `national→region→district→zone→assembly` chain: `level` enum + nullable `parentId`, unique `code` `^[A-Z0-9-]{3,20}$`), the pure chain builder, the collection accessor + unique-index anchor (AD-7 idempotency), the lazy cached resolver turning env `ASSEMBLY_ID` (a code slug) into the stringified `AssemblyContext` (AD-13 boundary; import never connects), and `insertAssembly`'s optional session passthrough (Story 1.6 — the seed CLI's create joins `mutate()`'s transaction). |
| `audit.ts` | The audited write path (AD-7): `mutate()` runs a domain write + its audit row `{actor, action, entity, before, after, at, meta}` in ONE MongoDB transaction — any failure aborts both and re-throws the original error. Actor guards (Staff id, `system:bootstrap`, `system:migration:{runId}`), entity guards, the session-bound `MutateCollection` handle (no delete surface — v1 carries no hard deletes), `stamp()` for facts discovered inside the transaction, and the lazy per-client `auditLogs` index ensure (outside the transaction). DB-free via the injected `client` seam; the live transaction path is the spec's documented operator check. |
| `repositories.ts` | The Assembly-scoped repository factory (AD-4/AD-7): `createRepository(name, options)` yields `findById`/`insert` (+ `updateById` unless append-only); reads take `AssemblyContext` as mandatory first arg and filter structurally `{_id, assemblyId}` (wrong-Assembly = not found); writes require actor + action at the type level and run inside `mutate()`; `assemblyId`/`_id` are force-injected LAST (hostile params cannot ride); `PROTECTED_COLLECTIONS` (AD-7's five + `notes`) get the append-only surface with no update/delete key at the type or runtime. No concrete feature repository lives here — Epic 2+ stories build theirs against this factory. |

Ports, the messaging rail interface and export arrive in later epics.
