'use client'

// Story 2.1 — the UX-DR6 modal primitive (handoff AGENTS.md "Modals": centered,
// scrim, close on Cancel / the primary CTA / outside click). The ONE modal
// mechanism: all ten handoff overlays share it from here (spec 2.1 Code Map —
// no other modal/table/pagination/pill component exists, all greenfield).
//
// The primitive owns the mechanism; the caller owns the affordances:
//   - outside click: the scrim's own handler closes, and ONLY when the click
//     landed on the scrim itself (target === currentTarget) — a click inside
//     the panel is never a close;
//   - Cancel / CTA: the caller's footer buttons call onClose / submit; the
//     footer slot is the caller's because the ten handoff modals each name
//     their own CTA ("Save member", "Publish", "Send to 2,384 members"…) and
//     Add Person swaps its footer for the duplicate step ("Edit details" /
//     "Save anyway").
//
// Deliberately hook-free (class-constants pattern, top-nav/kpi-card precedent)
// so modal.test.tsx can pin the close wiring by direct invocation — the repo's
// no-renderer doctrine — and so a11y pins stay deterministic. The a11y
// contract (spec 2.1 Design Notes): role="dialog" + aria-modal="true" + the
// header as the dialog's accessible name (aria-labelledby → the header id).
// One dialog at a time in v1, so the default title id is a stable constant;
// pass `titleId` if two dialogs ever coexist.
import type { MouseEvent, ReactNode } from 'react'

export const MODAL_TITLE_ID = 'modal-title'

const SCRIM_CLASS = 'fixed inset-0 z-50 flex items-center justify-center bg-ink-900/50 p-4'
const PANEL_CLASS = 'w-full max-w-[520px] rounded-card border border-line bg-card p-6'
const TITLE_CLASS = 'text-2xl font-bold text-ink-900'
const SUBTITLE_CLASS = 'mt-1 text-sm text-ink-600'
const BODY_CLASS = 'mt-5'
const FOOTER_CLASS = 'mt-6 flex items-center justify-between gap-3'

export interface ModalProps {
  /** Rendered only when true — the caller mounts/unmounts to reset state. */
  open: boolean
  /** The close trio's mechanism: scrim click; the caller's Cancel/CTA wire to it. */
  onClose: () => void
  /** The header — the dialog's accessible name. */
  title: string
  subtitle?: string
  /** The header's id (aria-labelledby target); stable default in v1. */
  titleId?: string
  /** The modal's body (the handoff modals' field layouts). */
  children: ReactNode
  /** The footer row: the handoff's Cancel + CTA pair, left/right per PNG. */
  footer?: ReactNode
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  titleId = MODAL_TITLE_ID,
  children,
  footer,
}: ModalProps) {
  if (!open) return null
  return (
    <div
      data-modal-scrim=""
      className={SCRIM_CLASS}
      onClick={(event: MouseEvent<HTMLDivElement>) => {
        // Outside click only: a click that bubbled out of the panel must not
        // close the dialog.
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-modal-panel=""
        className={PANEL_CLASS}
      >
        <h2 id={titleId} className={TITLE_CLASS}>
          {title}
        </h2>
        {subtitle ? <p className={SUBTITLE_CLASS}>{subtitle}</p> : null}
        <div className={BODY_CLASS}>{children}</div>
        {footer ? <div className={FOOTER_CLASS}>{footer}</div> : null}
      </div>
    </div>
  )
}
