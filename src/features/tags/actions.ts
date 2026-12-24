'use server'

// Story 2.3 — the tag + folder Server Actions (AD-3/AD-14): thin actions over
// the testable helpers (queries/schemas/repository), mirroring features/people's
// split — the client never touches the repository or the collision logic. Gate
// spine per action (the people actions.ts precedent):
//   1. session fail-closed — no valid session, named refusal, no write;
//   2. Zod parse — per-field FieldErrors, nothing persists, no transaction;
//   3. Assembly context — resolveAssemblyContext()'s AssemblyError becomes a
//      named refusal carrying its seed-command message;
//   4. the business gate — name collisions resolve against LIVE tags/folders
//      (the partial unique index's E11000 is the backstop, resolving to the
//      SAME named refusal), folder deletes refuse while live tags reference
//      them, deletes are confirm-gated (the affected-member warning must
//      be acknowledged — the I/O matrix's "Warning absent → no delete"),
//      and every update/delete READS the row first: the factory's
//      {_id, assemblyId} filter matches soft-deleted rows too, so a missing
//      or deletedAt-stamped row is a named refusal — a second confirmed
//      delete never re-stamps deletedAt or commits a duplicate audit row.
//      The edit overlay's folderId resolves to a LIVE folder or refuses
//      per-field (never a silent null, never a dangling reference);
//   5. persist through the repository — the factory's mutate(): the write and
//      its audit row commit in ONE transaction, actor = the Staff User id.
//
// Deletes are SOFT (Recorded Decisions): updateById stamps deletedAt (v1
// carries no hard deletes; the factory has no delete surface). Render-time
// filtering makes pills/cards vanish and frees the nameKey (the partial
// unique index); orphan tagIds on person docs stay inert.
//
// Steps' directory-DB awaits are GUARDED: a MongoDB failure returns a NAMED
// NON-FIELD refusal — the action NEVER rejects on the directory DB, so
// useActionState always receives an update. revalidatePath sits OUTSIDE the
// guard. Tag writes revalidate /tags AND /people (the chips and the directory
// pills render from the people route); folder writes revalidate /tags only.
//
// A 'use server' file may export ONLY async functions (plus types): copy
// constants live in schemas.ts so the exported surface stays legal.
import type { ObjectId } from 'mongodb'
import { headers } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { auth } from '@/core/auth'
import { AssemblyError, resolveAssemblyContext } from '@/core/assembly'
import { objectIdFromHexString } from '@/core/db'
import { err, ok, type ActionResult } from '@/core/domain'
import { utcIso } from '@/core/time'
import {
  ensureTagFoldersIndexesOnce,
  ensureTagsIndexesOnce,
  tagFoldersRepository,
  tagsRepository,
} from './repository'
import {
  countLiveTagsInFolder,
  findTagByNameKey,
  findTagFolderByNameKey,
} from './queries'
import {
  TAG_DB_REFUSAL,
  TAG_DELETE_CONFIRM_REFUSAL,
  TAG_FOLDER_DB_REFUSAL,
  TAG_FOLDER_DELETE_CONFIRM_REFUSAL,
  TAG_FOLDER_ID_INVALID_REFUSAL,
  TAG_FOLDER_ID_UNRESOLVED_REFUSAL,
  TAG_FOLDER_NOT_FOUND_REFUSAL,
  TAG_FOLDER_SESSION_REFUSAL,
  TAG_NOT_FOUND_REFUSAL,
  TAG_SESSION_REFUSAL,
  canonicalTagName,
  tagColorSchema,
  tagFolderNameSchema,
  tagFolderNameTakenRefusal,
  tagFolderReferencedRefusal,
  tagNameSchema,
  tagNameTakenRefusal,
  tagSchema,
} from './schemas'

/** The action's result shape (AD-14 ActionResult): success carries the id. */
export type TagActionResult = ActionResult<{ id: string }>

