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
  normalizeTagIdInputs,
  personSchema,
  statusLabel,
  TAG_ID_CAP,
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
      // Story 2.3: the chips field defaults to the empty vocabulary.
      tagIds: [],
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

describe('personSchema — the TAGS chips field (Story 2.3)', () => {
  it('carries repeated tagIds strings and defaults to the empty vocabulary', () => {
    const parsed = personSchema.safeParse({
      firstName: 'A',
      lastName: 'B',
      tagIds: ['507f1f77bcf86cd799439031', '507f1f77bcf86cd799439032'],
    })
    expect(parsed.success).toBe(true)
    expect(parsed.success && parsed.data.tagIds).toEqual([
      '507f1f77bcf86cd799439031',
      '507f1f77bcf86cd799439032',
    ])
    const bare = personSchema.safeParse({ firstName: 'A', lastName: 'B' })
    expect(bare.success && bare.data.tagIds).toEqual([])
  })

  it('garbage tagIds ride the schema untouched — inertness is the normalizer\'s job', () => {
    // The I/O matrix's "Garbage/unresolvable ids → no pill, no count (inert)":
    // the schema never refuses a chips entry, so a crafted POST cannot turn a
    // garbage id into a field refusal — normalizeTagIdInputs drops it.
    const parsed = personSchema.safeParse({
      firstName: 'A',
      lastName: 'B',
      tagIds: ['not-an-id', ''],
    })
    expect(parsed.success).toBe(true)
    expect(parsed.success && parsed.data.tagIds).toEqual(['not-an-id', ''])
  })
})

describe('normalizeTagIdInputs — the crafted-POST bound (Story 2.3)', () => {
  const HEX_A = '507f1f77bcf86cd799439031'
  const HEX_B = '507f1f77bcf86cd799439032'

  it('keeps 24-hex entries in submission order', () => {
    expect(normalizeTagIdInputs([HEX_A, HEX_B])).toEqual([HEX_A, HEX_B])
  })

  it('drops garbage silently (inert, never a refusal)', () => {
    expect(normalizeTagIdInputs(['garbage', HEX_A, '', '507f1f', HEX_B])).toEqual([HEX_A, HEX_B])
  })

  it('dedupes first-wins', () => {
    expect(normalizeTagIdInputs([HEX_A, HEX_B, HEX_A])).toEqual([HEX_A, HEX_B])
  })

  it("canonicalizes case: an upper+lowercase pair of the SAME id stores ONCE (lowercase)", () => {
    // OBJECT_ID_PATTERN accepts A-F — without canonicalization BOTH forms
    // survive the seen check and the tag stores twice, so tagMemberCounts
    // would double-count the person. The canonical (lowercase) hex is stored.
    const upper = '507F1F77BCF86CD799439031'
    const lower = '507f1f77bcf86cd799439031'
    expect(normalizeTagIdInputs([upper, lower])).toEqual([lower])
    expect(normalizeTagIdInputs([lower, upper])).toEqual([lower])
    expect(normalizeTagIdInputs([upper])).toEqual([lower])
  })

  it('caps at TAG_ID_CAP (50) after filtering and deduping', () => {
    const many = Array.from({ length: 80 }, (_, index) =>
      index.toString(16).padStart(24, '0'),
    )
    const normalized = normalizeTagIdInputs(many)
    expect(normalized).toHaveLength(TAG_ID_CAP)
    expect(normalized[0]).toBe(many[0])
    expect(normalized[TAG_ID_CAP - 1]).toBe(many[TAG_ID_CAP - 1])
    // Deduped garbage never eats the cap: 60 garbage + 60 hex → 50 hex.
    const padded = Array.from({ length: 60 }, () => 'zz').concat(many.slice(0, 60))
    expect(normalizeTagIdInputs(padded)).toHaveLength(TAG_ID_CAP)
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
