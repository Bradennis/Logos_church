// Story 2.3 — the tags board's read surface: folder + tag listing with derived
// counts, and the tag summaries the Add Person chips and the directory's pill
// column join against. DB-free testable: every function takes the `client`
// seam (the people queries.test.ts fakeWorld pattern) and importing this module
// never connects.
//
// Scoping doctrine (inherited from people/queries.ts): every read is
// Assembly-scoped IN THE QUERY ITSELF — the filter's first field is always the
// context's assemblyId, exactly the factory's structural scope. ids leave this
// module stringified (AD-13): rows carry a hex `id`, never an ObjectId.
//
// Derived, never denormalized (Design Notes): folder counts group ONE live-tags
// read by folderId; member counts are a people aggregation that lives beside
// the people collection it reads (features/people/queries.tagMemberCounts —
// the {assemblyId, tagIds} multikey index is the people feature's), and the
// app layer composes the two. Soft-delete filtering is render-time here: the
// LIVE filter (absent deletedAt) is what makes pills/counters of deleted tags
// vanish everywhere.
//
// No runtime driver import (Story 1.6's ban): the `mongodb` import is
// type-only; the runtime ObjectId surface comes from core/db.
import type { MongoClient, ObjectId } from 'mongodb'
import { objectIdFromHexString } from '@/core/db'
import type { AssemblyContext } from '@/core/assembly'
import { RepositoryError } from '@/core/repositories'
import type { TagColor, TagDocument, TagFolderDocument } from './schemas'
import {
  ensureTagFoldersIndexesOnce,
  ensureTagsIndexesOnce,
  tagFoldersCollection,
  tagsCollection,
} from './repository'

export interface TagQueryOptions {
  /** Resolve through this client instead of the process singleton — the
   * DB-free test seam; importing this module never connects either way. */
  client?: MongoClient
}

// ── Boundary shapes ─────────────────────────────────────────────────────────

/** A sidebar folder row: the live folder + its derived live-tag count. */
export interface TagFolderRow {
  id: string
  name: string
  tagCount: number
}

/** A board card row: a live tag with its optional folder and member count. */
export interface TagRow {
  id: string
  name: string
  color: TagColor
  /** The folder this tag sits in; null = unfoldered. */
  folderId: string | null
  /** People carrying the tag — merged in by the app layer from
   * people/queries.tagMemberCounts; absent when not composed. */
  memberCount?: number
}

/** The chips/pills join row: exactly what a person's tagIds resolve to. */
export interface TagSummary {
  id: string
  name: string
  color: TagColor
}

function requireScopedAssemblyId(ctx: AssemblyContext): ObjectId {
  const assemblyId = objectIdFromHexString(ctx.assemblyId)
  if (assemblyId === null) {
    throw new RepositoryError(
      `assembly context assemblyId "${ctx.assemblyId}" is not a 24-hex ObjectId string — refusing to run a tags query.`,
    )
  }
  return assemblyId
}

/**
 * The Assembly's LIVE tags, nameKey-ascending (deterministic board order):
 * the absent-deletedAt filter is the render-time soft-delete filter, and the
 * {assemblyId, nameKey} partial unique index backs the read. The tags indexes
 * are ensured first (DDL never sits inside a transaction).
 */
async function listLiveTags(
  assemblyId: ObjectId,
  options: TagQueryOptions,
): Promise<TagDocument[]> {
  await ensureTagsIndexesOnce(options.client)
  return tagsCollection(options.client)
    .find({ assemblyId, deletedAt: { $exists: false } }, { sort: { nameKey: 1 } })
    .toArray()
}

// ── The board's listing ─────────────────────────────────────────────────────

/**
 * The sidebar's folder rows with their derived counts (Recorded Decisions:
 * "Folder counts derive from tag.folderId grouping"): ONE live-tags read
 * grouped by folderId, then the live folders (deletedAt absent — folder
 * deletes are soft too) nameKey-ascending. An unfoldered tag counts nowhere;
 * a folder no live tag references reads 0, never a missing row.
 */
