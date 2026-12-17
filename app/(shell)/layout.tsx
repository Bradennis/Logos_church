import { Suspense } from 'react'
import { headers } from 'next/headers'
import { TopNav } from '@/components/ui/top-nav'
import { sessionInitials } from '@/components/ui/initials'
import { auth } from '@/core/auth'

// Story 1.4 — the admin light shell (spine L190/L222, AD-12): token-only top
// nav + the max-width content wrapper that used to live in the dashboard
// page. /ops and /login live in their own route groups and never inherit this
// chrome; no data-theme is set here (1.5 owns dark).
//
// The avatar is a best-effort decorative read (spec 1.4): under cacheComponents
// a layout's runtime data access must sit behind its own Suspense boundary
// (layout.md "Interaction with loading.js") — and that same boundary is what
// keeps a failed session read from ever breaking the render: the catch falls
// back to the neutral avatar, and 1.3's guard in proxy.ts remains the only
// auth gate. This adds one getSession per authenticated navigation: 1.3's
// recorded prefetch-amplification posture (hardening is 9.4).
async function ShellNav() {
  let initials: string | null = null
  try {
    const session = await auth.api.getSession({ headers: await headers() })
    initials = sessionInitials(session?.user)
  } catch {
    // Dead DB / revoked cookie mid-navigation: neutral avatar, page renders.
    initials = null
  }
  return <TopNav initials={initials} />
}

export default function ShellLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Suspense fallback={<TopNav initials={null} />}>
        <ShellNav />
      </Suspense>
      <main className="mx-auto max-w-[var(--content-max)] px-8 py-10">{children}</main>
    </>
  )
}
