// Story 2.1 — the person validation contract (AD-14): one Zod schema + one
// document model + the status vocabulary, imported by the Server Action, the
// queries and the components — they cannot disagree (auth's schemas.ts is the
// naming template). The `people` collection is the first domain schema on
// Story 1.6's mutate()/repository factory: `PersonDocument` clears the
// DomainDocument floor (assemblyId + _id are the factory's, AD-4).
//
// Canonical contact storage (spec 2.1 Boundaries): duplicate matching is
// EXACT equality — email case-insensitive, phone normalized to digits — so
// both fields persist in canonical form (email lowercased, phone digits-only).
// Exact equality on the stored canonical form is the only shape a plain
// compound index can serve; the directory never renders a raw contact, and the
// duplicate interstitial names the matched contact in that same canonical
// form (honest, and identical for every spelling of the same contact).
import { z } from 'zod'
import type { DomainDocument } from '@/core/repositories'

// ── Status vocabulary (Recorded Decisions OQ-3) ─────────────────────────────
// `visitor` (default) / `member` / `inactive` — `inactive` matches the
// handoff's visible copy; the PRD treats departed and lapsed as one state.
// The labels are the handoff's visible subline copy ("New Visitor · …",
// "Member · Joined …", "Inactive · …").
export const PERSON_STATUSES = ['visitor', 'member', 'inactive'] as const

export type PersonStatus = (typeof PERSON_STATUSES)[number]

export const PERSON_STATUS_LABELS: Record<PersonStatus, string> = {
  visitor: 'New Visitor',
  member: 'Member',
  inactive: 'Inactive',
}

/** The display label of a status — the subline formula's first half. */
export function statusLabel(status: PersonStatus): string {
  return PERSON_STATUS_LABELS[status]
}

// ── Phone shape ─────────────────────────────────────────────────────────────
// Optional + format-validated WHEN PRESENT (the spec's I/O matrix): an
// optional leading '+', an optional '(' (the "(030) …" format), then digits
// with spaces/hyphens/parens/dots — Ghana formats ("+233 24 000 1122",
// "030 123 4567") included. Six characters minimum past the first digit: a
// stray fragment is refused, never guessed at.
export const PHONE_PATTERN = /^\+?\(?[0-9][0-9\s().-]{5,19}$/

/** '' / whitespace-only form values are absence, not a malformed value. */
function absentWhenBlank(value: unknown): unknown {
  if (typeof value !== 'string') return value
  const trimmed = value.trim()
  return trimmed === '' ? undefined : trimmed
}

export const personSchema = z.object({
  firstName: z
    .string({ error: 'First name is required.' })
    .trim()
    .min(1, 'First name is required.'),
  lastName: z
    .string({ error: 'Last name is required.' })
    .trim()
    .min(1, 'Last name is required.'),
  email: z.preprocess(
    absentWhenBlank,
    z
      .string()
      .trim()
      .pipe(z.email('Enter a valid email address.'))
      .optional(),
  ),
  phone: z.preprocess(
    absentWhenBlank,
    z
      .string()
      .trim()
      .regex(PHONE_PATTERN, 'Enter a valid phone number.')
      .optional(),
  ),
  // The Add Person form never submits a status: intake defaults to Visitor
  // (spec Always). The enum rides the schema so later stories (2.7's status
  // changes) validate through the same contract.
  status: z.enum(PERSON_STATUSES).default('visitor'),
})

export type PersonInput = z.infer<typeof personSchema>

/** Per-field messages (AD-14 FieldErrors shape). */
export type PersonFieldErrors = Partial<Record<keyof PersonInput, string>>

// ── Document model ──────────────────────────────────────────────────────────

/**
 * A stored `people` document. `_id`/`assemblyId` come from the factory
 * (force-injected, AD-4/AD-13); `email`/`phone` persist canonical (see the
 * header); `joinedAt` is a UTC ISO instant (core/time's utcIso) — the
 * directory's sort key (joinedAt-descending) and its subline's source.
 */
export interface PersonDocument extends DomainDocument {
  firstName: string
  lastName: string
  /** Canonical (lowercased, trimmed) — the duplicate-match key. */
  email?: string
  /** Canonical (digits only) — the duplicate-match key. */
  phone?: string
  status: PersonStatus
  /** UTC ISO (utcIso) — string-sortable, newest-first directory sort. */
  joinedAt: string
}

// ── Canonicalization (the duplicate-matching contract) ──────────────────────

/** The stored/matched form of an email: trimmed + lowercased. */
export function canonicalEmail(value: string): string {
  return value.trim().toLowerCase()
}

/** The stored/matched form of a phone: digits only. */
export function canonicalPhone(value: string): string {
  return value.replace(/\D+/g, '')
}

// ── Copy constants ──────────────────────────────────────────────────────────
// Message constants live beside the schema they accompany (auth's
// schemas.ts precedent) so the action and the modal cannot disagree. The
// session refusal is NAMED (spec I/O matrix "No session": fail-closed, no
// write) — a field-keyed refusal inside the frozen ActionResult shape, since
// the ErrorCode enum is a totality-pinned list this story must not touch.
export const ADD_PERSON_SESSION_REFUSAL = 'Sign in as a staff user to add a member.'
