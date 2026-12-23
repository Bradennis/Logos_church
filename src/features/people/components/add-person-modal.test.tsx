// Story 2.1 — the Add Person overlay's static pins (spec 2.1 I/O matrix rows
// "Happy save" / "Exact duplicate" at the markup layer; the action's own
// gates are pinned in actions.test.ts). renderToStaticMarkup only — the
// repo's no-renderer doctrine (top-nav.test.tsx precedent):
//   - useFormStatus is stubbed (the one Next-runtime hook the CTA reads);
//   - useEffect does not run on the server, so the pins cover the FIRST paint
//     (form step) + the presentational DuplicateWarning; the step TRANSITION
//     is the action contract's job (CONFLICT_DUPLICATE → interstitial), pinned
//     where the decision is made;
//   - the slot doctrine (Recorded Decisions OQ-2) is pinned by ABSENCE: no
//     tag chips (2.3), no checkboxes (2.8), household inert until 2.2.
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
  it('the household slot is inert: disabled select with the 2.2 tooltip', () => {
    const selectTag = overlayMarkup.match(/<select\b[^>]*>/)?.[0] ?? ''
    expect(selectTag, 'the household slot select exists').not.toBe('')
    expect(selectTag).toContain('disabled')
    expect(selectTag).toContain('title="Households arrive with Story 2.2"')
    // The inert option label rides in the select's body, not its open tag.
    expect(overlayMarkup).toContain('No household yet')
  })

  it('renders NO tag chips until Story 2.3 (no fictional presets)', () => {
    expect(overlayMarkup).not.toContain('Tags')
    expect(overlayMarkup).not.toContain('checkbox')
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
