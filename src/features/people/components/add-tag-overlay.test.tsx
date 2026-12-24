// Story 2.5 — the Add-tag overlay's static pins (spec 2.5 I/O matrix "Add tag
// save" / "No tag vocabulary" at the markup layer; the action's own gates are
// pinned in actions.test.ts). renderToStaticMarkup only — the repo's
// no-renderer doctrine (add-person-modal.test.tsx precedent):
//   - useFormStatus is stubbed (the one Next-runtime hook the CTA reads);
//   - useEffect does not run on the server, so the pins cover the FIRST paint:
//     the chips open PRE-SELECTED from currentTagIds (the controlled checked
//     state seeds from the prop), and the close-on-success wiring is the
//     action contract's job;
//   - the zone wall: the tag chrome travels as props — and the wall reaches
//     this file too (it lives in features/people, so features/tags stays out
//     of reach): the selected-fill literals below MIRROR the tags feature's
//     token→class map output exactly — the add-person-modal.test.tsx
//     precedent. The real map's wiring is pinned where the app layer sits
//     (people-page.test.ts's buildTagJoin pin, src/ root, outside every zone).
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('react-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-dom')>()
  return {
    ...actual,
    useFormStatus: () => ({ pending: false, data: null, method: null, action: null }),
  }
})

// The Next-runtime seams the action module imports (headers/cache/auth) so the
// overlay renders without a Next server (the people-page.test.ts precedent).
vi.mock('next/headers', () => ({ headers: vi.fn() }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/core/auth', () => ({
  auth: { api: { getSession: vi.fn() } },
  handler: vi.fn(),
}))

import {
  AddTagOverlay,
  AddTagTrigger,
  ADD_TAG_TITLE_ID,
  TAG_PERSON_TITLE_ID,
} from './add-tag-overlay'

const PERSON = '507f1f77bcf86cd799439021'
const TAG_A = '507f1f77bcf86cd799439041'
const TAG_B = '507f1f77bcf86cd799439042'

// The app layer's join shape: id + name + the SELECTED fill. The literals
// MIRROR tagChipSelectedClassName's output exactly (chip chrome + fill +
// contrast); the real map stays behind the zone wall.
const SELECTED_INDIGO = 'rounded-pill px-3 py-1 text-xs font-semibold bg-indigo-700 text-white'
const SELECTED_GOLD = 'rounded-pill px-3 py-1 text-xs font-semibold bg-gold text-ink-900'

const OPTIONS = [
  { id: TAG_A, name: 'Member', selectedClassName: SELECTED_INDIGO },
  { id: TAG_B, name: 'Choir', selectedClassName: SELECTED_GOLD },
]

const overlayMarkup = renderToStaticMarkup(
  <AddTagOverlay
    personId={PERSON}
    currentTagIds={[TAG_B]}
    tagOptions={OPTIONS}
    onClose={() => undefined}
    titleId={TAG_PERSON_TITLE_ID}
  />,
)

