'use client'

// Story 1.4 — the admin shell top bar (handoff "Global shell"): 64px
// indigo-900 bar, wordmark "Logos" left → /dashboard, the 8 nav items
// (active = white text + 4px gold underline, via usePathname + the pure
// isActive matcher), and right: the search pill (a plain GET form to /people
// from Story 2.4 on — no JS of its own) + the 40px avatar. Client component
// because usePathname is; every color/geometry is a token class (AD-12) — the
// single new hex lives in app/globals.css.
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { isActive, NAV_ITEMS } from './nav'

const BAR_CLASS = 'bg-indigo-900'
const INNER_CLASS = 'flex h-[var(--topbar-h)] items-center px-6'
// PNG side-by-side: the wordmark reads at the scale's 24/700 lg size.
const WORDMARK_CLASS = 'text-2xl font-bold text-white'
const NAV_CLASS = 'ml-10 flex h-full items-center'
const ITEM_BASE_CLASS =
  'flex h-full items-center border-b-4 px-3 text-sm'
const ITEM_ACTIVE_CLASS = `${ITEM_BASE_CLASS} border-gold font-semibold text-white`
const ITEM_IDLE_CLASS = `${ITEM_BASE_CLASS} border-transparent text-indigo-200`
const RIGHT_CLASS = 'ml-auto flex items-center gap-4'
// Story 2.4: the pill goes live as a plain GET form to /people (components/ui
// imports no feature code — the form is dumb markup with `name="q"`; the
// people feature parses the param). Enter submits; an empty submit lands on
// the full register (the parse defaults empty q). The token class is frozen
// (e2e/search-pill-css.spec.ts pins bg-search-pill in the built CSS).
// Review fix: the pill is in the tab order now, so focus:outline-none needs a
// replacement indicator — a token focus-visible ring (2.3's G4 precedent: the
// indigo-200 ring class the modals already use, no new hex; on the dark bar it
// is the visible contrast token).
const PILL_CLASS =
  'h-9 w-52 rounded-control bg-search-pill px-3 text-sm text-white placeholder:text-indigo-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-200'
const AVATAR_BASE_CLASS =
  'flex h-10 w-10 items-center justify-center rounded-full text-sm font-semibold text-white'
// Avatar bg read from the PNG: the circle matches the indigo family — reuse
// indigo-500, no second hex (spec 1.4 Design Notes). Neutral (no initials)
// falls back to the darker indigo-700.
const AVATAR_INITIALS_CLASS = 'bg-indigo-500'
const AVATAR_NEUTRAL_CLASS = 'bg-indigo-700'

export function TopNav({ initials }: { initials: string | null }) {
  const pathname = usePathname()
  return (
    <header className={BAR_CLASS}>
      <div className={INNER_CLASS}>
        <Link href="/dashboard" className={WORDMARK_CLASS}>
          Logos
        </Link>
        <nav aria-label="Primary" className={NAV_CLASS}>
          {NAV_ITEMS.map((item) => {
            const active = isActive(pathname, item.href)
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={active ? ITEM_ACTIVE_CLASS : ITEM_IDLE_CLASS}
              >
                {item.label}
              </Link>
            )
          })}
        </nav>
        <div className={RIGHT_CLASS}>
          {/* Recorded decision (spec 2.4 review): the global pill RESETS
              scope — it carries no hidden inputs, so submitting it from a
              filtered /people drops the active filters and lands on the full
              register. The directory toolbar's search form stacks q over the
              active filters instead; two forms, two contracts, by design. */}
          <form action="/people" method="get">
            <input
              type="search"
              name="q"
              placeholder="Search…"
              aria-label="Search"
              className={PILL_CLASS}
            />
          </form>
          <span
            aria-hidden="true"
            className={`${AVATAR_BASE_CLASS} ${
              initials ? AVATAR_INITIALS_CLASS : AVATAR_NEUTRAL_CLASS
            }`}
          >
            {initials ?? ''}
          </span>
        </div>
      </div>
    </header>
  )
}
