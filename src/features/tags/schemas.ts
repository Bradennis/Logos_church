// Story 2.3 — the tag validation contract (AD-14), mirroring the households
// contract (features/people/schemas.ts): one Zod schema + the document model +
// the canonical name key, imported by the actions, the queries and the
// components so they cannot disagree. `tags` and `tagFolders` are Story 1.6's
// factory collections: both documents clear the DomainDocument floor
// (assemblyId + _id are the factory's, AD-4).
//
// The five colors (Recorded Decisions, 2026-12-23) are token-derived from
// pixel-sampled overlay-new-tag.png dots — gold #D9A22B, indigo-700 #2E3594,
// success #4E9F6B, danger #B0472F, amber #E4B33C — all EXISTING tokens
// (app/globals.css), zero new hex: the keys name the tokens, and the
// token→class map lives beside them (components/tag-styles.ts). One color is
// required at creation (the picker's refusal channel).
//
// Names resolve case-insensitively through the canonical lowercase key
// (canonicalTagName — NFC included, the households precedent): the unique
// {assemblyId, nameKey} index is PARTIAL (absent deletedAt) so a soft-deleted
// tag's name is freed for reuse while live names stay unique.
import type { ObjectId } from 'mongodb'
import { z } from 'zod'
import type { DomainDocument } from '@/core/repositories'

// ── The five colors (Recorded Decisions) ────────────────────────────────────
// Exactly the pixel-sampled dot keys, in the handoff's left-to-right order.
// The array order IS the picker's order — the overlay renders it verbatim.
export const TAG_COLORS = ['gold', 'indigo-700', 'success', 'danger', 'amber'] as const

export type TagColor = (typeof TAG_COLORS)[number]

// ── Name + color input contract ─────────────────────────────────────────────
// Required, trimmed, non-empty — blank is a field refusal, never a silent
// create (the I/O matrix's "Blank name or missing color → field refusal").
export const tagNameSchema = z
  .string({ error: 'Tag name is required.' })
  .trim()
  .min(1, 'Tag name is required.')

export const tagColorSchema = z.enum(TAG_COLORS, {
  error: 'Pick one of the five tag colors.',
})

/** The New Tag modal's parsed input: name + the one required color. */
export const tagSchema = z.object({
  name: tagNameSchema,
  color: tagColorSchema,
})

export type TagInput = z.infer<typeof tagSchema>

/** The folder twin's copy — a folder name is the same contract, its words. */
export const tagFolderNameSchema = z
  .string({ error: 'Folder name is required.' })
  .trim()
  .min(1, 'Folder name is required.')

/** Per-field messages (AD-14 FieldErrors shape). */
export type TagFieldErrors = Partial<Record<keyof TagInput, string>>

// ── Document model ──────────────────────────────────────────────────────────

/**
 * A stored `tags` document. `name` is the display form as typed (trimmed);
 * `nameKey` the canonical lowercase key the PARTIAL unique
 * {assemblyId, nameKey} index enforces among LIVE tags (absent deletedAt), so
 * a soft-deleted name frees for reuse. `folderId` is optional and null means
 * explicitly unfoldered — the factory's correct-only updateById $sets and
 * cannot $unset, so "No folder" in the edit overlay stores null (render paths
 * treat null, undefined and absent alike). `deletedAt` is the UTC ISO instant
 * of the soft delete (v1 carries no hard deletes); live rows lack the field.
 */
export interface TagDocument extends DomainDocument {
  name: string
  nameKey: string
  color: TagColor
  folderId?: ObjectId | null
  /** UTC ISO (utcIso) — present exactly on soft-deleted tags. */
  deletedAt?: string
}

/**
 * A stored `tagFolders` document (Recorded Decisions): an owned collection,
 * name unique per Assembly through the same canonical-key contract. Folder
 * deletes are soft too (v1's no-hard-deletes floor), hence deletedAt + the
 * partial unique index; the sidebar filters deleted folders at render.
 */
export interface TagFolderDocument extends DomainDocument {
  name: string
  nameKey: string
  deletedAt?: string
}

// ── Canonicalization (the case-insensitive name contract) ───────────────────

