'use client'

// Story 2.1 — the Add Person overlay (FR-4), mounted from /people's header on
// the shared UX-DR6 primitive. Field layout verbatim from
// design-handoff/screens/overlay-add-person.png: FIRST+LAST NAME pair, EMAIL
// full-width, PHONE + HOUSEHOLD side-by-side, Cancel + "Save member" indigo
// CTA, header "Add person". The slot doctrine (Recorded Decisions OQ-2)
// decides the forward-owned elements:
//   - HOUSEHOLD: LIVE with Story 2.2 — a text input per the PNG (the overlay
//     renders a typed value, not a dropdown): the typed name resolves-or-
//     creates the household on save (the action's gate 5); blank = no
//     household (the placeholder carries 2.1's honest slot copy);
//   - TAGS preset chips: LIVE with Story 2.3 (Recorded Decisions) — real
//     checkboxes styled as chips: selected = the tag's own color fill,
//     unselected = card fill + line border. The chip vocabulary rides in as
//     props (the app layer composes the tags join — no cross-feature import);
//     when no tags exist the TAGS group is OMITTED entirely (the I/O matrix's
//     "Empty tag list" row — no dead interactive controls).
//
// The duplicate warn-not-block step (FR-4, undesigned in the handoff —
// spec 2.1 Design Notes): inside the same modal, a warning-toned step naming
// the matched record(s) (name, status, matched contact — the action's message,
// rendered verbatim) with "Save anyway" (primary, re-submits with the
// acknowledge hidden field set to '1') and "Edit details" (back to the form).
// The field inputs stay MOUNTED while the step shows (the `hidden` wrapper),
// so an uncontrolled submit still carries every typed value; the acknowledge
// flag travels as a hidden form field and the action re-checks only when it is
// absent (spec 2.1 Design Notes).
//
// Close-on-success: the primitive contract's CTA close — a successful save
// calls onClose (the directory revalidates underneath); the overlay is mounted
// only while open, so every reopen starts from a clean useActionState.
import { useEffect, useState, useActionState } from 'react'
import { useFormStatus } from 'react-dom'
import { Button } from '@/components/ui/button'
import { Modal } from '@/components/ui/modal'
import { addPersonAction, type AddPersonResult } from '../actions'

const TRIGGER_LABEL = '+ Add Person'
// The handoff's subtitle carries the "Logo" brand placeholder; the root
// AGENTS.md wordmark override ("Logos") applies to body copy that names the
// church's system too.
const OVERLAY_TITLE = 'Add person'
const OVERLAY_SUBTITLE = 'New member record · Logos Church database'
// The honest slot copy 2.1 carried on the inert placeholder: blank = none.
const HOUSEHOLD_PLACEHOLDER = 'No household yet'

const LABEL_CLASS = 'text-xs font-semibold uppercase tracking-wide text-ink-600'
const INPUT_CLASS =
  'mt-1.5 w-full rounded-control border border-line bg-page px-3 py-2 text-base text-ink-900 placeholder:text-ink-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200'
const FIELD_ERROR_CLASS = 'mt-1.5 text-sm text-danger'
// The unselected chip chrome (Recorded Decisions: "unselected = card fill +
// line border"); the SELECTED fill rides in per option from the app layer's
// tags join (the features/tags ↔ features/people zone wall: this component
// never imports the tags feature — class strings are props, like the pills).
const TAG_CHIP_BASE_CLASS =
  'rounded-pill border border-line bg-card px-3 py-1 text-xs font-semibold text-ink-900'
const FORM_LEVEL_ERROR_CLASS = 'text-sm font-medium text-danger'
const WARNING_PANEL_CLASS = 'rounded-control border border-warning bg-warning/10 p-4'
const WARNING_TITLE_CLASS = 'text-sm font-semibold text-ink-900'
const WARNING_BODY_CLASS = 'mt-1 text-sm text-ink-600'

/** The warning-toned duplicate step's content (undesigned — state warning
 * tokens per spec 2.1 Design Notes); presentational, so its markup is
 * statically pinnable. */
export function DuplicateWarning({ message }: { message: string }) {
  return (
    <div role="alert" data-duplicate-warning="" className={WARNING_PANEL_CLASS}>
      <p className={WARNING_TITLE_CLASS}>Possible duplicate</p>
      <p className={WARNING_BODY_CLASS}>{message}</p>
    </div>
  )
}

/** The primary CTA: submits the overlay's form (it lives INSIDE the form, so
 * the native submit needs no form attribute); disabled while pending. */
function SubmitCta({ label }: { label: string }) {
  const { pending } = useFormStatus()
  return (
    <Button variant="primary" type="submit" disabled={pending}>
      {pending ? 'Saving…' : label}
    </Button>
  )
}

function FieldError({ id, message }: { id: string; message: string }) {
  return (
    <p id={id} className={FIELD_ERROR_CLASS}>
      {message}
    </p>
  )
}