/** Raw string extraction — the schema's trim owns blank handling. */
function formValue(formData: FormData, key: string): string | undefined {
  const value = formData.get(key)
  return typeof value === 'string' ? value : undefined
}

/**
 * The unique-index refusal's shape check (E11000, duplicate key): the driver's
 * MongoServerError carries the numeric code on the error; the feature layer may
 * not import the driver at runtime (Story 1.6's ban), so the check reads the
 * code field itself — a non-11000 throw is re-thrown untouched (the guard turns
 * it into the named refusal).
 */
function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 11000
  )
}

/** Per-field refusals from a parse failure (first message per field wins). */
function fieldErrorsOf(
  error: { issues: ReadonlyArray<{ path: ReadonlyArray<unknown>; message: string }> },
  keys: readonly string[],
): Record<string, string> {
  const fieldErrors: Record<string, string> = {}
  for (const issue of error.issues) {
    const field = String(issue.path[0] ?? '')
    if (keys.includes(field) && fieldErrors[field] === undefined) {
      fieldErrors[field] = issue.message
    }
  }
  return fieldErrors
}

/**
 * The session gate, shared by every action in this module: the Staff User id
 * or null. Each caller returns ITS OWN named refusal copy (the tag and folder
 * surfaces word theirs differently) — the gate itself stays copy-free.
 */
async function sessionActor(): Promise<string | null> {
  const requestHeaders = await headers().catch(() => undefined)
  if (requestHeaders === undefined) return null
  const session = await auth.api.getSession({ headers: requestHeaders }).catch(() => null)
  const actor = session?.user?.id
  return typeof actor === 'string' && actor.length > 0 ? actor : null
}

/**
 * Create a tag (I/O matrix "Create tag"): name + the one required color,
 * audited `tag.create`; the card appears with count 0 (member counts derive
 * from the people aggregation — a fresh tag is referenced by nobody). A
 * collision resolves against LIVE tags only: a soft-deleted tag's name is
 * free, and the partial unique index's E11000 backstop lands on the same
 * named refusal for the race.
 */
export async function createTagAction(
  _prevState: TagActionResult | null,
  formData: FormData,
): Promise<TagActionResult> {
  const actor = await sessionActor()
  if (actor === null) return err({ session: TAG_SESSION_REFUSAL })

  const parsed = tagSchema.safeParse({
    name: formValue(formData, 'name'),
    color: formValue(formData, 'color'),
  })
  if (!parsed.success) {
    return err(fieldErrorsOf(parsed.error, ['name', 'color']))
  }

  let context
  try {
    context = await resolveAssemblyContext()
  } catch (error) {
    if (error instanceof AssemblyError) return err({ assembly: error.message })
    throw error
  }

  const name = parsed.data.name
  const nameKey = canonicalTagName(name)
  let id: string
  try {
    const existing = await findTagByNameKey(context, nameKey)
    if (existing !== null) return err({ name: tagNameTakenRefusal(name) })
    await ensureTagsIndexesOnce()
    id = await tagsRepository().insert(context, actor, 'tag.create', {
      name,
      nameKey,
      color: parsed.data.color,
    })
  } catch (error) {
    if (isDuplicateKeyError(error)) return err({ name: tagNameTakenRefusal(name) })
    return err({ server: TAG_DB_REFUSAL })
  }
  // Outside the guard (the people actions.ts doctrine, verbatim in intent): a
  // revalidation failure is Next cache internals, not the directory DB — it
  // must not masquerade as a save refusal on an already-committed write.
  revalidatePath('/tags')
  revalidatePath('/people')
  return ok({ id })
}

