import { describe, expect, it } from 'vitest'
import { buttonClasses, type ButtonVariant } from './button'

const VARIANTS: ButtonVariant[] = ['primary', 'gold', 'secondary', 'danger']

describe('buttonClasses', () => {
  it('maps each UX-DR3 variant to its token classes', () => {
    expect(buttonClasses('primary')).toContain('bg-indigo-700')
    expect(buttonClasses('primary')).toContain('text-white')
    expect(buttonClasses('gold')).toContain('bg-gold')
    expect(buttonClasses('gold')).toContain('text-ink-900')
    expect(buttonClasses('secondary')).toContain('bg-card')
    expect(buttonClasses('secondary')).toContain('border-line')
    expect(buttonClasses('danger')).toContain('text-danger')
  })

  it('keeps every class token-only — no hex literal can reach the bundle', () => {
    for (const variant of VARIANTS) {
      expect(buttonClasses(variant)).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
    }
  })

  it('shares the control geometry across variants', () => {
    for (const variant of VARIANTS) {
      expect(buttonClasses(variant)).toContain('rounded-control')
    }
  })
})
