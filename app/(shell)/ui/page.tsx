import { Button } from '@/components/ui/button'
import { KpiCard } from '@/components/ui/kpi-card'

// Story 1.4 — dev-facing visual test page for the UX-DR3/DR4 primitives. It
// lives under (shell): authenticated-only (the 1.3 crawl auto-derives it, so
// anonymous GETs 3xx to /login), not in the nav, and never a product surface.
// The money strings are static text — core/money.formatCedis arrives in 1.7,
// so no money-render logic exists here (spec 1.4 Always rule). The prefix is
// the root-mandated GH₵ symbol + U+2009 thin space + figure (codepoint-
// verified in the constants below); this comment deliberately never quotes
// that space, so copying prose cannot reintroduce a regular U+0020 space.
const MONEY_GIVING = 'GH₵ 128,540'
const MONEY_TREND = 'GH₵ 1.24M'

export default function UiPage() {
  return (
    <div className="space-y-8">
      <section className="rounded-card border border-line bg-card p-6">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-400">
          Buttons — UX-DR3
        </h2>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button variant="primary">Primary</Button>
          <Button variant="gold">Add Gift</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="danger">Remove</Button>
        </div>
      </section>

      <section>
        <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-400">
          KPI cards — UX-DR4
        </h2>
        <div className="mt-4 grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            label="Giving — November"
            value={MONEY_GIVING}
            money
            delta={{ tone: 'success', text: '▲ 8.2% vs Oct' }}
          />
          <KpiCard
            label="Attendance — Sunday"
            value="1,247"
            delta={{ tone: 'success', text: '▲ 41 vs last wk' }}
          />
          <KpiCard
            label="Volunteers confirmed"
            value="38 / 45"
            delta={{ tone: 'warning', text: '7 slots open' }}
          />
          <KpiCard label="Follow-ups open" value="7" delta={{ tone: 'danger', text: '2 overdue' }} />
        </div>
        <div className="mt-6 grid gap-6 sm:grid-cols-2">
          <KpiCard label="Giving trend — 2026" value={MONEY_TREND} money />
          <KpiCard label="Members" value="2,384" />
        </div>
      </section>
    </div>
  )
}
