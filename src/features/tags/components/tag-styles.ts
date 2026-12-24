// Story 2.3 — the token→class map for tags (the spec's Code Map: "token→class
// map lives in features/tags"). The five keys are the pixel-sampled dot keys
// of overlay-new-tag.png; every class names an EXISTING token from
// app/globals.css (AD-12's hex ban — zero hex literals here or anywhere else).
//
// Contrast rule (Recorded Decisions): dark ink on light fills (gold/amber/
// success), white on dark fills (indigo-700/danger) — AGENTS.md's gold+dark-ink
// rule extended for contrast. This module is the tags feature's OWN surface;
// the people feature never imports it (the zone wall) — the app layer composes
// by passing resolved class strings into the directory/pills/chips as props.
import type { TagColor } from '../schemas'

/** Pill chrome shared by the board cards and the directory's pill column. */
export const TAG_PILL_CHROME_CLASS = 'rounded-pill px-3 py-1 text-xs font-semibold'

/** Chip chrome: the same pill footprint, borderless-when-selected. */
export const TAG_CHIP_CHROME_CLASS = 'rounded-pill px-3 py-1 text-xs font-semibold'

// NOTE on the UNSELECTED chip chrome: it deliberately does NOT live here. The
// zone wall forbids the people overlay from importing this module, so
// add-person-modal.tsx owns its own unselected-chrome literal
// (TAG_CHIP_BASE_CLASS) — the duplication is by design, not drift. The
// SELECTED-chrome helper below IS consumed: at the app layer, which resolves
// it into the chips' props (the /people page's tagOptions).

/** The fill class per color key — the picker dots and the fills' source. */
export const TAG_COLOR_BG_CLASS: Record<TagColor, string> = {
  gold: 'bg-gold',
  amber: 'bg-amber',
  success: 'bg-success',
  'indigo-700': 'bg-indigo-700',
  danger: 'bg-danger',
}

/**
 * Fill + contrast text per color key — the one place the token mapping lives.
 * Light fills (gold/amber/success) take dark ink; dark fills (indigo-700/
 * danger) take white (the contrast rule above).
 */
export const TAG_COLOR_FILL_CLASS: Record<TagColor, string> = {
  gold: 'bg-gold text-ink-900',
  amber: 'bg-amber text-ink-900',
  success: 'bg-success text-ink-900',
  'indigo-700': 'bg-indigo-700 text-white',
  danger: 'bg-danger text-white',
}

/** The full pill class string for a tag color (chrome + fill + contrast). */
export function tagPillClassName(color: TagColor): string {
  return `${TAG_PILL_CHROME_CLASS} ${TAG_COLOR_FILL_CLASS[color]}`
}

/**
 * The SELECTED chip class string for a tag color — the tag's own fill riding a
 * real checkbox (Recorded Decisions: "selected = tag-color fill").
 */
export function tagChipSelectedClassName(color: TagColor): string {
  return `${TAG_CHIP_CHROME_CLASS} ${TAG_COLOR_FILL_CLASS[color]}`
}

/** The solid dot class for the color picker (the overlay's five dots). */
export function tagDotClassName(color: TagColor): string {
  return `h-6 w-6 rounded-full ${TAG_COLOR_BG_CLASS[color]}`
}
