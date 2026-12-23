// Story 2.1 — the Add Person overlay's static pins (spec 2.1 I/O matrix rows
// "Happy save" / "Exact duplicate" at the markup layer; the action's own
// gates are pinned in actions.test.ts). renderToStaticMarkup only — the
// repo's no-renderer doctrine (top-nav.test.tsx precedent):
//   - useFormStatus is stubbed (the one Next-runtime hook the CTA reads);
//   - useEffect does not run on the server, so the pins cover the FIRST paint
//     (form step) + the presentational DuplicateWarning; the step TRANSITION
//     is the action contract's job (CONFLICT_DUPLICATE → interstitial), pinned
//     where the decision is made;
//   - the slot doctrine (Recorded Decisions OQ-2): the TAGS chips went LIVE
//     with Story 2.3 as real checkboxes (pinned below — omitted only when the
//     vocabulary is empty); no bulk checkboxes remain (2.8); the household
//     slot went LIVE with Story 2.2 as the PNG's text input (pinned as live,
//     inert select gone).
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'

vi.mock('react-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-dom')>()
  return {
    ...actual,
    useFormStatus: () => ({ pending: false, data: null, method: null, action: null }),
  }
})

import type { AddPersonResult } from '../actions'
import { ADD_PERSON_SESSION_REFUSAL } from '../schemas'
import {
  AddPersonModal,
  AddPersonOverlay,
  DuplicateWarning,
  deriveAddPersonView,
} from './add-person-modal'

const overlayMarkup = renderToStaticMarkup(<AddPersonOverlay onClose={() => undefined} />)

describe('Add Person overlay — the shared primitive\'s contract', () => {
  it('mounts on the UX-DR6 modal: dialog semantics named by the header', () => {
    expect(overlayMarkup).toContain('role="dialog"')
    expect(overlayMarkup).toContain('aria-modal="true"')
    expect(overlayMarkup).toContain('aria-labelledby="modal-title"')
    expect(overlayMarkup).toContain('>Add person<')
    expect(overlayMarkup).toContain('New member record · Logos Church database')
  })
})

describe('Add Person overlay — the handoff field layout (overlay-add-person.png)', () => {
  it('renders FIRST/LAST NAME, EMAIL, PHONE + HOUSEHOLD with their labels', () => {
    for (const label of ['First name', 'Last name', 'Email', 'Phone', 'Household']) {
      expect(overlayMarkup).toContain(label)
    }
    expect(overlayMarkup).toContain('name="firstName"')
    expect(overlayMarkup).toContain('name="lastName"')
    expect(overlayMarkup).toContain('name="email"')
    expect(overlayMarkup).toContain('name="phone"')
    expect(overlayMarkup).toContain('type="email"')
    expect(overlayMarkup).toContain('type="tel"')
    expect(overlayMarkup).toContain('placeholder="member@example.com"')
    expect(overlayMarkup).toContain('placeholder="+233 24 000 1122"')
    // Story 2.2: the HOUSEHOLD slot is the PNG's typed text input (the
    // overlay renders a typed value, not a dropdown).
    expect(overlayMarkup).toContain('name="household"')
    expect(overlayMarkup).toContain('placeholder="No household yet"')
    // The label/input pairing: 2.1's slot id was `household-slot`; the live
    // input's id is `household`, so the rendered label's for= must pair with
    // it — a mismatch (label pointing at a nonexistent id) would ship green.
    expect(overlayMarkup).toContain('for="household"')
    expect(overlayMarkup).toContain('id="household"')
    expect(overlayMarkup).not.toContain('household-slot')
  })

  it('wires the handoff footer: secondary Cancel left, primary "Save member" right', () => {
    expect(overlayMarkup).toContain('>Cancel<')
    expect(overlayMarkup).toContain('>Save member<')
    expect(overlayMarkup).toContain('bg-indigo-700')
    // The CTA is a native submit inside the form (useFormStatus context).
    expect(overlayMarkup).toContain('type="submit"')
  })

  it('starts with no error furniture — nothing is refused before a submit', () => {
    expect(overlayMarkup).not.toContain('aria-invalid')
    expect(overlayMarkup).not.toContain('role="alert"')
    expect(overlayMarkup).not.toContain('data-duplicate-warning')
  })

  it('carries no acknowledge flag until the interstitial step mounts it', () => {
    // The action re-checks duplicates whenever the field is ABSENT; the modal
    // mounts it only in the duplicate step (conditional, never value-driven).
    expect(overlayMarkup).not.toContain('name="acknowledge"')
  })
})