/**
 * The stored/matched form of a tag name: trimmed + NFC-normalized +
 * lowercased — the canonical key (nameKey) the partial unique
 * {assemblyId, nameKey} index enforces, so "Prayer chain" and "prayer CHAIN"
 * are ONE tag per Assembly. NFC is part of the canonical form (the
 * households precedent): a decomposed paste must mint ONE nameKey or the
 * case-insensitive uniqueness intent defeats itself.
 */
export function canonicalTagName(value: string): string {
  return value.trim().normalize('NFC').toLowerCase()
}

/** The folder twin — same canonical form, same contract. */
export function canonicalTagFolderName(value: string): string {
  return canonicalTagName(value)
}

// ── Copy constants ──────────────────────────────────────────────────────────
// Beside the schema they accompany (the people schemas.ts precedent) so the
// actions and the overlays cannot disagree. Session refusals are NAMED
// (fail-closed, no write); the DB refusal is a named non-field refusal whose
// promise RESOLVES (the I/O matrix's DB-failure row). The ErrorCode enum is
// totality-pinned and untouched by this story.
export const TAG_SESSION_REFUSAL = 'Sign in as a staff user to manage tags.'
export const TAG_FOLDER_SESSION_REFUSAL = 'Sign in as a staff user to manage tag folders.'
export const TAG_DB_REFUSAL =
  'The directory database could not complete the tag change — please try again.'
export const TAG_FOLDER_DB_REFUSAL =
  'The directory database could not complete the tag-folder change — please try again.'

/** The confirm gate's refusal: a tag delete needs the warning acknowledged. */
export const TAG_DELETE_CONFIRM_REFUSAL =
  'Confirm the delete step first — the affected-member warning must be acknowledged before a tag is deleted.'

/** The folder delete's confirm gate (same contract, folder words). */
export const TAG_FOLDER_DELETE_CONFIRM_REFUSAL =
  'Confirm the delete step first before deleting a tag folder.'

/**
 * The liveness gate's refusal (tag side): the factory's {_id, assemblyId}
 * filter matches soft-deleted rows too, so update/delete READ the row first —
 * missing OR deletedAt-stamped is the same named non-field refusal (a second
 * confirmed delete must not re-stamp deletedAt or commit a duplicate audit
 * row).
 */
export const TAG_NOT_FOUND_REFUSAL =
  'That tag no longer exists — it may have been deleted already.'

/** The folder twin's liveness refusal (folder delete / folder-id resolution). */
export const TAG_FOLDER_NOT_FOUND_REFUSAL =
  'That tag folder no longer exists — it may have been deleted already.'

/**
 * The edit overlay's folder select: a non-empty submitted id that is not a
 * valid 24-hex ObjectId — a FIELD refusal (folderId), never a silent null
 * (the delete paths refuse malformed ids through the factory; the select
 * refuses them per-field).
 */
export const TAG_FOLDER_ID_INVALID_REFUSAL =
  'The selected folder is not a valid folder id — pick a folder from the list.'

/**
 * The edit overlay's folder select: the id parses, but resolves to no LIVE
 * folder in this Assembly (missing, soft-deleted, or another Assembly's —
 * the factory scopes the read). Field refusal, never a dangling reference.
 */
export const TAG_FOLDER_ID_UNRESOLVED_REFUSAL =
  'The selected folder no longer exists in this Assembly — pick a folder from the list.'

/**
 * The named collision refusal: a tag (or folder) name already lives in this
 * Assembly. Field-keyed on 'name' so the overlay's per-input channel renders
 * it; the unique index's E11000 backstop resolves to this same copy.
 */
export function tagNameTakenRefusal(name: string): string {
  return `A tag named "${name}" already exists in this Assembly — names are unique per Assembly.`
}

/** The folder twin's collision copy. */
export function tagFolderNameTakenRefusal(name: string): string {
  return `A folder named "${name}" already exists in this Assembly — folder names are unique per Assembly.`
}

/**
 * The folder-delete refusal (I/O matrix "Delete with referencing tags → named
 * refusal"): a folder is refused while live tags reference it — the count is
 * named so the operator knows what to move first.
 */
export function tagFolderReferencedRefusal(name: string, tagCount: number): string {
  return `Folder "${name}" still carries ${tagCount} tag${tagCount === 1 ? '' : 's'} — move or delete them before deleting the folder.`
}
