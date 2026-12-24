'use client'

// Story 2.3 — the /tags overlays on the shared UX-DR6 primitive (spec Code
// Map: "the New Tag modal reuses the UX-DR6 primitive with the footer-inside-
// form CTA precedent" — the Add Person footer pattern, footer row INSIDE the
// form so the CTA submits natively and useFormStatus sees its form):
//   - New Tag (overlay-new-tag.png, as designed): header "New tag" + subtitle
//     "Tags power search, groups and automation", TAG NAME field, COLOR's five
//     dots (the pixel-sampled token keys, in handoff order), Cancel +
//     "Create tag";
//   - Tag edit (Recorded Decisions: the cards' designed pencil is the only
//     per-card affordance, so the edit surface lives here): name + five dots +
//     folder select + a delete section carrying the affected-count warning and
//     a confirm step (the confirm flag rides the confirmed form, mirroring
//     Add Person's acknowledge precedent);
//   - Folder overlays (Recorded Decisions: the handoff designs NO folder
//     surface, so create = the sidebar foot's "+ New folder", rename/delete =
//     the folder-row pencil opening a small overlay mirroring the pencil
//     language).
//
// The five dots are real radio inputs (sr-only, peer-checked ring): one color
// is required at creation and the action's zod gate is the refusal channel —
// no controlled-input-without-onChange shape anywhere.
import { useEffect, useState, useActionState } from 'react'
import { useFormStatus } from 'react-dom'
import { Button } from '@/components/ui/button'
import { Modal } from '@/components/ui/modal'
import { formatCount } from '@/components/ui/format-count'
import {
  createTagAction,
  createTagFolderAction,
  deleteTagAction,
  deleteTagFolderAction,
  renameTagFolderAction,
  updateTagAction,
  type TagActionResult,
} from '../actions'
import { TAG_COLORS, type TagColor } from '../schemas'
import { tagDotClassName } from './tag-styles'
import type { TagFolderRow, TagRow } from '../queries'

const LABEL_CLASS = 'text-xs font-semibold uppercase tracking-wide text-ink-600'
const INPUT_CLASS =
  'mt-1.5 w-full rounded-control border border-line bg-page px-3 py-2 text-base text-ink-900 placeholder:text-ink-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200'
const FIELD_ERROR_CLASS = 'mt-1.5 text-sm text-danger'
const FORM_LEVEL_ERROR_CLASS = 'text-sm font-medium text-danger'
const WARNING_PANEL_CLASS = 'rounded-control border border-warning bg-warning/10 p-4'
const WARNING_TITLE_CLASS = 'text-sm font-semibold text-ink-900'
const WARNING_BODY_CLASS = 'mt-1 text-sm text-ink-600'

/** The field keys the overlays route to their per-input channel. */
const FIELD_KEYS: readonly string[] = ['name', 'color', 'id']

/**
 * The ActionResult→view derivation (the repo's pure-helper pattern): field
 * keys on known fields route per-input; everything else (session, assembly,
 * confirm, folder, server) is one form-level alert.
 */
export function deriveTagOverlayView(state: TagActionResult | null): {
  fieldErrors: Record<string, string>
  formLevelMessages: string[]
} {
  const failure = state !== null && !state.ok ? state.error : null
  const raw = failure !== null && !('code' in failure) ? failure : {}
  const fieldErrors: Record<string, string> = {}
  const formLevelMessages: string[] = []
  for (const [key, message] of Object.entries(raw)) {
    if (FIELD_KEYS.includes(key)) fieldErrors[key] = message
    else formLevelMessages.push(message)
  }
  return { fieldErrors, formLevelMessages }
}

/** The pending-aware submit CTA (lives INSIDE its form — Add Person's precedent). */
function SubmitCta({ label }: { label: string }) {
  const { pending } = useFormStatus()
  return (
    <Button variant="primary" type="submit" disabled={pending}>
      {pending ? 'Saving…' : label}
    </Button>
  )
}

/** The danger submit CTA for the delete forms (same inside-form contract). */
function DeleteSubmitCta({ label }: { label: string }) {
  const { pending } = useFormStatus()
  return (
    <Button variant="danger" type="submit" disabled={pending}>
      {pending ? 'Deleting…' : label}
    </Button>
  )
}

