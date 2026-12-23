// Story 2.1 matrix rows "Happy save" + "Invalid input" at the schema layer:
// the validation contract (required names, optional format-validated contacts,
// the status vocabulary defaulting to visitor) and the canonicalization rules
// the duplicate matching rides on. DB-free by construction — the schema is
// pure.
import { describe, expect, it } from 'vitest'
import {
  ADD_PERSON_SESSION_REFUSAL,
  ASSIGN_HOUSEHOLD_SESSION_REFUSAL,
  PERSON_STATUSES,
  canonicalEmail,
  canonicalHouseholdName,
  canonicalPhone,
  householdNameSchema,
  personSchema,
  statusLabel,
} from './schemas'

describe('personSchema — required names', () => {
  it('accepts a name-only person and defaults status to visitor', () => {
    const parsed = personSchema.safeParse({ firstName: 'Akosua', lastName: 'Mensah' })
    expect(parsed.success).toBe(true)
    expect(parsed.success && parsed.data).toEqual({
      firstName: 'Akosua',
      lastName: 'Mensah',
      email: undefined,
      phone: undefined,
      household: undefined,
      status: 'visitor',
    })
  })

  it('refuses a missing first or last name per-field', () => {
    const parsed = personSchema.safeParse({ firstName: '  ', lastName: 'Mensah' })
    expect(parsed.success).toBe(false)
    if (parsed.success) return
    const fields = parsed.error.issues.map((issue) => String(issue.path[0]))
    expect(fields).toContain('firstName')
    expect(fields.some((field) => field === 'lastName')).toBe(false)
  })

  it('refuses both names missing with one message per field', () => {
    const parsed = personSchema.safeParse({})
    expect(parsed.success).toBe(false)
    if (parsed.success) return
    const byField = new Map(parsed.error.issues.map((i) => [String(i.path[0]), i.message]))
    expect(byField.get('firstName')).toBe('First name is required.')
    expect(byField.get('lastName')).toBe('Last name is required.')
  })

  it('trims the names before storing them', () => {
    const parsed = personSchema.safeParse({ firstName: ' Ama ', lastName: ' Mensah ' })
    expect(parsed.success && parsed.data.firstName).toBe('Ama')
    expect(parsed.success && parsed.data.lastName).toBe('Mensah')
  })
})

describe('personSchema — optional contacts, format-validated when present', () => {
  it('accepts a valid email and phone alongside the names', () => {
    const parsed = personSchema.safeParse({
      firstName: 'Akosua',
      lastName: 'Mensah',
      email: 'akosua.m@example.com',
      phone: '+233 24 000 1122',
    })
    expect(parsed.success).toBe(true)
    expect(parsed.success && parsed.data.email).toBe('akosua.m@example.com')
    expect(parsed.success && parsed.data.phone).toBe('+233 24 000 1122')
  })

  it('treats an empty or blank email/phone as absence, not a malformed value', () => {
    const parsed = personSchema.safeParse({
      firstName: 'Akosua',
      lastName: 'Mensah',
      email: '',
      phone: '   ',
    })
    expect(parsed.success).toBe(true)
    expect(parsed.success && parsed.data.email).toBeUndefined()
    expect(parsed.success && parsed.data.phone).toBeUndefined()
  })

  it('refuses a malformed email with the shared message', () => {
    const parsed = personSchema.safeParse({
      firstName: 'Akosua',
      lastName: 'Mensah',
      email: 'not-an-email',
    })
    expect(parsed.success).toBe(false)
    if (parsed.success) return
    expect(parsed.error.issues.map((i) => [String(i.path[0]), i.message])).toEqual([
      ['email', 'Enter a valid email address.'],
    ])
  })

  it('refuses a malformed phone with its own message', () => {
    const parsed = personSchema.safeParse({
      firstName: 'Akosua',
      lastName: 'Mensah',
      phone: 'phone-me-maybe',
    })
    expect(parsed.success).toBe(false)
    if (parsed.success) return
    expect(parsed.error.issues.map((i) => [String(i.path[0]), i.message])).toEqual([
      ['phone', 'Enter a valid phone number.'],
    ])
  })

  it('accepts the Ghanaian formats the handoff shows', () => {
    for (const phone of ['+233 24 000 1122', '030 123 4567', '0301234567', '(030) 123-4567']) {
      const parsed = personSchema.safeParse({
        firstName: 'A',
        lastName: 'B',
        phone,
      })
      expect(parsed.success, phone).toBe(true)
    }
  })

  it('refuses a phone fragment too short to be a number', () => {
    const parsed = personSchema.safeParse({ firstName: 'A', lastName: 'B', phone: '12345' })
    expect(parsed.success).toBe(false)
  })
})