/**
 * Rename/recolor a tag (I/O matrix "Rename/recolor"): `tag.update` audited
 * with before/after snapshots; pills, chips and cards recolor on the next
 * render (revalidate /tags + /people). A name collision in the Assembly —
 * another LIVE tag already carrying the nameKey — is a named refusal;
 * keeping the tag's OWN nameKey is never a collision. The target row is READ
 * first (the factory's {_id, assemblyId} filter matches soft-deleted rows —
 * updating a deleted tag refuses, it never "succeeds"). The folder select
 * submits '' for "No folder", stored as null (the $set-only factory cannot
 * $unset; render paths treat null and absent alike); a non-empty id RESOLVES
 * against the folder collection (the factory scopes by Assembly) — malformed
 * or missing/deleted/foreign is a per-field refusal, never a silent null.
 */
export async function updateTagAction(
  _prevState: TagActionResult | null,
  formData: FormData,
): Promise<TagActionResult> {
  const actor = await sessionActor()
  if (actor === null) return err({ session: TAG_SESSION_REFUSAL })

  const id = formValue(formData, 'id')
  const parsed = tagSchema.safeParse({
    name: formValue(formData, 'name'),
    color: formValue(formData, 'color'),
  })
  if (parsed.success === false || id === undefined) {
    const fieldErrors =
      parsed.success === false ? fieldErrorsOf(parsed.error, ['name', 'color']) : {}
    if (id === undefined) fieldErrors.id = 'Tag id is required.'
    return err(fieldErrors)
  }

  let context
  try {
    context = await resolveAssemblyContext()
  } catch (error) {
    if (error instanceof AssemblyError) return err({ assembly: error.message })
    throw error
  }

  const name = parsed.data.name
  const nameKey = canonicalTagName(name)
  const folderRaw = formValue(formData, 'folderId')

  try {
    const repository = tagsRepository()
    // The liveness gate: missing OR soft-deleted is the same named refusal —
    // a deleted tag's update must never "succeed" against a {_id, assemblyId}
    // filter that still matches the deleted row.
    const target = await repository.findById(context, id)
    if (target === null || target.deletedAt !== undefined) {
      return err({ server: TAG_NOT_FOUND_REFUSAL })
    }

    // The folder select's submitted id resolves HERE: '' = "No folder" (null);
    // a malformed hex or an id resolving to no LIVE folder (missing,
    // soft-deleted, another Assembly's) is a per-field refusal — a dangling
    // folderId must never land on the row.
    let folderId: ObjectId | null = null
    if (folderRaw !== undefined && folderRaw !== '') {
      const parsedFolderId = objectIdFromHexString(folderRaw)
      if (parsedFolderId === null) {
        return err({ folderId: TAG_FOLDER_ID_INVALID_REFUSAL })
      }
      const folder = await tagFoldersRepository().findById(context, folderRaw)
      if (folder === null || folder.deletedAt !== undefined) {
        return err({ folderId: TAG_FOLDER_ID_UNRESOLVED_REFUSAL })
      }
      folderId = parsedFolderId
    }

    const existing = await findTagByNameKey(context, nameKey)
    if (existing !== null && existing._id.toHexString() !== id) {
      return err({ name: tagNameTakenRefusal(name) })
    }
    await ensureTagsIndexesOnce()
    await repository.updateById(context, actor, 'tag.update', id, {
      name,
      nameKey,
      color: parsed.data.color,
      folderId,
    })
  } catch (error) {
    if (isDuplicateKeyError(error)) return err({ name: tagNameTakenRefusal(name) })
    return err({ server: TAG_DB_REFUSAL })
  }
  // Outside the guard: a revalidation failure is Next cache internals, not the
  // directory DB — it must not masquerade as a save refusal.
  revalidatePath('/tags')
  revalidatePath('/people')
  return ok({ id })
}

