import { afterEach, describe, expect, it } from 'vitest'
import { startOfWeekAccra, todayAccra, utcIso } from './time.ts'

// Spec 1.7 I/O matrix, one test per row. Crafted instants are written in UTC
// (`Z`); because Accra == UTC+0 year-round, the Accra calendar day IS the
// UTC calendar day — the tests pin that equivalence on both sides of the
// midnight boundary and under process timezones that disagree with UTC.

describe('todayAccra — row 4: the Accra/UTC midnight boundary', () => {
  it('reads the correct Accra day on both sides of UTC midnight', () => {
    expect(todayAccra(new Date('2026-12-17T23:59:59.999Z'))).toBe('2026-12-17')
    expect(todayAccra(new Date('2026-12-18T00:00:00.000Z'))).toBe('2026-12-18')
  })

  it('rolls the year at the same boundary', () => {
    expect(todayAccra(new Date('2026-12-31T23:59:59.999Z'))).toBe('2026-12-31')
    expect(todayAccra(new Date('2027-01-01T00:00:00.000Z'))).toBe('2027-01-01')
  })

  it('zero-pads month and day to two digits', () => {
    expect(todayAccra(new Date('2026-01-05T12:00:00.000Z'))).toBe('2026-01-05')
    expect(todayAccra(new Date('2026-09-09T00:00:00.000Z'))).toBe('2026-09-09')
  })

  it('zero-pads years below 1000, keeping YYYY-MM-DD lexicographic order', () => {
    expect(todayAccra(new Date(Date.UTC(999, 0, 1)))).toBe('0999-01-01')
  })
})

describe('invalid Date — fail loudly, never mint a garbage key', () => {
  const invalid = new Date(NaN)

  it('todayAccra throws RangeError', () => {
    expect(() => todayAccra(invalid)).toThrow(RangeError)
  })

  it('startOfWeekAccra throws RangeError', () => {
    expect(() => startOfWeekAccra(invalid)).toThrow(RangeError)
  })
})

describe('startOfWeekAccra — row 5: Monday week start', () => {
  // 2026-12-18 is a Friday; its Accra week began Monday 2026-12-14.
  it('returns the Monday of the week for every mid-week day', () => {
    expect(startOfWeekAccra(new Date('2026-12-14T00:30:00.000Z'))).toBe('2026-12-14')
    expect(startOfWeekAccra(new Date('2026-12-16T18:00:00.000Z'))).toBe('2026-12-14')
    expect(startOfWeekAccra(new Date('2026-12-18T13:45:00.000Z'))).toBe('2026-12-14')
    expect(startOfWeekAccra(new Date('2026-12-19T23:59:59.999Z'))).toBe('2026-12-14')
  })

  it('puts Sunday in the week that began the previous Monday', () => {
    expect(startOfWeekAccra(new Date('2026-12-13T12:00:00.000Z'))).toBe('2026-12-07')
    expect(startOfWeekAccra(new Date('2026-12-20T00:00:00.000Z'))).toBe('2026-12-14')
  })

  it('is exact across a month boundary', () => {
    // 2027-01-01 is a Friday; the Monday of its week is 2026-12-28.
    expect(startOfWeekAccra(new Date('2027-01-01T10:00:00.000Z'))).toBe('2026-12-28')
  })
})

describe('utcIso — the persistence format', () => {
  it('renders ISO-8601 in UTC, to the millisecond', () => {
    expect(utcIso(new Date('2026-12-18T00:00:00.000Z'))).toBe('2026-12-18T00:00:00.000Z')
    expect(utcIso(new Date('2026-12-17T23:59:59.999Z'))).toBe('2026-12-17T23:59:59.999Z')
  })

  it('matches the ISO-8601 UTC shape for the default now', () => {
    expect(utcIso()).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
  })
})

describe('injectable now + timezone independence (UTC accessors only)', () => {
  const originalTz = process.env.TZ

  afterEach(() => {
    if (originalTz === undefined) delete process.env.TZ
    else process.env.TZ = originalTz
  })

  it('defaults to the real now when nothing is injected', () => {
    // UTC oracle (toISOString is UTC by definition), read on BOTH sides of
    // the call: the rendered day can only be one of the two reads' days
    // (the clock straddling UTC midnight between them), so accepting either
    // adjacent day keeps the assertion deterministic on any clock — no
    // microsecond window to concede.
    const before = new Date().toISOString().slice(0, 10)
    const rendered = todayAccra()
    const after = new Date().toISOString().slice(0, 10)
    expect(rendered === before || rendered === after).toBe(true)
  })

  it('answers are unchanged under process timezones that disagree with UTC', () => {
    // The toLocaleDateString probes fail loudly if the runtime ignores the
    // TZ assignment — a silently-ignored TZ would make this test vacuous,
    // which is exactly what must not ship.
    process.env.TZ = 'Pacific/Kiritimati' // UTC+14 — local date runs AHEAD of UTC
    const lateUtc = new Date('2026-12-17T23:30:00.000Z')
    expect(lateUtc.toLocaleDateString('en-CA')).toBe('2026-12-18') // local ≠ UTC day
    expect(todayAccra(lateUtc)).toBe('2026-12-17')
    expect(startOfWeekAccra(lateUtc)).toBe('2026-12-14')

    process.env.TZ = 'Pacific/Niue' // UTC-11 — local date runs BEHIND of UTC
    const earlyUtc = new Date('2026-12-18T00:30:00.000Z')
    expect(earlyUtc.toLocaleDateString('en-CA')).toBe('2026-12-17') // local ≠ UTC day
    expect(todayAccra(earlyUtc)).toBe('2026-12-18')
    expect(startOfWeekAccra(earlyUtc)).toBe('2026-12-14')
  })
})
