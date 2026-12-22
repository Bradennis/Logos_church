import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

// Byte-level pin for app/(shell)/ui/page.tsx (spec 1.7 review): the trend
// KPI's static money prefix must carry the U+20B5 CEDI SIGN + U+2009 THIN
// SPACE shape. This constant drifted to U+0020 once during the story and was
// caught only by manual inspection — this pin makes that drift mechanical.
// The file lives at the src/ root because vitest's include is
// src/**/*.test.{ts,tsx} and the page itself lives outside that root.

const PAGE_FILE = fileURLToPath(new URL('../app/(shell)/ui/page.tsx', import.meta.url))

describe('ui page — money prefix byte pin (spec 1.7 review)', () => {
  it('the trend constant is GH₵ (U+20B5) followed by U+2009, never U+0020', () => {
    const source = readFileSync(PAGE_FILE, 'utf8')
    const line = source
      .split(/\r?\n/)
      .find((candidate) => candidate.includes('MONEY_TREND ='))
    expect(line, 'the MONEY_TREND constant is gone from the page').toBeDefined()
    // The match itself pins the U+20B5 symbol immediately before the prefix
    // body; the body's first codepoint must then be the U+2009 thin space.
    // Optional chaining keeps the expects above as the failure messages
    // while satisfying strict null-checking (a null/undefined here fails
    // the codepoint assertion below, loudly).
    const prefix = line?.match(/MONEY_TREND = 'GH₵([^']+)'/)
    expect(prefix, 'the trend constant no longer starts with the GH₵ symbol').not.toBeNull()
    const firstCodepoint = [...(prefix?.[1] ?? '')][0]?.codePointAt(0)
    expect(firstCodepoint).toBe(0x2009)
  })
})