/**
 * Delete a tag (I/O matrix "Delete tag"): confirm-gated — the affected-member
 * warning the edit overlay shows must be acknowledged (confirm='1' rides the
 * confirm step's form), else a named refusal and NO delete. The row is READ
 * first: the factory's {_id, assemblyId} filter matches soft-deleted rows, so
 * a SECOND confirmed delete refuses (named) — it never re-stamps deletedAt or
 * commits a duplicate `tag.delete` audit row. Soft: updateById stamps
 * deletedAt, audited `tag.delete`; pills vanish at render everywhere, counts
 * update (the board lists live tags only), orphan tagIds stay inert, and the
 * partial unique index frees the nameKey for reuse.
 */
export async function deleteTagAction(
  _prevState: TagActionResult | null,
  formData: FormData,
): Promise<TagActionResult> {
  const actor = await sessionActor()
  if (actor === null) return err({ session: TAG_SESSION_REFUSAL })

  if (formData.get('confirm') !== '1') {
    return err({ confirm: TAG_DELETE_CONFIRM_REFUSAL })
  }
  const id = formValue(formData, 'id')
  if (id === undefined) return err({ id: 'Tag id is required.' })

  let context
  try {
    context = await resolveAssemblyContext()
  } catch (error) {
    if (error instanceof AssemblyError) return err({ assembly: error.message })
    throw error
  }

  try {
    await ensureTagsIndexesOnce()
    const repository = tagsRepository()
    // The liveness gate (the update surface's twin): missing OR deleted is the
    // same named refusal — no second stamp, no duplicate audit row.
    const target = await repository.findById(context, id)
    if (target === null || target.deletedAt !== undefined) {
      return err({ server: TAG_NOT_FOUND_REFUSAL })
    }
    await repository.updateById(context, actor, 'tag.delete', id, {
      deletedAt: utcIso(),
    })
  } catch {
    return err({ server: TAG_DB_REFUSAL })
  }
  // Outside the guard: a revalidation failure is Next cache internals, not the
  // directory DB — it must not masquerade as a save refusal.
  revalidatePath('/tags')
  revalidatePath('/people')
  return ok({ id })
}

/**
 * Create a folder (Recorded Decisions: the sidebar foot's "+ New folder"):
 * name required, unique per Assembly among live folders, audited
 * `tagFolder.create`.
 */
export async function createTagFolderAction(
  _prevState: TagActionResult | null,
  formData: FormData,
): Promise<TagActionResult> {
  const actor = await sessionActor()
  if (actor === null) return err({ session: TAG_FOLDER_SESSION_REFUSAL })

  const parsed = tagFolderNameSchema.safeParse(formValue(formData, 'name'))
  if (!parsed.success) {
    return err(fieldErrorsOf(parsed.error, ['name']))
  }

  let context
  try {
    context = await resolveAssemblyContext()
  } catch (error) {
    if (error instanceof AssemblyError) return err({ assembly: error.message })
    throw error
  }

  const name = parsed.data
  const nameKey = canonicalTagName(name)
  let id: string
  try {
    const existing = await findTagFolderByNameKey(context, nameKey)
    if (existing !== null) return err({ name: tagFolderNameTakenRefusal(name) })
    await ensureTagFoldersIndexesOnce()
    id = await tagFoldersRepository().insert(context, actor, 'tagFolder.create', {
      name,
      nameKey,
    })
  } catch (error) {
    if (isDuplicateKeyError(error)) return err({ name: tagFolderNameTakenRefusal(name) })
    return err({ server: TAG_FOLDER_DB_REFUSAL })
  }
  // Outside the guard: a revalidation failure is Next cache internals, not the
  // directory DB — it must not masquerade as a save refusal.
  revalidatePath('/tags')
  return ok({ id })
}

/**
 * Rename a folder (the folder-row pencil overlay): `tagFolder.rename` audited;
 * a collision with ANOTHER live folder is a named refusal. Sidebar rows and
 * derived counts update on the next render.
 */
