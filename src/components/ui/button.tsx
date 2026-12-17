// Story 1.4 — the four UX-DR3 button variants (handoff "Global shell":
// primary indigo-700 fill/white text, key positive CTA gold #D9A22B with dark
// ink, secondary card fill + line border, danger text). The variant→class map
// is pure and exported so button.test.ts pins it without rendering.
import type { ButtonHTMLAttributes } from 'react'

export type ButtonVariant = 'primary' | 'gold' | 'secondary' | 'danger'

const BASE_CLASS =
  'inline-flex items-center justify-center rounded-control px-4 py-2 text-sm font-semibold transition-colors disabled:pointer-events-none disabled:opacity-60'

const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary: 'bg-indigo-700 text-white hover:bg-indigo-900',
  gold: 'bg-gold text-ink-900 hover:bg-amber',
  secondary: 'border border-line bg-card text-ink-900 hover:bg-frost-100',
  danger: 'bg-transparent text-danger hover:underline',
}

/** Pure composition (base + variant) — the single source for Button's classes. */
export function buttonClasses(variant: ButtonVariant): string {
  return `${BASE_CLASS} ${VARIANT_CLASS[variant]}`
}

export function Button({
  variant,
  className,
  type = 'button',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant: ButtonVariant }) {
  const composed = buttonClasses(variant)
  return (
    <button
      type={type}
      className={className ? `${composed} ${className}` : composed}
      {...rest}
    />
  )
}
