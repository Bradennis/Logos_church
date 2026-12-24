'use client'

// Story 2.5 — the profile's Add-tag overlay (screen-person-profile.png's
// "+ Add tag" / "Tag Person" triggers) on the shared UX-DR6 primitive, cloning
// the 2.3 chips pattern verbatim: real checkboxes styled as chips (selected =
// the tag's own fill from the app layer's tags join, unselected = card fill +
// line border; sr-only checkbox as the focusable peer so the focus ring rides
// the visible span). The chips open PRE-SELECTED from the person's current
// tags, and save REPLACES tagIds through assignPersonTagsAction (the single
// audited person.tag.assign write); success closes the overlay (the primitive
// contract's CTA close — both surfaces revalidate underneath).
//
// Zone wall (spec 2.5 Always): the tag chrome and vocabulary travel as props —
// this component imports no features/tags. The vocabulary-empty omission is
// the trigger's (the I/O matrix's "No tag vocabulary" row: the PNG's two
// triggers appear only with a vocabulary — no dead Add-tag affordance).
import { useEffect, useState, useActionState } from 'react'
import { useFormStatus } from 'react-dom'
import { Button, type ButtonVariant } from '@/components/ui/button'
import { Modal } from '@/components/ui/modal'
import { assignPersonTagsAction, type AssignPersonTagsResult } from '../actions'

const OVERLAY_TITLE = 'Tag person'
const OVERLAY_SUBTITLE = 'Toggle tags and save — the directory pills and tag counts update.'

// The page's TWO triggers' distinct dialog title ids (the coexistence
// disambiguation recorded at AddTagTrigger below): the header's gold "Tag
// Person" and the Tags section's "+ Add tag" mount from the same profile, so
// their dialogs must never share the primitive's default id="modal-title".
export const TAG_PERSON_TITLE_ID = 'tag-person-dialog-title'
export const ADD_TAG_TITLE_ID = 'add-tag-dialog-title'

const LABEL_CLASS = 'text-xs font-semibold uppercase tracking-wide text-ink-600'
// The unselected chip chrome (the 2.3 duplication NOTE): the tags feature's
// token→class map stays behind the zone wall, so the base chrome literal lives
// here exactly as add-person-modal.tsx owns its own — by design, not drift.
const TAG_CHIP_BASE_CLASS =
  'rounded-pill border border-line bg-card px-3 py-1 text-xs font-semibold text-ink-900'
const FORM_LEVEL_ERROR_CLASS = 'text-sm font-medium text-danger'

/**
 * One chip option: the app layer's tags join resolved to a serializable shape
 * (id, display name, the SELECTED fill class string). Same shape as the Add
 * Person chips — the app layer's buildTagJoin feeds both surfaces.
 */
export interface AddTagOption {
  id: string
  name: string
  selectedClassName: string
}

/** The primary CTA: submits the overlay's form; disabled while pending. */
function SaveCta() {
  const { pending } = useFormStatus()
  return (
    <Button variant="primary" type="submit" disabled={pending}>
      {pending ? 'Saving…' : 'Save tags'}
    </Button>
  )
}

