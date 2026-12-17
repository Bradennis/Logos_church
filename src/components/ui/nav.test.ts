import { describe, expect, it } from 'vitest'
import { isActive, NAV_ITEMS } from './nav'

describe('NAV_ITEMS', () => {
  it('lists the 8 admin items in handoff order', () => {
    expect(NAV_ITEMS.map((item) => item.href)).toEqual([
      '/dashboard',
      '/people',
      '/tags',
      '/groups',
      '/events',
      '/contributions',
      '/follow-ups',
      '/forms',
    ])
    expect(NAV_ITEMS.map((item) => item.label)).toEqual([
      'Dashboard',
      'People',
      'Tags',
      'Groups',
      'Events',
      'Contributions',
      'Follow-Ups',
      'Forms',
    ])
  })
})

describe('isActive', () => {
  it('matches an exact pathname', () => {
    expect(isActive('/dashboard', '/dashboard')).toBe(true)
  })

  it('matches nested prefixes (future /people/123 route)', () => {
    expect(isActive('/people/123', '/people')).toBe(true)
  })

  it('leaves unrelated paths inactive, segment-anchored', () => {
    expect(isActive('/ui', '/dashboard')).toBe(false)
    expect(isActive('/peoplex', '/people')).toBe(false)
    expect(isActive('/forms/draft', '/follow-ups')).toBe(false)
  })

  it('is case-sensitive', () => {
    expect(isActive('/DASHBOARD', '/dashboard')).toBe(false)
    expect(isActive('/People/123', '/people')).toBe(false)
  })

  it('treats root as unrelated to every item', () => {
    for (const item of NAV_ITEMS) {
      expect(isActive('/', item.href)).toBe(false)
    }
  })

  it('tolerates a trailing slash on either side', () => {
    expect(isActive('/dashboard/', '/dashboard')).toBe(true)
    expect(isActive('/dashboard', '/dashboard/')).toBe(true)
    expect(isActive('/', '/')).toBe(true)
  })
})
