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

  it('returns null (neutral avatar) when nothing is derivable', () => {
    expect(sessionInitials(null)).toBeNull()
    expect(sessionInitials(undefined)).toBeNull()
    expect(sessionInitials({})).toBeNull()
    expect(sessionInitials({ name: '   ', email: '' })).toBeNull()
  })
})