export async function listTagFolders(
  ctx: AssemblyContext,
  options: TagQueryOptions = {},
): Promise<TagFolderRow[]> {
  const assemblyId = requireScopedAssemblyId(ctx)
  const tags = await listLiveTags(assemblyId, options)
  const counts = new Map<string, number>()
  for (const tag of tags) {
    if (tag.folderId === undefined || tag.folderId === null) continue
    const hex = tag.folderId.toHexString()
    counts.set(hex, (counts.get(hex) ?? 0) + 1)
  }
  await ensureTagFoldersIndexesOnce(options.client)
  const folders = await tagFoldersCollection(options.client)
    .find({ assemblyId, deletedAt: { $exists: false } }, { sort: { nameKey: 1 } })
    .toArray()
  return folders.map((folder) => ({
    id: folder._id.toHexString(),
    name: folder.name,
    tagCount: counts.get(folder._id.toHexString()) ?? 0,
  }))
}

/**
 * The board's card rows: every live tag (soft-deleted tags are absent — their
 * pills and cards vanish at render), nameKey-ascending. Member counts are NOT
 * composed here (they read the people collection — the app layer merges
 * people/queries.tagMemberCounts into these rows).
 */
export async function listTags(
  ctx: AssemblyContext,
  options: TagQueryOptions = {},
): Promise<TagRow[]> {
  const assemblyId = requireScopedAssemblyId(ctx)
  const tags = await listLiveTags(assemblyId, options)
  return tags.map((tag) => ({
    id: tag._id.toHexString(),
    name: tag.name,
    color: tag.color,
    folderId: tag.folderId === undefined || tag.folderId === null ? null : tag.folderId.toHexString(),
  }))
}

/**
 * The chips/pills join source (the households-join doctrine, tags side): every
 * live tag's id → display name + color, so a person's tagIds resolve at the
 * app layer with ONE indexed read per page. Deleted tags are absent here,
 * which is exactly why an orphan tagId renders no pill (inert) and a deleted
 * tag's pill vanishes everywhere at once.
 */
export async function listTagSummaries(
  ctx: AssemblyContext,
  options: TagQueryOptions = {},
): Promise<TagSummary[]> {
  const assemblyId = requireScopedAssemblyId(ctx)
  const tags = await listLiveTags(assemblyId, options)
  return tags.map((tag) => ({
    id: tag._id.toHexString(),
    name: tag.name,
    color: tag.color,
  }))
}

// ── Resolution reads (the actions' collision + referenced gates) ────────────

/**
 * Tag resolution by canonical name key among LIVE tags: exact equality on the
 * {assemblyId, nameKey} partial-unique shape, scoped to the Assembly. Null
 * when no live tag carries the name — a soft-deleted tag's nameKey is FREE, so
 * this read never collides with a deleted row.
 */
export async function findTagByNameKey(
  ctx: AssemblyContext,
  nameKey: string,
  options: TagQueryOptions = {},
): Promise<TagDocument | null> {
  const assemblyId = requireScopedAssemblyId(ctx)
  await ensureTagsIndexesOnce(options.client)
  return tagsCollection(options.client).findOne({ assemblyId, nameKey, deletedAt: { $exists: false } })
}

/** The folder twin: live folders by canonical name key, or null. */
export async function findTagFolderByNameKey(
  ctx: AssemblyContext,
  nameKey: string,
  options: TagQueryOptions = {},
): Promise<TagFolderDocument | null> {
  const assemblyId = requireScopedAssemblyId(ctx)
  await ensureTagFoldersIndexesOnce(options.client)
  return tagFoldersCollection(options.client).findOne({
    assemblyId,
    nameKey,
    deletedAt: { $exists: false },
  })
}

/**
 * The folder-delete gate's read half (I/O matrix "Delete with referencing
 * tags → named refusal"): how many LIVE tags reference this folder. The
 * {assemblyId, folderId} index backs it; the count names the refusal.
 */
export async function countLiveTagsInFolder(
  ctx: AssemblyContext,
  folderId: string,
  options: TagQueryOptions = {},
): Promise<number> {
  const assemblyId = requireScopedAssemblyId(ctx)
  const objectId = objectIdFromHexString(folderId)
  if (objectId === null) {
    throw new RepositoryError(
      `folder id "${folderId}" is not a valid 24-hex ObjectId — refusing the referenced-tag count.`,
    )
  }
  await ensureTagsIndexesOnce(options.client)
  return tagsCollection(options.client).countDocuments({
    assemblyId,
    folderId: objectId,
    deletedAt: { $exists: false },
  })
}
