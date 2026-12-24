// Story 2.3 — the tag overlays' pure view derivation (the repo's pure-helper
// pattern: deriveAddPersonView in the people overlay's pin file). The helper
// IS the pin surface here — no rendering needed — but the module import
// follows add-person-modal.test.tsx's precedent for a 'use client' module
// (the useFormStatus stub stands by; the actions module imports cleanly under
// vitest exactly as the people overlay's pins prove).
import { describe, expect, it, vi } from 'vitest'

vi.mock('react-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-dom')>()
  return {
    ...actual,
    useFormStatus: () => ({ pending: false, data: null, method: null, action: null }),
  }
})

import { deriveTagOverlayView } from './tag-overlays'

describe('deriveTagOverlayView — the ActionResult→view routing', () => {
  it('null state (nothing submitted yet) yields an empty view', () => {
    expect(deriveTagOverlayView(null)).toEqual({ fieldErrors: {}, formLevelMessages: [] })
  })

  it('an ok state yields an empty view (success closes; the view never shows it)', () => {
    expect(
      deriveTagOverlayView({ ok: true, data: { id: '507f1f77bcf86cd799439031' } }),
    ).toEqual({ fieldErrors: {}, formLevelMessages: [] })
  })

  it('field keys name/color/id route to the per-input channel', () => {
    const view = deriveTagOverlayView({
      ok: false,
      error: {
        name: 'Tag name is required.',
        color: 'Pick one of the five tag colors.',
        id: 'Tag id is required.',
      },
    })
    expect(view.fieldErrors).toEqual({
      name: 'Tag name is required.',
      color: 'Pick one of the five tag colors.',
      id: 'Tag id is required.',
    })
    expect(view.formLevelMessages).toEqual([])
  })

  it('unknown keys (session, assembly, confirm, folder, server) route to the form-level alert', () => {
    // Not tied to a nonexistent input: one alert, in submission order.
    const view = deriveTagOverlayView({
      ok: false,
      error: {
        session: 'Sign in as a staff user to manage tags.',
        assembly: 'ASSEMBLY_ID "X" does not match any assembly — seed one.',
        confirm: 'Confirm the delete step first.',
        folder: 'Folder "Serving" still carries 2 tags.',
        server: 'The directory database could not complete the tag change.',
      },
    })
    expect(view.fieldErrors).toEqual({})
    expect(view.formLevelMessages).toEqual([
      'Sign in as a staff user to manage tags.',
      'ASSEMBLY_ID "X" does not match any assembly — seed one.',
      'Confirm the delete step first.',
      'Folder "Serving" still carries 2 tags.',
      'The directory database could not complete the tag change.',
    ])
  })

  it('a mixed failure splits: the known fields per-input, the rest form-level', () => {
    const view = deriveTagOverlayView({
      ok: false,
      error: { name: 'Tag name is required.', server: 'The directory database refused.' },
    })
    expect(view.fieldErrors).toEqual({ name: 'Tag name is required.' })
    expect(view.formLevelMessages).toEqual(['The directory database refused.'])
  })
})