/** The overlay's input fields — the per-input error channel. A refused-result
 * key OUTSIDE this list is a form-level refusal (session, assembly, server):
 * named, honest, never tied to a nonexistent input. 'household' joins with
 * Story 2.2 — the live text slot owns a FieldError channel like every input. */
const INPUT_FIELD_KEYS: readonly string[] = [
  'firstName',
  'lastName',
  'email',
  'phone',
  'household',
  'tagIds',
]

export interface AddPersonFormView {
  /** The CONFLICT_DUPLICATE message, when the action refused on a duplicate. */
  duplicateMessage: string | null
  /** The interstitial shows: a duplicate message present, not dismissed. */
  confirmingDuplicate: boolean
  /** Per-input field errors (the overlay's aria-invalid channel). */
  fieldErrors: Record<string, string>
  /** Non-input refusals — the form-level alert's copy. */
  formLevelMessages: string[]
}

/**
 * The ActionResult→view derivation, extracted PURE (the repo's pure-helper
 * pattern: personSubline, directoryRangeText) so the overlay's reaction to
 * every result shape is pinned DB-free:
 *   - a CONFLICT_DUPLICATE answer → the interstitial (until "Edit details"
 *     dismisses the CURRENT answer — a fresh submission re-arms it);
 *   - FieldErrors on input fields → the per-input channel;
 *   - non-field keys (session/assembly/server) → one form-level alert;
 *   - no state yet → nothing shown.
 */
export function deriveAddPersonView(
  state: AddPersonResult | null,
  duplicateDismissed: boolean,
): AddPersonFormView {
  const failure = state !== null && !state.ok ? state.error : null
  const duplicateMessage =
    failure !== null && 'code' in failure && failure.code === 'CONFLICT_DUPLICATE'
      ? failure.message
      : null
  const fieldErrors: Record<string, string> =
    failure !== null && !('code' in failure) ? failure : {}
  const formLevelMessages = Object.entries(fieldErrors)
    .filter(([field]) => !INPUT_FIELD_KEYS.includes(field))
    .map(([, message]) => message)
  return {
    duplicateMessage,
    confirmingDuplicate: duplicateMessage !== null && !duplicateDismissed,
    fieldErrors,
    formLevelMessages,
  }
}

/**
 * One chip option: the app layer's tags join resolved to a serializable shape
 * (id, display name, the SELECTED fill class string from the tags feature's
 * token→class map). The overlay renders the chrome; it never imports tags.
 */
export interface AddPersonTagOption {
  id: string
  name: string
  selectedClassName: string
}

