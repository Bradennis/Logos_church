import { describe, expect, it } from 'vitest'
import {
  CAPTURE_SOURCES,
  ERROR_CODES,
  FOLLOW_UP_STATUSES,
  FOLLOW_UP_TRANSITIONS,
  canTransitionFollowUp,
  sourceLabel,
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
