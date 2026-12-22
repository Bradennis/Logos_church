import { describe, expect, it } from 'vitest'
import {
  CAPTURE_SOURCES,
  ERROR_CODES,
  FOLLOW_UP_STATUSES,
  FOLLOW_UP_TRANSITIONS,
  canTransitionFollowUp,
  err,
  ok,
  sourceLabel,
  type ActionResult,
  type FieldErrors,
  type FollowUpStatus,
} from './domain.ts'

// Spec 1.7 I/O matrix, rows 6-7: enum totality and transition-table
// exactness. The table test enumerates ALL from/to pairs, so the guard can
// never drift from the declared table in either direction.

describe('source labels — row 6: totality', () => {
  it('declares exactly the four spine sources', () => {
    expect([...CAPTURE_SOURCES]).toEqual(['staff-marked', 'kiosk', 'public-give', 'clocking'])
  })

  it('gives every declared source a non-empty label', () => {
    for (const source of CAPTURE_SOURCES) {
      expect(typeof sourceLabel[source]).toBe('string')
      expect(sourceLabel[source].length).toBeGreaterThan(0)
    }
  })

  it('pins the Design-Notes labels verbatim', () => {
    expect(sourceLabel['staff-marked']).toBe('Staff marked')
    expect(sourceLabel.kiosk).toBe('Kiosk')
    expect(sourceLabel['public-give']).toBe('Public giving')
    expect(sourceLabel.clocking).toBe('Clocking')
  })

  it('covers exactly the declared sources — no extras', () => {
    expect(Object.keys(sourceLabel).sort()).toEqual([...CAPTURE_SOURCES].sort())
  })

  it('fails the lookup for an unknown source — no label surfaces', () => {
    const labels = sourceLabel as Record<string, string | undefined>
    expect(labels['self-serve']).toBeUndefined()
    expect(labels['']).toBeUndefined()
  })
})

describe('follow-up transitions — row 7: table exactness', () => {
  it('declares exactly the four kanban columns', () => {
    expect([...FOLLOW_UP_STATUSES]).toEqual(['new', 'assigned', 'waiting', 'done'])
  })

  it('the guard allows exactly the declared pairs — all 16 checked', () => {
    for (const from of FOLLOW_UP_STATUSES) {
      for (const to of FOLLOW_UP_STATUSES) {
        const declared = FOLLOW_UP_TRANSITIONS[from].includes(to)
        expect(canTransitionFollowUp(from, to), `${from} → ${to}`).toBe(declared)
      }
    }
  })

  it('pins the declared forward / close / resume / reopen moves', () => {
    expect(canTransitionFollowUp('new', 'assigned')).toBe(true)
    expect(canTransitionFollowUp('new', 'done')).toBe(true)
    expect(canTransitionFollowUp('assigned', 'waiting')).toBe(true)
    expect(canTransitionFollowUp('assigned', 'done')).toBe(true)
    expect(canTransitionFollowUp('assigned', 'new')).toBe(true)
    expect(canTransitionFollowUp('waiting', 'assigned')).toBe(true)
    expect(canTransitionFollowUp('waiting', 'done')).toBe(true)
    expect(canTransitionFollowUp('done', 'new')).toBe(true)
  })

  it('refuses every undeclared move — self-loops included', () => {
    const refused: Array<[FollowUpStatus, FollowUpStatus]> = [
      ['new', 'new'],
      ['new', 'waiting'],
      ['assigned', 'assigned'],
      ['waiting', 'new'],
      ['waiting', 'waiting'],
      ['done', 'assigned'],
      ['done', 'waiting'],
      ['done', 'done'],
    ]
    for (const [from, to] of refused) {
      expect(canTransitionFollowUp(from, to), `${from} → ${to}`).toBe(false)
    }
  })
})

describe('ErrorCode — spine members', () => {
  it('pre-declares exactly CONFLICT_DUPLICATE and CAPACITY_SOFT — no extras', () => {
    // Exact array equality (the sibling sourceLabel test's "no extras"
    // discipline): a third member landing silently would fail here.
    expect([...ERROR_CODES]).toEqual(['CONFLICT_DUPLICATE', 'CAPACITY_SOFT'])
  })
})

describe('ActionResult — the AD-14 shape Story 1.6 completes (1.7 deferred it here)', () => {
  it('ok() carries the payload; bare ok() carries void', () => {
    expect(ok(42)).toEqual({ ok: true, data: 42 })
    expect(ok('x')).toEqual({ ok: true, data: 'x' })
    expect(ok()).toEqual({ ok: true, data: undefined })
  })

  it('err() carries per-field messages or one coded error', () => {
    const fieldErrors: FieldErrors = { email: 'Enter a valid email address.' }
    expect(err(fieldErrors)).toEqual({ ok: false, error: { email: 'Enter a valid email address.' } })
    expect(err({ code: 'CONFLICT_DUPLICATE', message: 'A Member with this phone exists.' })).toEqual(
      {
        ok: false,
        error: { code: 'CONFLICT_DUPLICATE', message: 'A Member with this phone exists.' },
      },
    )
  })

  // Compile pins (they ride the typecheck gate — vitest strips types): the
  // success arm carries `data: T`, the failure arm's error is exactly
  // FieldErrors | { code: ErrorCode; message: string }, and err() composes
  // into every action's return type without a cast.
  it('compile pin — the arms and the err() composition match AD-14', () => {
    type OkArm<T> = Extract<ActionResult<T>, { ok: true }>
    type OkData<T> = OkArm<T>['data']
    const dataPin: OkData<string> = 'x'
    expect(dataPin).toBe('x')

    type ErrArm = Extract<ActionResult<never>, { ok: false }>['error']
    const codedPin: ErrArm = { code: 'CAPACITY_SOFT', message: 'The group is full.' }
    const fieldPin: ErrArm = { name: 'is required' }
    expect(codedPin).toMatchObject({ code: 'CAPACITY_SOFT' })
    expect(fieldPin).toEqual({ name: 'is required' })

    // err() is assignable to any ActionResult<T> — the never-data arm proves
    // it: a function typed ActionResult<number> may return it directly.
    const asNumber: ActionResult<number> = err({ code: 'CAPACITY_SOFT', message: 'x' })
    expect(asNumber.ok).toBe(false)
  })
})
