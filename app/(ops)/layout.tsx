// Story 1.5 — the single sanctioned home of data-theme (FR-3): /ops renders
// dark "Electric Ink" through the frozen [data-theme="dark"] token block in
// app/globals.css; every other route stays light "Midnight Frost". The
// wrapper re-declares the root body's surface classes (app/layout.tsx) so
// the swapped custom properties resolve inside the subtree: the body's own
// bg-page/font-ui/text-ink-900 compute with LIGHT values, and font
// inheritance carries the computed family (not the variable) — so the swap
// only takes effect where the surface classes are re-applied under the
// themed element (spec 1.5 Design Notes).
//
// eslint.config.mjs bans data-theme across app/** with an override for this
// file only (the hex ban survives there); e2e/theming.spec.ts pins the scope
// from both sides (source-scan + lint probe).
export default function OpsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div data-theme="dark" className="min-h-screen bg-page font-ui text-ink-900">
      {children}
    </div>
  )
}