/** The five-dot color picker: real radios, peer-checked ring, one required. */
function ColorPicker({
  name,
  defaultColor,
  error,
  errorId,
}: {
  name: string
  defaultColor?: TagColor
  error?: string
  errorId: string
}) {
  return (
    <div>
      <p id={`${name}-label`} className={LABEL_CLASS}>
        Color
      </p>
      <div
        role="radiogroup"
        aria-labelledby={`${name}-label`}
        className="mt-2 flex items-center gap-3"
      >
        {TAG_COLORS.map((color) => (
          <label key={color} className="cursor-pointer">
            <input
              type="radio"
              name={name}
              value={color}
              defaultChecked={color === defaultColor}
              className="peer sr-only"
              aria-describedby={error !== undefined ? errorId : undefined}
            />
            <span
              aria-hidden="true"
              className={`block ${tagDotClassName(color)} peer-checked:ring-2 peer-checked:ring-ink-900 peer-checked:ring-offset-2 peer-checked:ring-offset-card peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-200 peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-card`}
            />
          </label>
        ))}
      </div>
      {error !== undefined ? (
        <p id={errorId} className={FIELD_ERROR_CLASS}>
          {error}
        </p>
      ) : null}
    </div>
  )
}

/** The folder select's "No folder" option value — stored as null on save. */
const NO_FOLDER_VALUE = ''

function FolderSelect({
  folders,
  defaultValue,
}: {
  folders: readonly TagFolderRow[]
  defaultValue: string | null
}) {
  return (
    <div>
      <label htmlFor="tag-folder" className={LABEL_CLASS}>
        Folder
      </label>
      <select
        id="tag-folder"
        name="folderId"
        defaultValue={defaultValue ?? NO_FOLDER_VALUE}
        className={INPUT_CLASS}
      >
        <option value={NO_FOLDER_VALUE}>No folder</option>
        {folders.map((folder) => (
          <option key={folder.id} value={folder.id}>
            {folder.name}
          </option>
        ))}
      </select>
    </div>
  )
}

/**
 * The New Tag modal (overlay-new-tag.png, as designed): name + five dots +
 * Cancel/"Create tag". Success closes (the primitive contract's CTA close —
 * the board revalidates underneath); the overlay is mounted only while open,
 * so every reopen starts from a clean useActionState.
 */
export function NewTagOverlay({ onClose }: { onClose: () => void }) {
  const [state, formAction] = useActionState(createTagAction, null)
  const { fieldErrors, formLevelMessages } = deriveTagOverlayView(state)
  useEffect(() => {
    if (state?.ok) onClose()
  }, [state, onClose])

  return (
    <Modal open onClose={onClose} title="New tag" subtitle="Tags power search, groups and automation">
      <form action={formAction} noValidate className="space-y-4">
        <div>
          <label htmlFor="tag-name" className={LABEL_CLASS}>
            Tag name
          </label>
          <input
            id="tag-name"
            name="name"
            type="text"
            className={INPUT_CLASS}
            aria-invalid={fieldErrors.name ? true : undefined}
            aria-describedby={fieldErrors.name ? 'tag-name-error' : undefined}
          />
          {fieldErrors.name ? (
            <p id="tag-name-error" className={FIELD_ERROR_CLASS}>
              {fieldErrors.name}
            </p>
          ) : null}
        </div>
        <ColorPicker name="color" error={fieldErrors.color} errorId="tag-color-error" />
        {formLevelMessages.length > 0 ? (
          <p role="alert" className={FORM_LEVEL_ERROR_CLASS}>
            {formLevelMessages.join(' ')}
          </p>
        ) : null}
        {/* The handoff's footer pair (overlay-new-tag.png): secondary left,
            primary right — inside the form (the footer-inside-form precedent). */}
        <div className="mt-6 flex items-center justify-between gap-3">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <SubmitCta label="Create tag" />
        </div>
      </form>
    </Modal>
  )
}

/** The gold "+ New Tag" trigger + the overlay it mounts. */
export function NewTagTrigger() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="gold" onClick={() => setOpen(true)}>
        + New Tag
      </Button>
      {open ? <NewTagOverlay onClose={() => setOpen(false)} /> : null}
    </>
  )
}

/**
 * The edit overlay (Recorded Decisions): name + five dots + folder select +
 * the delete section carrying the affected-count warning and a confirm step.
 * The confirm flag rides ONLY the confirmed form (the acknowledge precedent),
 * so the action's confirm gate refuses an unacknowledged delete.
 */
