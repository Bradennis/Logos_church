'use client'

// Story 2.6 — the profile's + New note composer (the Notebook section's live
// trigger) on the shared UX-DR6 primitive: the repo's FIRST textarea (the PNG
// carries no New Note overlay — Recorded Decision: the AC owns the behavior
// and the primitive owns the appearance, close trio included). The live
// trigger + open state + conditional mount clone add-tag-overlay.tsx's
// trigger pattern verbatim; useActionState / close-on-success / pending CTA
// clone add-person-modal.tsx's.
//
// Zone wall (spec 2.6 Always): the composer receives serializable props only
// (personId + onClose + titleId) — the timeline stays a server component and
// no cross-feature import exists.
//
// Dialog disambiguation (2.5's enforced pattern): the profile can already
// mount the tag dialogs, so the composer carries its OWN titleId constant —
// two dialogs can coexist without a duplicate id="modal-title" in the
// document.
import { useEffect, useState, useActionState } from 'react'
import { useFormStatus } from 'react-dom'
import { Button } from '@/components/ui/button'
import { Modal } from '@/components/ui/modal'
import { addNoteAction, type AddNoteResult } from '../actions'

const TRIGGER_LABEL = '+ New note'
const OVERLAY_TITLE = 'New note'
const OVERLAY_SUBTITLE =
  'Saved notes are append-only — the timeline keeps every entry, newest first.'
const NOTE_PLACEHOLDER = 'What should the team remember about this member?'

const LABEL_CLASS = 'text-xs font-semibold uppercase tracking-wide text-ink-600'
// The textarea chrome mirrors the input chrome (same tokens): the repo's
// first multi-line field.
const TEXTAREA_CLASS =
  'mt-1.5 w-full rounded-control border border-line bg-page px-3 py-2 text-base text-ink-900 placeholder:text-ink-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200'
const FIELD_ERROR_CLASS = 'mt-1.5 text-sm text-danger'
const FORM_LEVEL_ERROR_CLASS = 'text-sm font-medium text-danger'

/** This composer's distinct dialog title id (the page's other dialogs carry their own). */
export const ADD_NOTE_TITLE_ID = 'add-note-dialog-title'

/**
 * The refusal-field whitelist: the composer's ONLY input is the body, so a
 * FieldErrors key outside it is a form-level refusal (session/assembly/server/
 * not-found) — named, honest, never tied to a nonexistent input (the
 * add-person-modal INPUT_FIELD_KEYS precedent).
 */
const NOTE_FIELD_KEYS: readonly string[] = ['body']

export interface AddNoteFormView {
  /** Per-input field errors (the textarea's aria-invalid channel). */
  fieldErrors: Record<string, string>
  /** Non-input refusals — the form-level alert's copy. */
  formLevelMessages: string[]
}

/**
 * The ActionResult→view derivation, extracted PURE (the repo's pure-helper
 * pattern: deriveAddPersonView) so the composer's reaction to every result
 * shape is pinned DB-free:
 *   - FieldErrors on input fields → the per-input channel;
 *   - non-field keys (session/assembly/server/not-found) → one form-level
 *     alert;
 *   - no state yet (or success) → nothing shown.
 */
export function deriveAddNoteView(state: AddNoteResult | null): AddNoteFormView {
  const failure = state !== null && !state.ok ? state.error : null
  const record: Record<string, string> =
    failure !== null && !('code' in failure) ? failure : {}
  // The split, not the dump: input keys ride the per-input channel, every
  // other key (session/assembly/server/not-found) rides the form-level alert.
  const fieldErrors: Record<string, string> = {}
  const formLevelMessages: string[] = []
  for (const [field, message] of Object.entries(record)) {
    if (NOTE_FIELD_KEYS.includes(field)) fieldErrors[field] = message
    else formLevelMessages.push(message)
  }
  return { fieldErrors, formLevelMessages }
}

/** The primary CTA: submits the composer's form; disabled while pending. */
function SaveCta() {
  const { pending } = useFormStatus()
  return (
    <Button variant="primary" type="submit" disabled={pending}>
      {pending ? 'Saving…' : 'Save note'}
    </Button>
  )
}

/** The composer body: open, wired to addNoteAction. */
export function AddNoteOverlay({
  personId,
  onClose,
  titleId,
}: {
  personId: string
  onClose: () => void
  /** This composer's distinct dialog title id (the constant above). */
  titleId: string
}) {
  const initialState: AddNoteResult | null = null
  // addNoteAction takes (personId, body) — not the (prevState, formData)
  // shape useActionState hands a form action — so this closure adapts it:
  // the `body` field IS the composition (the AddTagOverlay's adapter
  // precedent).
  const [state, formAction] = useActionState(
    async (_previous: AddNoteResult | null, formData: FormData) => {
      const body = formData.get('body')
      return addNoteAction(personId, typeof body === 'string' ? body : '')
    },
    initialState,
  )
  const { fieldErrors, formLevelMessages } = deriveAddNoteView(state)

  useEffect(() => {
    // Success closes the composer (the primitive contract's CTA close — the
    // profile revalidates underneath). A prop call, not a setState: the
    // parent owns the mount.
    if (state?.ok) onClose()
  }, [state, onClose])

  return (
    <Modal
      open
      onClose={onClose}
      title={OVERLAY_TITLE}
      subtitle={OVERLAY_SUBTITLE}
      titleId={titleId}
    >
      <form action={(formData: FormData) => formAction(formData)} noValidate className="space-y-4">
        <div>
          <label htmlFor="note-body" className={LABEL_CLASS}>
            Note
          </label>
          <textarea
            id="note-body"
            name="body"
            rows={5}
            placeholder={NOTE_PLACEHOLDER}
            className={TEXTAREA_CLASS}
            aria-invalid={fieldErrors.body ? true : undefined}
            aria-describedby={fieldErrors.body ? 'note-body-error' : undefined}
          />
          {fieldErrors.body ? (
            <p id="note-body-error" className={FIELD_ERROR_CLASS}>
              {fieldErrors.body}
            </p>
          ) : null}
        </div>

        {formLevelMessages.length > 0 ? (
          <p role="alert" className={FORM_LEVEL_ERROR_CLASS}>
            {formLevelMessages.join(' ')}
          </p>
        ) : null}

        {/* The handoff footer pair: secondary Cancel left, primary CTA right
            (the overlay-add-person.png pattern the other modals share). */}
        <div className="mt-6 flex items-center justify-between gap-3">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <SaveCta />
        </div>
      </form>
    </Modal>
  )
}

/**
 * The Notebook section's live "+ New note" trigger (the PNG's full-width
 * primary) + the composer it mounts. Closed at first paint: the dialog is not
 * mounted, so every reopen starts from a clean useActionState (the parent
 * owns the mount/unmount — the AddTagTrigger pattern).
 */
export function AddNoteTrigger({ personId }: { personId: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="primary" className="w-full" onClick={() => setOpen(true)}>
        {TRIGGER_LABEL}
      </Button>
      {open ? (
        <AddNoteOverlay personId={personId} onClose={() => setOpen(false)} titleId={ADD_NOTE_TITLE_ID} />
      ) : null}
    </>
  )
}
