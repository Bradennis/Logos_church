// Story 1.7 — the money kernel (epic spine): the branded integer-pesewas
// type and the app's ONLY money renderer. Every money string in every
// surface comes from `formatCedis` — never a hand-typed constant, never a
// local formatter, never `Intl.NumberFormat` (banned in features; the kernel
// renderer hand-rolls grouping so the output is deterministic everywhere).
// Integer math only: pesewas are whole numbers, so sums and the cedi split
// stay exact at every magnitude — no floating-point money math, ever.

declare const pesewasBrand: unique symbol

/**
 * An amount in whole pesewas — the only money type in the app. A branded
 * non-negative safe integer: never forge it with a cast; mint every value
 * through `pesewas()` so the guard runs.
 */
export type Pesewas = number & { readonly [pesewasBrand]: 'Pesewas' }

/**
 * The constructor guard — the only way to mint a `Pesewas`. Rejects
 * negative, non-integer, and non-safe-integer values with a named throw,
 * so the brand is never forged silently.
 */
export function pesewas(value: number): Pesewas {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`Pesewas must be a non-negative safe integer, got: ${String(value)}`)
  }
  return value as Pesewas
}

/**
 * Pesewas addition — exact by construction (integer + integer). The sum is
 * re-guarded, so an overflow past MAX_SAFE_INTEGER throws loudly instead of
 * wrapping into a wrong amount.
 */
export function addPesewas(a: Pesewas, b: Pesewas): Pesewas {
  return pesewas(a + b)
}

// GH₵ (U+20B5 CEDI SIGN) + U+2009 THIN SPACE — the owner-mandated prefix
// (override of the handoff's "$ " placeholder; no `$` anywhere in rendered
// money). The thin space is written as an escape so the source is
// codepoint-verified: a literal thin space is indistinguishable from U+0020
// in most editors.
const MONEY_PREFIX = 'GH₵\u2009'

/** Comma-groups a string of decimal digits (right-to-left groups of three). */
function groupDigits(digits: string): string {
  let grouped = ''
  let sinceSeparator = 0
  for (let i = digits.length - 1; i >= 0; i--) {
    grouped = digits[i] + grouped
    sinceSeparator += 1
    if (sinceSeparator === 3 && i > 0) {
      grouped = `,${grouped}`
      sinceSeparator = 0
    }
  }
  return grouped
}

/**
 * The sole money renderer. Output shape: the GH₵ symbol (U+20B5) + U+2009
 * THIN SPACE + comma-grouped cedis, with two decimals only when the amount
 * is not a whole cedi — 12854000 pesewas renders the figure 128,540 with no
 * decimals; 12854050 renders the same figure with a `.50` tail. The figure
 * examples are deliberately quoted WITHOUT the prefix, and this doc never
 * quotes the prefix itself: copying prose can never smuggle a U+0020 in
 * where the real thin space belongs (the same discipline as the MONEY_PREFIX
 * escape above). The cedi/pesewas split runs on BigInt, so no
 * floating-point division touches money at any magnitude.
 */
export function formatCedis(amount: Pesewas): string {
  const total = BigInt(amount)
  const cedis = total / 100n
  const fractional = total % 100n
  const cedisPart = groupDigits(cedis.toString())
  const decimals = fractional === 0n ? '' : `.${fractional.toString().padStart(2, '0')}`
  return `${MONEY_PREFIX}${cedisPart}${decimals}`
}
