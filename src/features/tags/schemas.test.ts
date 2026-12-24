// Story 2.3 — the tag contract's pins (spec I/O matrix rows "Create tag" /
// "Rename/recolor" at the schema layer): the five color keys are exactly the
// token-derived set, one required at creation, names required/trimmed, and the
// canonical name key is the households-style NFC lowercase form. DB-free by
// construction — the schema is pure.
import { describe, expect, it } from 'vitest'
import {
  TAG_COLORS,
  canonicalTagFolderName,
  canonicalTagName,
  tagColorSchema,
  tagFolderNameSchema,
  tagFolderNameTakenRefusal,
  tagFolderReferencedRefusal,
  tagSchema,
  tagNameTakenRefusal,
} from './schemas'

describe('the five colors (Recorded Decisions: token-derived, zero new hex)', () => {
  it('are exactly gold, indigo-700, success, danger, amber — in picker order', () => {
    // The array order IS overlay-new-tag.png's left-to-right dot order.
    expect([...TAG_COLORS]).toEqual(['gold', 'indigo-700', 'success', 'danger', 'amber'])
  })

  it('every key names an existing token (the class map is total over them)', () => {
    for (const color of TAG_COLORS) {
      expect(tagColorSchema.safeParse(color).success, color).toBe(true)
    }
  })

  it('refuses any sixth color with the named field message', () => {
    const parsed = tagColorSchema.safeParse('jade')
    expect(parsed.success).toBe(false)
    if (parsed.success) return
    expect(parsed.error.issues[0]?.message).toBe('Pick one of the five tag colors.')
  })
})

describe('tagSchema — name + the one required color', () => {
  it('accepts a name + a color', () => {
    const parsed = tagSchema.safeParse({ name: '  Prayer chain ', color: 'gold' })
    expect(parsed.success).toBe(true)
    expect(parsed.success && parsed.data).toEqual({ name: 'Prayer chain', color: 'gold' })
  })

  it('refuses a blank or missing name per-field', () => {
    for (const name of ['', '   ', undefined]) {
      const parsed = tagSchema.safeParse({ name, color: 'gold' })
      expect(parsed.success, String(name)).toBe(false)
      if (parsed.success) continue
      const field = String(parsed.error.issues[0]?.path[0])
      expect(field).toBe('name')
      expect(parsed.error.issues[0]?.message).toBe('Tag name is required.')
    }
  })

  it('refuses a missing color per-field (the picker requires one)', () => {
    const parsed = tagSchema.safeParse({ name: 'Prayer chain', color: undefined })
    expect(parsed.success).toBe(false)
    if (parsed.success) return
    expect(String(parsed.error.issues[0]?.path[0])).toBe('color')
  })
})

describe('canonicalTagName — the nameKey contract (households precedent)', () => {
  it('trims and lowercases (case-insensitive uniqueness)', () => {
    expect(canonicalTagName('  Prayer chain ')).toBe('prayer chain')
    expect(canonicalTagName('Prayer Chain')).toBe(canonicalTagName('prayer CHAIN'))
  })

  it('NFC-normalizes: precomposed and decomposed spellings mint ONE key', () => {
    const precomposed = 'Prayer Ámans'
    const decomposed = 'Prayer A' + '\u0301' + 'mans'
    expect(canonicalTagName(decomposed)).toBe(canonicalTagName(precomposed))
  })

  it('the folder twin rides the same canonical form', () => {
    expect(canonicalTagFolderName('  Serving ')).toBe('serving')
    const parsed = tagFolderNameSchema.safeParse('  ')
    expect(parsed.success).toBe(false)
    if (parsed.success) return
    expect(parsed.error.issues[0]?.message).toBe('Folder name is required.')
  })
})

describe('the named refusal copy', () => {
  it('the tag collision refusal names the name and the per-Assembly uniqueness', () => {
    const refusal = tagNameTakenRefusal('Prayer chain')
    expect(refusal).toContain('Prayer chain')
    expect(refusal).toContain('unique per Assembly')
  })

  it('the folder collision refusal names the name', () => {
    expect(tagFolderNameTakenRefusal('Serving')).toContain('Serving')
  })

  it('the referenced-folder refusal names the folder AND the tag count (singular/plural)', () => {
    const one = tagFolderReferencedRefusal('Serving', 1)
    expect(one).toContain('Serving')
    expect(one).toContain('1 tag ')
    const many = tagFolderReferencedRefusal('Serving', 52)
    expect(many).toContain('52 tags')
  })
})
