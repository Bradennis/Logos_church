// Story 1.4 — render pin for the UX-DR4 KPI card (step-04 review round): the
// DELTA_CLASS tone map, the money accent toggle, and the delta-absent branch
// were unpinned. renderToStaticMarkup only, per the top-nav.test.tsx precedent.
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { KpiCard, type KpiDeltaTone } from './kpi-card'

describe('KpiCard render', () => {
  it('maps each delta tone to its token class', () => {
    const tones: Array<[KpiDeltaTone, string]> = [
      ['success', 'text-success'],
      ['warning', 'text-warning'],
      ['danger', 'text-danger'],
    ]
    for (const [tone, cls] of tones) {
      const markup = renderToStaticMarkup(
        <KpiCard label="L" value="1" delta={{ text: 'delta', tone }} />,
      )
      expect(markup).toContain(cls)
      expect(markup).toContain('text-[13px]')
    }
  })

  it('takes the money accent only when money is set', () => {
    const money = renderToStaticMarkup(<KpiCard label="L" value="1" money />)
    expect(money).toContain('text-indigo-700')
    const plain = renderToStaticMarkup(<KpiCard label="L" value="1" />)
    expect(plain).toContain('text-ink-900')
    expect(plain).not.toContain('text-indigo-700')
  })

  it('omits the delta line when no delta is given', () => {
    const without = renderToStaticMarkup(<KpiCard label="L" value="1" />)
    const withDelta = renderToStaticMarkup(
      <KpiCard label="L" value="1" delta={{ text: 'delta', tone: 'success' }} />,
    )
    expect(withDelta).toContain('text-[13px]')
    expect(without).not.toContain('text-[13px]')
    // Label and number still render without a delta.
    expect(without).toContain('>L<')
    expect(without).toContain('>1<')
  })
})