describe('Add Person overlay — the slot doctrine (Recorded Decisions OQ-2)', () => {
  it('the household slot is LIVE (Story 2.2): a text input, the inert select gone', () => {
    // The handoff's PNG renders a typed value — the slot submits the typed
    // name (the action's resolve-or-create), so no disabled control remains.
    expect(overlayMarkup).not.toContain('<select')
    const householdTag =
      overlayMarkup.match(/<input\b[^>]*name="household"[^>]*>/)?.[0] ?? ''
    expect(householdTag, 'the household text input exists').not.toBe('')
    // The slot's own tag carries no disabled attribute (the Button class
    // names' `disabled:` variants are styling, not state — scoped check).
    expect(householdTag).not.toContain('disabled')
    expect(overlayMarkup).toContain('placeholder="No household yet"')
    // No 2.1 tooltip copy survives on the live slot.
    expect(overlayMarkup).not.toContain('Households arrive with Story 2.2')
  })

  // Story 2.3 flipped this absence pin: the chips went LIVE. The empty
  // vocabulary still omits the group entirely (the I/O matrix's "Empty tag
  // list" row — no dead interactive controls).
  it('omits the TAGS group entirely when no tags exist', () => {
    expect(overlayMarkup).not.toContain('Tags')
    expect(overlayMarkup).not.toContain('checkbox')
    expect(overlayMarkup).not.toContain('name="tagIds"')
  })

  it('renders the chips as real checkboxes: repeated tagIds fields, unselected chrome on first paint', () => {
    const markup = renderToStaticMarkup(
      <AddPersonOverlay
        onClose={() => undefined}
        tagOptions={[
          {
            id: '507f1f77bcf86cd799439031',
            name: 'Member',
            selectedClassName:
              'rounded-pill px-3 py-1 text-xs font-semibold bg-indigo-700 text-white',
          },
        ]}
      />,
    )
    expect(markup).toContain('Tags')
    expect(markup).toContain('type="checkbox"')
    expect(markup).toContain('name="tagIds"')
    expect(markup).toContain('value="507f1f77bcf86cd799439031"')
    // First paint: nothing selected → the unselected chrome (card fill + line
    // border); the SELECTED fill rides in per option from the app layer's
    // tags join and only rides a checked box.
    expect(markup).toContain('border-line bg-card')
    expect(markup).toContain('>Member</span>')
    expect(markup.match(/name="tagIds"/g)?.length).toBe(1)
  })

  it('a tagIds field error routes to the chips group channel, never a form-level alert', () => {
    // INPUT_FIELD_KEYS carries 'tagIds' now: the group owns a FieldError
    // channel like every input, so a chips refusal never masquerades as a
    // form-level alert.
    const view = deriveAddPersonView({ ok: false, error: { tagIds: 'Pick at most 50 tags.' } }, false)
    expect(view.fieldErrors).toEqual({ tagIds: 'Pick at most 50 tags.' })
    expect(view.formLevelMessages).toEqual([])
  })
})

describe('Add Person overlay — the duplicate interstitial (undesigned step)', () => {
  const MESSAGE =
    'Possible duplicate — an existing member already carries this contact: ' +
    'Ama Mensah (Member · ama@x.com). Saving anyway keeps both records.'

  it('DuplicateWarning is a warning-toned alert naming the matched record', () => {
    const markup = renderToStaticMarkup(<DuplicateWarning message={MESSAGE} />)
    expect(markup).toContain('role="alert"')
    expect(markup).toContain('data-duplicate-warning')
    expect(markup).toContain('Possible duplicate')
    expect(markup).toContain('Ama Mensah')
    expect(markup).toContain('ama@x.com')
    // State warning tokens (spec 2.1 Design Notes) — never hex.
    expect(markup).toContain('border-warning')
    expect(markup).toContain('bg-warning/10')
  })

  it('the overlay\'s initial paint shows the form step, not the interstitial', () => {
    // The step is driven by the derived view (the pure helper below); first
    // paint has no state, so the footer reads "Save member" — not "Save
    // anyway".
    expect(overlayMarkup).not.toContain('Save anyway')
    expect(overlayMarkup).not.toContain('Edit details')
  })
})

