// The only public page (AD-10 allowlist; Story 1.3 enforces the guard).
// Renders OUTSIDE the admin shell — no nav chrome. Handoff conventions only:
// card fill + line border + radius-card on the page background, Sora via the
// root layout's font-ui, primary indigo-700 CTA. Wordmark is "Logos"
// (owner override of the handoff's "Logo" placeholder).
import type { Metadata } from 'next'
import { LoginForm } from '@/features/auth/components/login-form'

export const metadata: Metadata = {
  title: 'Sign in',
  description: 'Staff sign in to Logos ChM.',
}

export default function LoginPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-page px-6 py-12">
      <div className="w-full max-w-[420px]">
        <p className="mb-6 text-center text-2xl font-bold tracking-tight text-indigo-900">
          Logos
        </p>
        <div className="rounded-card border border-line bg-card p-8">
          <h1 className="text-xl font-semibold text-ink-900">Staff sign in</h1>
          <p className="mt-1 text-sm text-ink-600">
            Church staff only — accounts are created by your administrator.
          </p>
          <div className="mt-6">
            <LoginForm />
          </div>
        </div>
      </div>
    </main>
  )
}
