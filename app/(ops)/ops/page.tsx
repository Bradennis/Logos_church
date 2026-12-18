// Story 1.5 — token-only dark probe: proves the frozen [data-theme="dark"]
// block is live inside the (ops) subtree — surface swap (bg-page/bg-card/
// border-line), the --font-ui swap to Space Grotesk, and the lime/violet
// accents + semantic tones all resolving under the dark tokens. No ops
// content here: Epic 8 (8.3) owns the Ops chrome bar and the timeline /
// welfare ledger / heatmap / prayer wall seen in
// design-handoff/screens/screen-ops-center-remix.png.
// The accent chips reference the dark-only tokens through var(): they have
// no @theme key (they exist only in the dark block), so no named utility is
// generated — an arbitrary-value var() reference keeps the hex ban intact
// (AD-12) and flips with the theme for free.
export default function OpsPage() {
  return (
    <main className="mx-auto max-w-[var(--content-max)] px-8 py-10">
      <h1 className="font-ops text-3xl font-bold text-ink-900">Logos — Ops Center</h1>
      <p className="mt-2 text-ink-600">
        Dark Electric Ink probe — token-only render until Epic 8 fills the Ops Center.
      </p>

      <section className="mt-8 rounded-card border border-line bg-card p-6">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-400">
          Accent chips
        </h2>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <span className="rounded-pill bg-[var(--color-accent-lime)] px-3 py-1 text-xs font-semibold text-[var(--color-page)]">
            lime accent
          </span>
          <span className="rounded-pill bg-[var(--color-accent-violet)] px-3 py-1 text-xs font-semibold text-[var(--color-page)]">
            violet accent
          </span>
        </div>
      </section>

      <section className="mt-6 rounded-card border border-line bg-card p-6">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-400">
          Semantic tones
        </h2>
        <div className="mt-4 flex flex-wrap items-center gap-6 text-sm font-semibold">
          <span className="text-success">success sample</span>
          <span className="text-warning">warning sample</span>
          <span className="text-danger">danger sample</span>
        </div>
      </section>
    </main>
  )
}