describe('deriveAddPersonView — the ActionResult→view derivation (pure, DB-free)', () => {
  const MESSAGE =
    'Possible duplicate — an existing member already carries this contact: ' +
    'Ama Mensah (Member · ama@x.com). Saving anyway keeps both records.'
  const DUPLICATE: AddPersonResult = {
    ok: false,
    error: { code: 'CONFLICT_DUPLICATE', message: MESSAGE },
  }

  it('no state yet: nothing is shown', () => {
    expect(deriveAddPersonView(null, false)).toEqual({
      duplicateMessage: null,
      confirmingDuplicate: false,
      fieldErrors: {},
      formLevelMessages: [],
    })
  })

  it('a CONFLICT_DUPLICATE answer mounts the interstitial; dismissal flips it off and a fresh submission re-arms it', () => {
    const shown = deriveAddPersonView(DUPLICATE, false)
    expect(shown.duplicateMessage).toBe(MESSAGE)
    expect(shown.confirmingDuplicate).toBe(true)
    expect(shown.fieldErrors).toEqual({})
    expect(shown.formLevelMessages).toEqual([])
    // "Edit details" dismisses the CURRENT answer…
    const dismissed = deriveAddPersonView(DUPLICATE, true)
    expect(dismissed.confirmingDuplicate).toBe(false)
    // …and the next submission re-arms the same answer's interstitial — a
    // stale dismissal can never make duplicates unsaveable.
    expect(deriveAddPersonView(DUPLICATE, false).confirmingDuplicate).toBe(true)
  })

  it('input-field FieldErrors route to the per-input channel only', () => {
    const view = deriveAddPersonView(
      {
        ok: false,
        error: { firstName: 'First name is required.', email: 'Enter a valid email address.' },
      },
      false,
    )
    expect(view.fieldErrors).toEqual({
      firstName: 'First name is required.',
      email: 'Enter a valid email address.',
    })
    expect(view.duplicateMessage).toBeNull()
    expect(view.confirmingDuplicate).toBe(false)
    expect(view.formLevelMessages).toEqual([])
  })

  it('a household field error routes to the live input\'s channel (Story 2.2)', () => {
    // INPUT_FIELD_KEYS carries 'household' now: the slot owns a FieldError
    // channel like every input, so a household refusal never masquerades as a
    // form-level alert.
    const view = deriveAddPersonView(
      { ok: false, error: { household: 'Household name is required.' } },
      false,
    )
    expect(view.fieldErrors).toEqual({ household: 'Household name is required.' })
    expect(view.formLevelMessages).toEqual([])
  })

  it('non-field refusals (session, assembly, server) become one form-level alert', () => {
    const session = deriveAddPersonView(
      { ok: false, error: { session: ADD_PERSON_SESSION_REFUSAL } },
      false,
    )
    expect(session.formLevelMessages).toEqual([ADD_PERSON_SESSION_REFUSAL])
    // fieldErrors keeps the raw refusal keys (no input renders them); the
    // form-level alert is the channel that displays them.
    expect(session.fieldErrors).toEqual({ session: ADD_PERSON_SESSION_REFUSAL })
    expect(session.confirmingDuplicate).toBe(false)

    const server = deriveAddPersonView(
      { ok: false, error: { server: 'The directory database could not complete the save.' } },
      false,
    )
    expect(server.formLevelMessages).toEqual([
      'The directory database could not complete the save.',
    ])
  })

  it('the interstitial step mounts the acknowledge hidden field with value "1" — conditionally (source pin)', () => {
    // The no-renderer doctrine: the field's conditional mount is pinned from
    // source — deleting it, or making it value-driven (a controlled input
    // without onChange), would ship with the suite green.
    const source = readFileSync(
      fileURLToPath(new URL('./add-person-modal.tsx', import.meta.url)),
      'utf8',
    )
    expect(source).toMatch(
      /confirmingDuplicate \? \(\s*<input type="hidden" name="acknowledge" value="1" \/>\s*\) : null/,
    )
  })
})

describe('AddPersonModal — the header trigger', () => {
  const markup = renderToStaticMarkup(<AddPersonModal />)

  it('renders the gold "+ Add Person" CTA and nothing else until opened', () => {
    expect(markup).toContain('+ Add Person')
    expect(markup).toContain('bg-gold')
    expect(markup).not.toContain('role="dialog"')
  })
})
