// Story 2.1 — the UX-DR6 modal primitive's pins (spec 2.1 Design Notes' a11y
// contract + the handoff "Modals" close-on-outside-click behavior). Two
// techniques, both established here:
//   - DIRECT INVOCATION for the close wiring: Modal is hook-free by contract
//     (the class-constants pattern), so the test calls it as a plain function
//     and invokes the scrim's own onClick with a synthetic event — the real
//     wiring, no renderer, no DOM (the repo's no-renderer doctrine);
//   - renderToStaticMarkup for the markup pins (top-nav.test.tsx precedent):
//     dialog semantics, the header as the accessible name, footer slot.
import { renderToStaticMarkup } from 'react-dom/server'
import type { MouseEvent, ReactElement } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { MODAL_TITLE_ID, Modal, type ModalProps } from './modal'

type ScrimProps = {
  onClick: (event: MouseEvent<HTMLDivElement>) => void
  children: ReactElement
}

function modalElement(overrides: Partial<ModalProps> = {}): ReactElement | null {
  return Modal({
    open: true,
    onClose: () => undefined,
    title: 'Add person',
    children: null,
    ...overrides,
  })
}

function scrimProps(element: ReactElement | null): ScrimProps {
  expect(element, 'the modal rendered an element').not.toBeNull()
  return (element as unknown as ReactElement<ScrimProps>).props
}

function syntheticClick(target: object, currentTarget: object): MouseEvent<HTMLDivElement> {
  return { target, currentTarget } as unknown as MouseEvent<HTMLDivElement>
}

describe('Modal — open gate', () => {
  it('renders nothing when closed (the caller unmounts to reset state)', () => {
    expect(renderToStaticMarkup(Modal({ open: false, onClose: () => undefined, title: 'T', children: null }))).toBe('')
  })

  it('renders the scrim + panel when open', () => {
    const markup = renderToStaticMarkup(modalElement())
    expect(markup).toContain('data-modal-scrim')
    expect(markup).toContain('data-modal-panel')
  })
})

describe('Modal — the close trio\'s mechanism', () => {
  it('a click that landed ON the scrim closes', () => {
    const onClose = vi.fn()
    const props = scrimProps(modalElement({ onClose }))
    const scrim = {}
    props.onClick(syntheticClick(scrim, scrim))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('a click that bubbled out of the panel never closes', () => {
    const onClose = vi.fn()
    const props = scrimProps(modalElement({ onClose }))
    // target inside the panel !== currentTarget (the scrim) → not an outside click.
    props.onClick(syntheticClick({}, {}))
    expect(onClose).not.toHaveBeenCalled()
  })
})

describe('Modal — markup + a11y contract', () => {
  it('the panel is a modal dialog named by its header', () => {
    const markup = renderToStaticMarkup(modalElement({ title: 'Add person' }))
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain(`aria-labelledby="${MODAL_TITLE_ID}"`)
    expect(markup).toContain(`id="${MODAL_TITLE_ID}"`)
    expect(markup).toContain('>Add person<')
  })

  it('the subtitle renders under the header when given', () => {
    const markup = renderToStaticMarkup(modalElement({ subtitle: 'New member record' }))
    expect(markup).toContain('New member record')
  })

  it('omits the subtitle element entirely when absent', () => {
    const markup = renderToStaticMarkup(modalElement())
    // No subtitle → no second text paragraph in the header area; the body div
    // is the only child besides h2 and the (absent) footer.
    expect(markup.match(/<p\b/g)).toBeNull()
  })

  it('renders the footer slot only when the caller supplies one', () => {
    expect(renderToStaticMarkup(modalElement())).not.toContain('<footer')
    const withFooter = renderToStaticMarkup(
      modalElement({ footer: <button type="button">Save member</button> }),
    )
    expect(withFooter).toContain('Save member')
  })

  it('honors a custom titleId (two dialogs could coexist)', () => {
    const markup = renderToStaticMarkup(modalElement({ titleId: 'custom-title' }))
    expect(markup).toContain('aria-labelledby="custom-title"')
    expect(markup).toContain('id="custom-title"')
    expect(markup).not.toContain(MODAL_TITLE_ID)
  })

  it('uses only token classes (the scrim/panel carry no hex — AD-12)', () => {
    const markup = renderToStaticMarkup(modalElement())
    expect(markup).toContain('bg-ink-900/50')
    expect(markup).not.toMatch(/#[0-9a-fA-F]{3,8}/)
  })
})