export function TagEditOverlay({
  tag,
  folders,
  onClose,
}: {
  tag: TagRow
  folders: readonly TagFolderRow[]
  onClose: () => void
}) {
  const [state, formAction] = useActionState(updateTagAction, null)
  const [deleteState, deleteFormAction] = useActionState(deleteTagAction, null)
  const [deleteArmed, setDeleteArmed] = useState(false)
  const { fieldErrors, formLevelMessages } = deriveTagOverlayView(state)
  const deleteView = deriveTagOverlayView(deleteState)
  useEffect(() => {
    if (state?.ok) onClose()
  }, [state, onClose])
  useEffect(() => {
    if (deleteState?.ok) onClose()
  }, [deleteState, onClose])

  const memberCount = tag.memberCount ?? 0
  const peopleWord = memberCount === 1 ? 'person carries' : 'people carry'
  // The UNARMED warning's participle form — grammatical at 0, 1 and many
  // alike ("the 0 people carrying it" / "the 1 person carrying it"); the
  // armed copy keeps its own verb form above ("1 person carries this tag").
  const carryingWord = memberCount === 1 ? 'person carrying' : 'people carrying'
  return (
    <Modal open onClose={onClose} title="Edit tag" subtitle={tag.name}>
      <form action={formAction} noValidate className="space-y-4">
        <input type="hidden" name="id" value={tag.id} />
        <div>
          <label htmlFor="tag-edit-name" className={LABEL_CLASS}>
            Tag name
          </label>
          <input
            id="tag-edit-name"
            name="name"
            type="text"
            defaultValue={tag.name}
            className={INPUT_CLASS}
            aria-invalid={fieldErrors.name ? true : undefined}
            aria-describedby={fieldErrors.name ? 'tag-edit-name-error' : undefined}
          />
          {fieldErrors.name ? (
            <p id="tag-edit-name-error" className={FIELD_ERROR_CLASS}>
              {fieldErrors.name}
            </p>
          ) : null}
        </div>
        <ColorPicker name="color" defaultColor={tag.color} error={fieldErrors.color} errorId="tag-edit-color-error" />
        <FolderSelect folders={folders} defaultValue={tag.folderId} />
        {formLevelMessages.length > 0 ? (
          <p role="alert" className={FORM_LEVEL_ERROR_CLASS}>
            {formLevelMessages.join(' ')}
          </p>
        ) : null}
        <div className="mt-6 flex items-center justify-between gap-3">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <SubmitCta label="Save changes" />
        </div>
      </form>

      {/* The delete section: the affected-count warning is always visible; the
          confirm step arms before the delete form carries confirm='1'. */}
      <div className={WARNING_PANEL_CLASS} data-tag-delete-warning="">
        <p className={WARNING_TITLE_CLASS}>Delete tag</p>
        <p className={WARNING_BODY_CLASS}>
          {deleteArmed
            ? `Delete "${tag.name}"? ${formatCount(memberCount)} ${peopleWord} this tag — deleting hides it everywhere and frees the name for reuse.`
            : `Deleting hides this tag from the ${formatCount(memberCount)} ${carryingWord} it; the name frees for reuse.`}
        </p>
        {deleteView.formLevelMessages.length > 0 ? (
          <p role="alert" className={`mt-2 ${FORM_LEVEL_ERROR_CLASS}`}>
            {deleteView.formLevelMessages.join(' ')}
          </p>
        ) : null}
        {deleteArmed ? (
          <form action={deleteFormAction} noValidate className="mt-3 flex items-center justify-end gap-3">
            <input type="hidden" name="id" value={tag.id} />
            <input type="hidden" name="confirm" value="1" />
            <Button variant="secondary" onClick={() => setDeleteArmed(false)}>
              Cancel
            </Button>
            <DeleteSubmitCta label="Confirm delete" />
          </form>
        ) : (
          <div className="mt-3 flex items-center justify-end">
            <Button variant="danger" onClick={() => setDeleteArmed(true)}>
              Delete tag
            </Button>
          </div>
        )}
      </div>
    </Modal>
  )
}

/** The cards' designed pencil: opens the edit overlay. */
export function TagEditTrigger({
  tag,
  folders,
}: {
  tag: TagRow
  folders: readonly TagFolderRow[]
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        aria-label={`Edit tag ${tag.name}`}
        data-tag-edit-trigger=""
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-ink-400 hover:bg-frost-100 hover:text-ink-600"
        onClick={() => setOpen(true)}
      >
        <span aria-hidden="true">✎</span>
      </button>
      {open ? <TagEditOverlay tag={tag} folders={folders} onClose={() => setOpen(false)} /> : null}
    </>
  )
}