export async function renameTagFolderAction(
  _prevState: TagActionResult | null,
  formData: FormData,
): Promise<TagActionResult> {
  const actor = await sessionActor()
  if (actor === null) return err({ session: TAG_FOLDER_SESSION_REFUSAL })

  const id = formValue(formData, 'id')
  const parsed = tagFolderNameSchema.safeParse(formValue(formData, 'name'))
  if (parsed.success === false || id === undefined) {
    const fieldErrors = parsed.success === false ? fieldErrorsOf(parsed.error, ['name']) : {}
    if (id === undefined) fieldErrors.id = 'Folder id is required.'
    return err(fieldErrors)
  }

  let context
  try {
    context = await resolveAssemblyContext()
  } catch (error) {
    if (error instanceof AssemblyError) return err({ assembly: error.message })
    throw error
  }

  const name = parsed.data
  const nameKey = canonicalTagName(name)
  try {
    const existing = await findTagFolderByNameKey(context, nameKey)
    if (existing !== null && existing._id.toHexString() !== id) {
      return err({ name: tagFolderNameTakenRefusal(name) })
    }
    await ensureTagFoldersIndexesOnce()
    await tagFoldersRepository().updateById(context, actor, 'tagFolder.rename', id, {
      name,
      nameKey,
    })
  } catch (error) {
    if (isDuplicateKeyError(error)) return err({ name: tagFolderNameTakenRefusal(name) })
    return err({ server: TAG_FOLDER_DB_REFUSAL })
  }
  // Outside the guard: a revalidation failure is Next cache internals, not the
  // directory DB — it must not masquerade as a save refusal.
  revalidatePath('/tags')
  return ok({ id })
}

/**
 * Delete a folder (the folder overlay's delete section): confirm-gated like
 * tag deletes, and REFUSED while live tags reference it (the named refusal
 * carries the count — the I/O matrix's "Delete with referencing tags → named
 * refusal"). Soft (deletedAt stamped, audited `tagFolder.delete`): the
 * sidebar filters deleted folders at render.
 */
export async function deleteTagFolderAction(
  _prevState: TagActionResult | null,
  formData: FormData,
): Promise<TagActionResult> {
  const actor = await sessionActor()
  if (actor === null) return err({ session: TAG_FOLDER_SESSION_REFUSAL })

  if (formData.get('confirm') !== '1') {
    return err({ confirm: TAG_FOLDER_DELETE_CONFIRM_REFUSAL })
  }
  const id = formValue(formData, 'id')
  if (id === undefined) return err({ id: 'Folder id is required.' })

  let context
  try {
    context = await resolveAssemblyContext()
  } catch (error) {
    if (error instanceof AssemblyError) return err({ assembly: error.message })
    throw error
  }

  try {
    const repository = tagFoldersRepository()
    // The liveness gate: null (missing or another Assembly's — indistinguishable
    // by design) OR deletedAt-stamped is the SAME named refusal — a second
    // confirmed folder delete never re-stamps deletedAt or commits a duplicate
    // `tagFolder.delete` audit row. (A malformed id throws the factory's
    // RepositoryError into the catch below — the named DB refusal.)
    const folder = await repository.findById(context, id)
    if (folder === null || folder.deletedAt !== undefined) {
      return err({ server: TAG_FOLDER_NOT_FOUND_REFUSAL })
    }
    const referencing = await countLiveTagsInFolder(context, id)
    if (referencing > 0) {
      return err({ folder: tagFolderReferencedRefusal(folder.name, referencing) })
    }
    await ensureTagFoldersIndexesOnce()
    await repository.updateById(context, actor, 'tagFolder.delete', id, {
      deletedAt: utcIso(),
    })
  } catch {
    // A malformed/missing id (RepositoryError from the factory) or a directory
    // DB failure: the same named non-field refusal — the promise RESOLVES.
    return err({ server: TAG_FOLDER_DB_REFUSAL })
  }
  // Outside the guard: a revalidation failure is Next cache internals, not the
  // directory DB — it must not masquerade as a save refusal.
  revalidatePath('/tags')
  return ok({ id })
}
