import { describe, expect, it } from 'vitest'
import { addPesewas, formatCedis, pesewas, type Pesewas } from './money.ts'

// Spec 1.7 I/O matrix, one test per row — plus the integer-exactness pin the
// spine requires. Every expected string is written with \u2009 escapes, so
// the tests themselves are codepoint-verified: a copied literal thin space
// would be U+0020 and fail.

/** The thin space (U+2009) that separates the GH₵ symbol from the figure. */
const THIN = '\u2009'

describe('formatCedis — row 1: whole cedis', () => {
  it('renders comma-grouped cedis with no decimals', () => {
    const rendered = formatCedis(pesewas(12_854_000))
    expect(rendered).toBe(`GH₵${THIN}128,540`)
    // The sole `$`-free renderer (spec 1.7 Acceptance).
    expect(rendered).not.toContain('$')
  })

  it('separates symbol from figure with U+2009, never U+0020', () => {
    const rendered = formatCedis(pesewas(12_854_000))
    expect(rendered.charCodeAt(3)).toBe(0x2009)
    expect(rendered).not.toContain(' ')
  })

  it('renders zero as a bare whole cedi', () => {
    expect(formatCedis(pesewas(0))).toBe(`GH₵${THIN}0`)
  })
})

describe('formatCedis — row 2: fractional pesewas', () => {
  it('shows two decimals only when the amount is not a whole cedi', () => {
    expect(formatCedis(pesewas(12_854_050))).toBe(`GH₵${THIN}128,540.50`)
    expect(formatCedis(pesewas(1))).toBe(`GH₵${THIN}0.01`)
    expect(formatCedis(pesewas(5))).toBe(`GH₵${THIN}0.05`)
  })

  it('pads single-digit pesewas to two decimals', () => {
    expect(formatCedis(pesewas(100_001))).toBe(`GH₵${THIN}1,000.01`)
  })
})

describe('formatCedis — comma grouping', () => {
  it('groups decimal digits in threes from the right', () => {
    expect(formatCedis(pesewas(999))).toBe(`GH₵${THIN}9.99`)
    expect(formatCedis(pesewas(1_000))).toBe(`GH₵${THIN}10`)
    expect(formatCedis(pesewas(1_234_567_89))).toBe(`GH₵${THIN}1,234,567.89`)
    expect(formatCedis(pesewas(1_000_000_00))).toBe(`GH₵${THIN}1,000,000`)
  })

  it('stays exact at the safe-integer ceiling (BigInt split, no floats)', () => {
    // MAX_SAFE_INTEGER pesewas = 90,071,992,547,409 cedis + 91 pesewas.
    expect(formatCedis(pesewas(Number.MAX_SAFE_INTEGER))).toBe(
      `GH₵${THIN}90,071,992,547,409.91`,
    )
  })
})

describe('pesewas — row 3: constructor guard', () => {
  const bad: Array<[label: string, value: number]> = [
    ['negative', -1],
    ['negative fractional', -0.5],
    ['non-integer', 1.5],
    ['NaN', NaN],
    ['Infinity', Infinity],
    ['above MAX_SAFE_INTEGER', Number.MAX_SAFE_INTEGER + 2],
  ]

  for (const [label, value] of bad) {
    it(`rejects ${label} with a named throw`, () => {
      expect(() => pesewas(value)).toThrowError(/Pesewas/)
    })
  }

  it('accepts the boundaries: 0 and MAX_SAFE_INTEGER', () => {
    expect(pesewas(0)).toBe(0)
    expect(pesewas(Number.MAX_SAFE_INTEGER)).toBe(Number.MAX_SAFE_INTEGER)
  })
})

describe('pesewas arithmetic — integer-sum exactness', () => {
  it('keeps addition exact across the whole safe range', () => {
    const small: Pesewas = pesewas(10)
    expect(addPesewas(small, pesewas(20))).toBe(30)
    const nearCeiling = Number.MAX_SAFE_INTEGER - 999
    expect(addPesewas(pesewas(nearCeiling), pesewas(999))).toBe(Number.MAX_SAFE_INTEGER)
  })

  it('refuses a sum that would leave the safe-integer range', () => {
    // Loud failure beats a wrapped amount: the guard re-runs on the sum.
    expect(() => addPesewas(pesewas(Number.MAX_SAFE_INTEGER), pesewas(1))).toThrowError(/Pesewas/)
  })
})