describe('personSchema — status vocabulary (Recorded Decisions OQ-3)', () => {
  it('accepts exactly visitor / member / inactive', () => {
    expect([...PERSON_STATUSES]).toEqual(['visitor', 'member', 'inactive'])
    for (const status of PERSON_STATUSES) {
      const parsed = personSchema.safeParse({
        firstName: 'A',
        lastName: 'B',
        status,
      })
      expect(parsed.success && parsed.data.status, status).toBe(status)
    }
  })

  it('refuses any other status value', () => {
    const parsed = personSchema.safeParse({
      firstName: 'A',
      lastName: 'B',
      status: 'departed',
    })
    expect(parsed.success).toBe(false)
  })

  it('the label map is total over the enum (missing entry = compile error + pin)', () => {
    for (const status of PERSON_STATUSES) {
      expect(statusLabel(status).length, status).toBeGreaterThan(0)
    }
    expect(statusLabel('visitor')).toBe('New Visitor')
    expect(statusLabel('member')).toBe('Member')
    expect(statusLabel('inactive')).toBe('Inactive')
  })
})

describe('canonicalization — the duplicate-matching contract', () => {
  it('canonicalEmail trims and lowercases (case-insensitive equality)', () => {
    expect(canonicalEmail('  Akosua.M@Example.COM ')).toBe('akosua.m@example.com')
    expect(canonicalEmail('ama@x.com')).toBe('ama@x.com')
  })

  it('canonicalPhone reduces to digits only (Ghana formats collapse alike)', () => {
    expect(canonicalPhone('+233 24 000 1122')).toBe('233240001122')
    expect(canonicalPhone('233240001122')).toBe('233240001122')
    expect(canonicalPhone('(030) 123-4567')).toBe('0301234567')
  })

  it('the same contact in different spellings canonicalizes identically', () => {
    expect(canonicalEmail('AMA@X.COM')).toBe(canonicalEmail('ama@x.com'))
    expect(canonicalPhone('+233 24 000 1122')).toBe(canonicalPhone('233-24-000-1122'))
  })
})

describe('personSchema — the household slot (Story 2.2)', () => {
  it('carries a typed household name, trimmed', () => {
    const parsed = personSchema.safeParse({
      firstName: 'Akosua',
      lastName: 'Mensah',
      household: '  Mensah Family ',
    })
    expect(parsed.success).toBe(true)
    expect(parsed.success && parsed.data.household).toBe('Mensah Family')
  })

  it('treats an empty or whitespace-only household as absence, not a malformed value', () => {
    for (const household of ['', '   ', '\t ']) {
      const parsed = personSchema.safeParse({ firstName: 'A', lastName: 'B', household })
      expect(parsed.success, household).toBe(true)
      expect(parsed.success && parsed.data.household).toBeUndefined()
    }
  })

  it('an explicit assign refuses a blank name — householdNameSchema is required/trimmed/non-empty', () => {
    for (const household of ['', '   ', undefined]) {
      const parsed = householdNameSchema.safeParse(household)
      expect(parsed.success, String(household)).toBe(false)
      if (parsed.success) continue
      expect(parsed.error.issues[0]?.message).toBe('Household name is required.')
    }
    const valid = householdNameSchema.safeParse('  Mensah Family ')
    expect(valid.success).toBe(true)
    expect(valid.success && valid.data).toBe('Mensah Family')
  })
})

describe('canonicalization — household names (the nameKey contract)', () => {
  it('canonicalHouseholdName trims and lowercases (case-insensitive equality)', () => {
    expect(canonicalHouseholdName('  Mensah Family ')).toBe('mensah family')
    expect(canonicalHouseholdName('Mensah Family')).toBe(
      canonicalHouseholdName('mensah FAMILY'),
    )
  })

  it('NFC-normalizes: precomposed and decomposed spellings canonicalize identically', () => {
    // "á" as ONE precomposed codepoint (U+00C1) vs "a" + COMBINING ACUTE
    // ACCENT (U+0301) — the decomposed shape an iOS paste or some keyboards
    // produce. Without NFC they would mint two nameKeys for one name, and
    // the unique index would happily store both (the race invariant's
    // case-insensitive intent, defeated by encoding).
    const precomposed = 'Mensah Ámana'
    const decomposed = 'Mensah A' + '\u0301' + 'mana'
    expect(canonicalHouseholdName(decomposed)).toBe(canonicalHouseholdName(precomposed))
    expect(canonicalHouseholdName(precomposed)).toBe('mensah ámana')
  })
})

describe('copy constants', () => {
  it('the session refusal is a named, non-empty sentence', () => {
    expect(ADD_PERSON_SESSION_REFUSAL.length).toBeGreaterThan(0)
    expect(ADD_PERSON_SESSION_REFUSAL).toContain('staff')
  })

  it('the assign refusal names its own action (Story 2.2)', () => {
    expect(ASSIGN_HOUSEHOLD_SESSION_REFUSAL).toContain('staff')
    expect(ASSIGN_HOUSEHOLD_SESSION_REFUSAL).toContain('household')
  })
})