/**
 * The folder overlay: create (folder=null, the sidebar foot's "+ New folder")
 * or rename (the folder-row pencil). The delete section rides the rename
 * surface and refuses while live tags reference it (the action's named
 * refusal) — confirm-gated like tag deletes.
 */
export function FolderOverlay({
  folder,
  onClose,
}: {
  folder: TagFolderRow | null
  onClose: () => void
}) {
  const saveAction = folder === null ? createTagFolderAction : renameTagFolderAction
  const [state, formAction] = useActionState(saveAction, null)
  const [deleteState, deleteFormAction] = useActionState(deleteTagFolderAction, null)
  const [deleteArmed, setDeleteArmed] = useState(false)
  const { fieldErrors, formLevelMessages } = deriveTagOverlayView(state)
  const deleteView = deriveTagOverlayView(deleteState)
  useEffect(() => {
    if (state?.ok) onClose()
  }, [state, onClose])
  useEffect(() => {
    if (deleteState?.ok) onClose()
  }, [deleteState, onClose])

  return (
    <Modal
      open
      onClose={onClose}
      title={folder === null ? 'New folder' : 'Rename folder'}
      subtitle="Folders group tags in the /tags sidebar"
    >
      <form action={formAction} noValidate className="space-y-4">
        {folder !== null ? <input type="hidden" name="id" value={folder.id} /> : null}
        <div>
          <label htmlFor="folder-name" className={LABEL_CLASS}>
            Folder name
          </label>
          <input
            id="folder-name"
            name="name"
            type="text"
            defaultValue={folder?.name}
            className={INPUT_CLASS}
            aria-invalid={fieldErrors.name ? true : undefined}
            aria-describedby={fieldErrors.name ? 'folder-name-error' : undefined}
          />
          {fieldErrors.name ? (
            <p id="folder-name-error" className={FIELD_ERROR_CLASS}>
              {fieldErrors.name}
            </p>
          ) : null}
        </div>
        {formLevelMessages.length > 0 ? (
          <p role="alert" className={FORM_LEVEL_ERROR_CLASS}>
            {formLevelMessages.join(' ')}
          </p>
        ) : null}
        <div className="mt-6 flex items-center justify-between gap-3">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <SubmitCta label="Save folder" />
        </div>
      </form>

      {folder !== null ? (
        <div className={`mt-6 ${WARNING_PANEL_CLASS}`} data-folder-delete-warning="">
          <p className={WARNING_TITLE_CLASS}>Delete folder</p>
          <p className={WARNING_BODY_CLASS}>
            {deleteArmed
              ? `Delete "${folder.name}"? Folders still carrying tags refuse to delete.`
              : 'Deleting removes this folder from the sidebar; tags referencing it refuse the delete.'}
          </p>
          {deleteView.formLevelMessages.length > 0 ? (
            <p role="alert" className={`mt-2 ${FORM_LEVEL_ERROR_CLASS}`}>
              {deleteView.formLevelMessages.join(' ')}
            </p>
          ) : null}
          {deleteArmed ? (
            <form action={deleteFormAction} noValidate className="mt-3 flex items-center justify-end gap-3">
              <input type="hidden" name="id" value={folder.id} />
              <input type="hidden" name="confirm" value="1" />
              <Button variant="secondary" onClick={() => setDeleteArmed(false)}>
                Cancel
              </Button>
              <DeleteSubmitCta label="Confirm delete" />
            </form>
          ) : (
            <div className="mt-3 flex items-center justify-end">
              <Button variant="danger" onClick={() => setDeleteArmed(true)}>
                Delete folder
              </Button>
            </div>
          )}
        </div>
      ) : null}
    </Modal>
  )
}

/** The sidebar foot's "+ New folder" secondary trigger. */
export function NewFolderTrigger() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="secondary" className="w-full" onClick={() => setOpen(true)}>
        + New folder
      </Button>
      {open ? <FolderOverlay folder={null} onClose={() => setOpen(false)} /> : null}
    </>
  )
}

/** The folder-row pencil: opens the rename/delete overlay. */
export function FolderEditTrigger({ folder }: { folder: TagFolderRow }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        aria-label={`Edit folder ${folder.name}`}
        data-folder-edit-trigger=""
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-ink-400 hover:bg-frost-100 hover:text-ink-600"
        onClick={() => setOpen(true)}
      >
        <span aria-hidden="true">✎</span>
      </button>
      {open ? <FolderOverlay folder={folder} onClose={() => setOpen(false)} /> : null}
    </>
  )
}