/** The overlay body: open, wired to assignPersonTagsAction. */
export function AddTagOverlay({
  personId,
  currentTagIds,
  tagOptions,
  onClose,
  titleId,
}: {
  personId: string
  /** The person's CURRENT tag ids — the chips open pre-selected on them. */
  currentTagIds: readonly string[]
  /** The live chip vocabulary (app-layer join); empty renders no chips. */
  tagOptions: AddTagOption[]
  onClose: () => void
  /**
   * The dialog header's id (aria-labelledby target) — REQUIRED, not the
   * primitive's stable default: the page's two triggers can coexist open, and
   * distinct ids keep both dialogs' accessible names unambiguous (no
   * duplicate id="modal-title" in the document). The trigger sites pass
   * TAG_PERSON_TITLE_ID / ADD_TAG_TITLE_ID.
   */
  titleId: string
}) {
  const initialState: AssignPersonTagsResult | null = null
  // The chips are real checkboxes (the 2.3 Recorded Decision); the checked set
  // is controlled state PRE-SELECTED from the current tags so the overlay
  // opens on what is already assigned — a handler setState, never an effect.
  // The seed is an INITIALIZER: a currentTagIds change under a mounted
  // overlay (revalidation) would otherwise leave Save replacing from a stale
  // seed — so the trigger keys the mount on currentTagIds (re-mount = fresh
  // seed), not an effect syncing here.
  const [selectedTagIds, setSelectedTagIds] = useState<ReadonlySet<string>>(
    () => new Set(currentTagIds),
  )
  const toggleTag = (id: string) => {
    setSelectedTagIds((previous) => {
      const next = new Set(previous)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  // assignPersonTagsAction takes (personId, tagIds) — not the
  // (prevState, formData) shape useActionState hands a form action — so this
  // closure adapts it: the repeated `tagIds` fields ARE the selection.
  const [state, formAction] = useActionState(
    async (_previous: AssignPersonTagsResult | null, formData: FormData) =>
      assignPersonTagsAction(
        personId,
        Array.from(formData.getAll('tagIds'), (value) => String(value)),
      ),
    initialState,
  )

  useEffect(() => {
    // Success closes the overlay (the directory and the profile revalidate
    // underneath). A prop call, not a setState: the parent owns the mount.
    if (state?.ok) onClose()
  }, [state, onClose])

  // Every refusal this action raises is non-field (session/assembly/server/
  // not-found) — one form-level alert, the 2.3 overlay's channel.
  const failure = state !== null && !state.ok ? state.error : null
  const formLevelMessage =
    failure === null
      ? null
      : 'code' in failure
        ? failure.message
        : Object.values(failure).join(' ')

  return (
    <Modal
      open
      onClose={onClose}
      title={OVERLAY_TITLE}
      subtitle={OVERLAY_SUBTITLE}
      titleId={titleId}
    >
      <form action={(formData: FormData) => formAction(formData)} noValidate className="space-y-4">
        <div role="group" aria-labelledby="add-tag-label">
          <p id="add-tag-label" className={LABEL_CLASS}>
            Tags
          </p>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {tagOptions.map((option) => {
              const selected = selectedTagIds.has(option.id)
              return (
                <label key={option.id} className="cursor-pointer">
                  <input
                    type="checkbox"
                    name="tagIds"
                    value={option.id}
                    checked={selected}
                    onChange={() => toggleTag(option.id)}
                    className="peer sr-only"
                  />
                  {/* The chip chrome + the keyboard focus indication: the
                      sr-only checkbox is the focusable peer, so the focus
                      ring rides the visible span (the Add Person chips'
                      peer-focus-visible pattern — same token classes). */}
                  <span
                    className={`${selected ? option.selectedClassName : TAG_CHIP_BASE_CLASS} peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-200 peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-card`}
                  >
                    {option.name}
                  </span>
                </label>
              )
            })}
          </div>
        </div>

        {formLevelMessage !== null ? (
          <p role="alert" className={FORM_LEVEL_ERROR_CLASS}>
            {formLevelMessage}
          </p>
        ) : null}

        {/* The handoff footer pair: secondary Cancel left, primary CTA right
            (the overlay-add-person.png pattern the other nine modals share). */}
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
 * The PNG's two triggers (the header card's gold "Tag Person" and the Tags
 * section's secondary "+ Add tag"), each mounting its own overlay. The two
 * CAN coexist open — the scrim blocks the mouse but Tab reaches the other
 * trigger — so each trigger carries its OWN titleId (TAG_PERSON_TITLE_ID /
 * ADD_TAG_TITLE_ID): distinct ids keep both dialogs' aria-labelledby
 * bindings unambiguous and the HTML valid (the primitive's default
 * id="modal-title" would DUPLICATE across the two scrims; modal.tsx
 * sanctions titleId for exactly this). Vocabulary-empty renders NOTHING —
 * the honest affordance is absence, never a dead button (the I/O matrix's
 * "No tag vocabulary" row).
 */
export function AddTagTrigger({
  personId,
  currentTagIds,
  tagOptions,
  label,
  variant,
  titleId,
}: {
  personId: string
  currentTagIds: readonly string[]
  tagOptions: AddTagOption[]
  label: string
  variant: ButtonVariant
  /** This trigger's distinct dialog title id (see the constants above). */
  titleId: string
}) {
  const [open, setOpen] = useState(false)
  if (tagOptions.length === 0) return null
  return (
    <>
      <Button variant={variant} onClick={() => setOpen(true)}>
        {label}
      </Button>
      {open ? (
        <AddTagOverlay
          // Keyed on the seed: the overlay's selection is a useState
          // initializer, so a currentTagIds change UNDER a mounted overlay
          // (revalidation) would leave Save REPLACING from a stale seed —
          // the key re-mounts with a fresh seed on any prop change.
          key={currentTagIds.join(',')}
          personId={personId}
          currentTagIds={currentTagIds}
          tagOptions={tagOptions}
          onClose={() => setOpen(false)}
          titleId={titleId}
        />
      ) : null}
    </>
  )
}