/** The overlay body: open, wired to addPersonAction, two steps. */
export function AddPersonOverlay({
  onClose,
  tagOptions = [],
}: {
  onClose: () => void
  /** The chip vocabulary; empty (the default) omits the TAGS group entirely. */
  tagOptions?: AddPersonTagOption[]
}) {
  const initialState: AddPersonResult | null = null
  const [state, formAction] = useActionState(addPersonAction, initialState)
  // The chips are real checkboxes (Recorded Decisions); the checked set is
  // controlled state so the chip's fill reflects the selection — a handler
  // setState, never an effect.
  const [selectedTagIds, setSelectedTagIds] = useState<ReadonlySet<string>>(new Set())
  const toggleTag = (id: string) => {
    setSelectedTagIds((previous) => {
      const next = new Set(previous)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  // "Edit details" dismisses the CURRENT duplicate interstitial; the flag is
  // re-armed on every fresh submission — in the event handler below, never in
  // an effect (react-hooks/set-state-in-effect). The step itself is DERIVED
  // from the action result by the pure helper above, so no state sync is
  // needed.
  const [duplicateDismissed, setDuplicateDismissed] = useState(false)
  const { duplicateMessage, confirmingDuplicate, fieldErrors, formLevelMessages } =
    deriveAddPersonView(state, duplicateDismissed)

  useEffect(() => {
    // Success closes the overlay (the primitive contract's CTA close — the
    // directory revalidates underneath). A prop call, not a setState: the
    // parent owns the mount/unmount.
    if (state?.ok) onClose()
  }, [state, onClose])

  // Every fresh submission re-arms the interstitial (a dismissal describes
  // the LAST answer, never the next one).
  const submit = (formData: FormData) => {
    setDuplicateDismissed(false)
    formAction(formData)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={OVERLAY_TITLE}
      subtitle={OVERLAY_SUBTITLE}
    >
      <form action={submit} noValidate className="space-y-4">
        {/* The acknowledge flag travels ONLY in the interstitial step: the
            action re-checks duplicates whenever the field is absent (spec
            2.1 Design Notes), so mounting it conditionally — rather than
            as a value-driven hidden input — keeps the same contract with no
            controlled-input-without-onChange shape. */}
        {confirmingDuplicate ? (
          <input type="hidden" name="acknowledge" value="1" />
        ) : null}
        <div hidden={confirmingDuplicate} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="first-name" className={LABEL_CLASS}>
                First name
              </label>
              <input
                id="first-name"
                name="firstName"
                type="text"
                autoComplete="given-name"
                className={INPUT_CLASS}
                aria-invalid={fieldErrors.firstName ? true : undefined}
                aria-describedby={fieldErrors.firstName ? 'first-name-error' : undefined}
              />
              {fieldErrors.firstName ? (
                <FieldError id="first-name-error" message={fieldErrors.firstName} />
              ) : null}
            </div>
            <div>
              <label htmlFor="last-name" className={LABEL_CLASS}>
                Last name
              </label>
              <input
                id="last-name"
                name="lastName"
                type="text"
                autoComplete="family-name"
                className={INPUT_CLASS}
                aria-invalid={fieldErrors.lastName ? true : undefined}
                aria-describedby={fieldErrors.lastName ? 'last-name-error' : undefined}
              />
              {fieldErrors.lastName ? (
                <FieldError id="last-name-error" message={fieldErrors.lastName} />
              ) : null}
            </div>
          </div>

          <div>
            <label htmlFor="email" className={LABEL_CLASS}>
              Email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="member@example.com"
              className={INPUT_CLASS}
              aria-invalid={fieldErrors.email ? true : undefined}
              aria-describedby={fieldErrors.email ? 'email-error' : undefined}
            />
            {fieldErrors.email ? <FieldError id="email-error" message={fieldErrors.email} /> : null}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="phone" className={LABEL_CLASS}>
                Phone
              </label>
              <input
                id="phone"
                name="phone"
                type="tel"
                autoComplete="tel"
                placeholder="+233 24 000 1122"
                className={INPUT_CLASS}
                aria-invalid={fieldErrors.phone ? true : undefined}
                aria-describedby={fieldErrors.phone ? 'phone-error' : undefined}
              />
              {fieldErrors.phone ? <FieldError id="phone-error" message={fieldErrors.phone} /> : null}
            </div>
            <div>
              <label htmlFor="household" className={LABEL_CLASS}>
                Household
              </label>
              {/* Story 2.2: the slot goes live as the PNG's text input — the
                  typed name resolves-or-creates the household on save (the
                  action's gate 5); blank is absence, and the placeholder
                  carries 2.1's honest slot copy. */}
              <input
                id="household"
                name="household"
                type="text"
                placeholder={HOUSEHOLD_PLACEHOLDER}
                className={INPUT_CLASS}
                aria-invalid={fieldErrors.household ? true : undefined}
                aria-describedby={fieldErrors.household ? 'household-error' : undefined}
              />
              {fieldErrors.household ? (
                <FieldError id="household-error" message={fieldErrors.household} />
              ) : null}
            </div>
          </div>

          {/* The TAGS group (Story 2.3): real checkboxes styled as chips —
              selected = the tag's fill, unselected = card fill + line border;
              repeated `tagIds` fields submit the selection. Omitted entirely
              when no tags exist (the I/O matrix's "Empty tag list" row). */}
          {tagOptions.length > 0 ? (
            <div
              role="group"
              aria-labelledby="tags-label"
              aria-describedby={fieldErrors.tagIds ? 'tagIds-error' : undefined}
            >
              <p id="tags-label" className={LABEL_CLASS}>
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
                        aria-describedby={fieldErrors.tagIds ? 'tagIds-error' : undefined}
                      />
                      {/* The chip chrome + the keyboard focus indication: the
                          sr-only checkbox is the focusable peer, so the focus
                          ring rides the visible span (the ColorPicker dots'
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
              {fieldErrors.tagIds ? (
                <FieldError id="tagIds-error" message={fieldErrors.tagIds} />
              ) : null}
            </div>
          ) : null}

          {formLevelMessages.length > 0 ? (
            <p role="alert" className={FORM_LEVEL_ERROR_CLASS}>
              {formLevelMessages.join(' ')}
            </p>
          ) : null}
        </div>

        {confirmingDuplicate && duplicateMessage !== null ? (
          <DuplicateWarning message={duplicateMessage} />
        ) : null}

        {/* The handoff's footer pair (overlay-add-person.png): secondary left,
            primary right. Inside the form so the CTA submits natively and
            useFormStatus sees its form. */}
        <div className="mt-6 flex items-center justify-between gap-3">
          {confirmingDuplicate ? (
            <Button variant="secondary" onClick={() => setDuplicateDismissed(true)}>
              Edit details
            </Button>
          ) : (
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
          )}
          <SubmitCta label={confirmingDuplicate ? 'Save anyway' : 'Save member'} />
        </div>
      </form>
    </Modal>
  )
}

/** The header's gold "+ Add Person" trigger + the overlay it mounts. */
export function AddPersonModal({ tagOptions = [] }: { tagOptions?: AddPersonTagOption[] }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="gold" onClick={() => setOpen(true)}>
        {TRIGGER_LABEL}
      </Button>
      {open ? (
        <AddPersonOverlay onClose={() => setOpen(false)} tagOptions={tagOptions} />
      ) : null}
    </>
  )
}