describe('Add-tag overlay — the shared primitive\'s contract', () => {
  it('mounts on the UX-DR6 modal: dialog semantics named by the header', () => {
    expect(overlayMarkup).toContain('role="dialog"')
    expect(overlayMarkup).toContain('aria-modal="true"')
    // The threaded titleId names the dialog (the page's two triggers carry
    // DISTINCT ids — no duplicate id="modal-title" when both scrims exist).
    expect(overlayMarkup).toContain(`aria-labelledby="${TAG_PERSON_TITLE_ID}"`)
    expect(overlayMarkup).toContain(`id="${TAG_PERSON_TITLE_ID}"`)
    expect(overlayMarkup).toContain('>Tag person<')
  })

  it('the chips are real checkboxes riding repeated tagIds fields', () => {
    expect(overlayMarkup.match(/name="tagIds"/g)?.length).toBe(2)
    expect(overlayMarkup).toContain(`value="${TAG_A}"`)
    expect(overlayMarkup).toContain(`value="${TAG_B}"`)
    // The footer pair: secondary Cancel left, primary CTA right (the native
    // submit inside the form, useFormStatus context).
    expect(overlayMarkup).toContain('>Cancel<')
    expect(overlayMarkup).toContain('>Save tags<')
    expect(overlayMarkup).toContain('type="submit"')
  })

  it('the chips open PRE-SELECTED on the person\'s current tags', () => {
    // B carries the tag's own fill (selected); A stays on the unselected
    // chrome (card fill + line border) — the 2.3 chips contract, seeded from
    // currentTagIds rather than empty.
    const bInput = overlayMarkup.match(/<input[^>]*value="507f1f77bcf86cd799439042"[^>]*>/)?.[0] ?? ''
    expect(bInput, 'the Choir checkbox exists').not.toBe('')
    expect(bInput).toContain('checked=""')
    const aInput = overlayMarkup.match(/<input[^>]*value="507f1f77bcf86cd799439041"[^>]*>/)?.[0] ?? ''
    expect(aInput).not.toContain('checked')
    expect(overlayMarkup).toContain(SELECTED_GOLD)
    expect(overlayMarkup).toContain('border-line bg-card')
  })

  it('the chips carry the keyboard focus ring (the sr-only peer pattern)', () => {
    // Every chip's visible span is the focusable peer's ring target — the
    // ColorPicker/Add Person peer-focus-visible pattern, both chips.
    expect(overlayMarkup.match(/peer-focus-visible:ring-2/g)?.length).toBe(2)
    expect(overlayMarkup).toContain('peer-focus-visible:ring-indigo-200')
  })

  it('starts with no error furniture — nothing is refused before a save', () => {
    expect(overlayMarkup).not.toContain('role="alert"')
  })

  it('an empty vocabulary renders no chips at all', () => {
    const markup = renderToStaticMarkup(
      <AddTagOverlay
        personId={PERSON}
        currentTagIds={[]}
        tagOptions={[]}
        onClose={() => undefined}
        titleId={TAG_PERSON_TITLE_ID}
      />,
    )
    expect(markup).not.toContain('type="checkbox"')
    expect(markup).not.toContain('name="tagIds"')
  })
})

describe('Add-tag trigger — the vocabulary-empty omission (the I/O matrix)', () => {
  it('renders NOTHING when the vocabulary is empty — no dead Add-tag affordance', () => {
    const markup = renderToStaticMarkup(
      <AddTagTrigger
        personId={PERSON}
        currentTagIds={[]}
        tagOptions={[]}
        label="Tag Person"
        variant="gold"
        titleId={TAG_PERSON_TITLE_ID}
      />,
    )
    expect(markup).toBe('')
  })

  it('renders the gold trigger and mounts the overlay only once opened', () => {
    const markup = renderToStaticMarkup(
      <AddTagTrigger
        personId={PERSON}
        currentTagIds={[TAG_A]}
        tagOptions={OPTIONS}
        label="Tag Person"
        variant="gold"
        titleId={TAG_PERSON_TITLE_ID}
      />,
    )
    expect(markup).toContain('Tag Person')
    expect(markup).toContain('bg-gold')
    // Closed at first paint: the dialog is not mounted (the parent owns the
    // mount/unmount, so every reopen starts from a clean useActionState).
    expect(markup).not.toContain('role="dialog"')
  })

  it('the secondary "+ Add tag" trigger rides the same vocabulary gate', () => {
    const markup = renderToStaticMarkup(
      <AddTagTrigger
        personId={PERSON}
        currentTagIds={[]}
        tagOptions={OPTIONS}
        label="+ Add tag"
        variant="secondary"
        titleId={ADD_TAG_TITLE_ID}
      />,
    )
    expect(markup).toContain('+ Add tag')
    expect(markup).not.toContain('bg-gold')
  })
})
