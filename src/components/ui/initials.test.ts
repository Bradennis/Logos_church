import { describe, expect, it } from 'vitest'
import { sessionInitials } from './initials'

describe('sessionInitials', () => {
  it('takes first + last name letters, uppercased (PNG "PA" shape)', () => {
    expect(sessionInitials({ name: 'Pastor Awuah', email: 'x@y.z' })).toBe('PA')
    expect(sessionInitials({ name: 'ama serwaa' })).toBe('AS')
  })

  it('collapses a single-token name to one letter', () => {
    expect(sessionInitials({ name: 'Kwarteng' })).toBe('K')
  })

  it('falls back to the email local-part when the name is absent', () => {
    expect(sessionInitials({ name: null, email: 'p.kwarteng@church.org' })).toBe('PK')
    expect(sessionInitials({ email: 'kwarteng@church.org' })).toBe('K')
  })

  it('is code-point-safe on astral leading code points (no lone surrogates)', () => {
    // Astral code points spelled via fromCodePoint: literal surrogate pairs
    // demonstrably do not survive copy/paste and tooling channels (they were
    // stripped from this file once already), so the fixtures stay explicit.
    const prayer = String.fromCodePoint(0x1f64f)
    const oldPersian = String.fromCodePoint(0x10300)
    expect(sessionInitials({ name: `${prayer} Ama` })).toBe(`${prayer}A`)
    expect(sessionInitials({ name: `${oldPersian} Ma` })).toBe(`${oldPersian}M`)
    // The name path (whitespace-split) is where astral chars can start a
    // token; the email path's tokenizer treats symbols as separators by
    // design, so it has no leading-codepoint hazard to pin.
  })

  it('returns null (neutral avatar) when nothing is derivable', () => {
    expect(sessionInitials(null)).toBeNull()
    expect(sessionInitials(undefined)).toBeNull()
    expect(sessionInitials({})).toBeNull()
    expect(sessionInitials({ name: '   ', email: '' })).toBeNull()
  })
})
