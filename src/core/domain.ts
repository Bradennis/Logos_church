// Story 1.7 — the domain kernel (epic spine): deferred-capture enums
// pre-declared for the surfaces that will write them, the shared follow-up
// transition table, and the cross-app ErrorCode enum. The write path
// (audit/repositories) landed with Story 1.6 and the Assembly model with
// Story 1.8 — this module declares the vocabulary they consume, so later
// epics never inline a raw string. Story 1.6 completes the AD-14 result
// shape (ActionResult/FieldErrors/ok/err) the ErrorCode enum below was
// pre-declared for; the feature records themselves land with Epic 2+.

// ── Capture sources ────────────────────────────────────────────────────────
// `AttendanceRecord.source` / `Contribution.source`, verbatim per the epic
// spine. v1 writes 'staff-marked' only; 'kiosk' and 'public-give' are
// reserved for the deferred capture surfaces, 'clocking' for the kiosk
// attendance reader.

export const CAPTURE_SOURCES = ['staff-marked', 'kiosk', 'public-give', 'clocking'] as const

export type CaptureSource = (typeof CAPTURE_SOURCES)[number]

/** Field type of `AttendanceRecord.source` (the record lands with Epic 5/6). */
export type AttendanceRecordSource = CaptureSource

/** Field type of `Contribution.source` (the record lands with Epic 5/6). */
export type ContributionSource = CaptureSource

/**
 * Total label map — every capture source has a non-empty display label
 * (spec 1.7 Design Notes; labels surface in later stories' tables). The
 * `Record<CaptureSource, …>` type makes a missing entry a compile error;
 * totality is additionally pinned by the unit test.
 */
export const sourceLabel: Record<CaptureSource, string> = {
  'staff-marked': 'Staff marked',
  kiosk: 'Kiosk',
  'public-give': 'Public giving',
  clocking: 'Clocking',
}

// ── Follow-up kanban transitions ───────────────────────────────────────────
// The four columns the handoff names for /follow-ups: New / Assigned /
// Waiting / Done. This table is the ONLY authority on follow-up moves; the
// guard below is exact against it, in both directions (pinned by the unit
// test enumerating all from/to pairs).

export const FOLLOW_UP_STATUSES = ['new', 'assigned', 'waiting', 'done'] as const

export type FollowUpStatus = (typeof FOLLOW_UP_STATUSES)[number]

/**
 * The declared kanban transitions: forward progress (new → assigned →
 * waiting → done), direct closes (new/assigned/waiting → done),
 * un-assignment back to the pool (assigned → new), resuming from waiting
 * (waiting → assigned), and reopen-to-pool (done → new). Every other pair
 * — self-loops included — is refused.
 *
 * Extension point: contribution/attendance state machines arrive with the
 * Epic 5/6 stories that name their states — same table + guard pattern,
 * never ad-hoc move checks at call sites.
 */
export const FOLLOW_UP_TRANSITIONS: Record<FollowUpStatus, readonly FollowUpStatus[]> = {
  new: ['assigned', 'done'],
  assigned: ['new', 'waiting', 'done'],
  waiting: ['assigned', 'done'],
  done: ['new'],
}

/** True exactly for the declared follow-up transitions — nothing else. */
export function canTransitionFollowUp(from: FollowUpStatus, to: FollowUpStatus): boolean {
  return FOLLOW_UP_TRANSITIONS[from].includes(to)
}

// ── Error codes ────────────────────────────────────────────────────────────
// The cross-app ErrorCode enum (epic spine), consumed by the ActionResult
// shape below (declared in this module since Story 1.6, per AD-14). The two
// pre-declared members name the two spine contracts: the per-Assembly
// duplicate warning (Epic 2's forward contract) and the group-capacity soft
// warning. Later epics add members here as their contracts are named.

export const ERROR_CODES = ['CONFLICT_DUPLICATE', 'CAPACITY_SOFT'] as const

export type ErrorCode = (typeof ERROR_CODES)[number]

// ── ActionResult (AD-14) ───────────────────────────────────────────────────
// The one result/error shape every Server Action returns (AD-3/AD-14): a
// success arm carrying data, a failure arm carrying either per-field
// validation messages or a single coded error. `SignInResult` (1.2) is this
// shape's precursor and stays as shipped; this is the cross-app completion
// Story 1.6 lands (1.7 declared the ErrorCode enum and deferred the shape
// here). Feature actions return these; the client renderers never invent a
// second convention.

/** Per-field validation messages (AD-14 FieldErrors): field name → message. */
export type FieldErrors = Record<string, string>

/**
 * The result shape every action returns (AD-14, spine L125):
 * `{ ok: true, data: T }` on success; on failure, per-field errors or one
 * coded error from the enum above.
 */
export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: FieldErrors | { code: ErrorCode; message: string } }

/**
 * Success constructor — `ok(data)` carries the payload, bare `ok()` carries
 * void. The only way to mint a success arm, so its shape cannot drift.
 */
export function ok<T = void>(data?: T): ActionResult<T> {
  return { ok: true, data: data as T }
}

/**
 * Failure constructor — per-field messages or a single coded error. Typed
 * `ActionResult<never>`, so it composes into every action's return type
 * without a cast (`never` is assignable to any `T`).
 */
export function err(
  error: FieldErrors | { code: ErrorCode; message: string },
): ActionResult<never> {
  return { ok: false, error }
}
