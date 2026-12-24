// Story 2.6 — the + New note composer's static pins (spec 2.6 I/O matrix
// "Composer open" at the markup layer; the action's own gates are pinned in
// actions.test.ts). renderToStaticMarkup only — the repo's no-renderer
// doctrine (add-tag-overlay.test.tsx precedent):
//   - useFormStatus is stubbed through a hoisted holder so the pending CTA
//     arm is pinnable without a Next server;
//   - useEffect does not run on the server, so the pins cover the FIRST paint:
//     no error furniture before a save, and the dialog mounts only while the
//     trigger is open;
//   - the refusal channels are pinned through the PURE deriveAddNoteView (the
//     repo's pure-helper pattern): field errors per input, everything else
//     form-level.
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

const holder = vi.hoisted(() => ({ pending: false }))

vi.mock('react-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-dom')>()
  return {
    ...actual,
    useFormStatus: () => ({ pending: holder.pending, data: null, method: null, action: null }),
  }
})

// The Next-runtime seams the action module imports (headers/cache/auth) so the
// overlay renders without a Next server (the add-tag-overlay.test.tsx
// precedent).
vi.mock('next/headers', () => ({ headers: vi.fn() }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/core/auth', () => ({
  auth: { api: { getSession: vi.fn() } },
  handler: vi.fn(),
}))

import { AddNoteOverlay, AddNoteTrigger, ADD_NOTE_TITLE_ID, deriveAddNoteView } from './add-note-modal'

const PERSON = '507f1f77bcf86cd799439021'

const overlayMarkup = renderToStaticMarkup(
  <AddNoteOverlay personId={PERSON} onClose={() => undefined} titleId={ADD_NOTE_TITLE_ID} />,
)

describe('Add-note composer — the shared primitive\'s contract', () => {
  it('mounts on the UX-DR6 modal: dialog semantics named by its OWN titleId', () => {
    expect(overlayMarkup).toContain('role="dialog"')
    expect(overlayMarkup).toContain('aria-modal="true"')
    // The threaded titleId names the dialog — the profile can already mount
    // the tag dialogs (2.5's enforced disambiguation): distinct ids keep both
    // dialogs' aria-labelledby bindings unambiguous.
    expect(overlayMarkup).toContain(`aria-labelledby="${ADD_NOTE_TITLE_ID}"`)
    expect(overlayMarkup).toContain(`id="${ADD_NOTE_TITLE_ID}"`)
    expect(overlayMarkup).toContain('>New note<')
    // The primitive's scrim + close trio (Cancel rides the footer).
    expect(overlayMarkup).toContain('data-modal-scrim')
    expect(overlayMarkup).toContain('>Cancel<')
  })

  it('the composer is the repo\'s first textarea, riding the body field', () => {
    expect(overlayMarkup).toContain('<textarea')
    expect(overlayMarkup).toContain('name="body"')
    expect(overlayMarkup).toContain('id="note-body"')
    // The label names the input (the FieldError channel's aria-describedby
    // target exists only on a refusal — first paint carries no error furniture).
    expect(overlayMarkup).toContain('>Note<')
    expect(overlayMarkup).not.toContain('role="alert"')
    expect(overlayMarkup).not.toContain('aria-invalid')
  })

  it('the footer pair: secondary Cancel left, primary pending-aware CTA right', () => {
    expect(overlayMarkup).toContain('>Save note<')
    expect(overlayMarkup).toContain('type="submit"')
    // No disabled ATTRIBUTE at first paint (the base class's `disabled:`
    // prefix is chrome, not the attribute).
    expect(overlayMarkup).not.toContain('disabled=""')
    // The pending arm: useFormStatus's pending flips the CTA's copy + lock.
    holder.pending = true
    const pendingMarkup = renderToStaticMarkup(
      <AddNoteOverlay personId={PERSON} onClose={() => undefined} titleId={ADD_NOTE_TITLE_ID} />,
    )
    holder.pending = false
    expect(pendingMarkup).toContain('>Saving…<')
    expect(pendingMarkup).toContain('disabled=""')
  })

  it('starts with no error furniture — nothing is refused before a save', () => {
    expect(overlayMarkup).not.toContain('role="alert"')
    expect(overlayMarkup).not.toContain('note-body-error')
  })
})

describe('deriveAddNoteView — the refusal channels (pure)', () => {
  it('no state (or success) shows nothing', () => {
    expect(deriveAddNoteView(null)).toEqual({ fieldErrors: {}, formLevelMessages: [] })
    expect(deriveAddNoteView({ ok: true, data: { id: 'x' } })).toEqual({
      fieldErrors: {},
      formLevelMessages: [],
    })
  })

  it('a body FieldError rides the per-input channel, not the form-level alert', () => {
    expect(deriveAddNoteView({ ok: false, error: { body: 'Note is required.' } })).toEqual({
      fieldErrors: { body: 'Note is required.' },
      formLevelMessages: [],
    })
  })

  it('every other refusal (session/assembly/server/not-found) is form-level', () => {
    const view = deriveAddNoteView({
      ok: false,
      error: { session: 'Sign in as a staff user to add a note.' },
    })
    expect(view.fieldErrors).toEqual({})
    expect(view.formLevelMessages).toEqual(['Sign in as a staff user to add a note.'])
  })
})

describe('Add-note trigger — the live + New note slot', () => {
  it('renders the full-width primary trigger; the dialog mounts only once opened', () => {
    const markup = renderToStaticMarkup(<AddNoteTrigger personId={PERSON} />)
    expect(markup).toContain('+ New note')
    // The PNG's full-width primary chrome (token classes, no hex).
    expect(markup).toContain('w-full')
    expect(markup).toContain('bg-indigo-700')
    // Closed at first paint: the composer is not mounted (the parent owns the
    // mount/unmount, so every reopen starts from a clean useActionState).
    expect(markup).not.toContain('role="dialog"')
    expect(markup).not.toContain('<textarea')
  })
})
