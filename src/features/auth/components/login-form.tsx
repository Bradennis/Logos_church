'use client'

// Token-styled sign-in form (AD-12: semantic token classes only). Client
// state is useActionState + useFormStatus around the Server Action (AD-3);
// validation feedback comes from the shared schema on the server (AD-14), so
// client and server can never disagree.
import { useActionState } from 'react'
import { useFormStatus } from 'react-dom'
import { signInAction } from '../actions'
import type { SignInFieldErrors, SignInResult } from '../schemas'

const initialState: SignInResult | null = null

function fieldErrorsOf(state: SignInResult | null): SignInFieldErrors {
  if (!state || state.ok) return {}
  return 'code' in state.error ? {} : state.error
}

function genericErrorOf(state: SignInResult | null): string | null {
  if (!state || state.ok) return null
  return 'code' in state.error ? state.error.message : null
}

const labelClass = 'text-xs font-semibold uppercase tracking-wide text-ink-600'
const inputClass =
  'mt-1.5 w-full rounded-control border border-line bg-page px-3 py-2 text-base text-ink-900 placeholder:text-ink-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200'

function SubmitButton() {
  const { pending } = useFormStatus()
  return (
    <button
      type="submit"
      disabled={pending}
      className="w-full rounded-control bg-indigo-700 px-4 py-2.5 font-semibold text-white transition-colors hover:bg-indigo-900 disabled:opacity-60"
    >
      {pending ? 'Signing in…' : 'Sign in'}
    </button>
  )
}

export function LoginForm() {
  const [state, formAction] = useActionState(signInAction, initialState)
  const fieldErrors = fieldErrorsOf(state)
  const genericError = genericErrorOf(state)

  return (
    <form action={formAction} noValidate className="space-y-4">
      <div>
        <label htmlFor="email" className={labelClass}>
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder="you@church.org"
          className={inputClass}
          aria-invalid={fieldErrors.email ? true : undefined}
          aria-describedby={fieldErrors.email ? 'email-error' : undefined}
        />
        {fieldErrors.email ? (
          <p id="email-error" className="mt-1.5 text-sm text-danger">
            {fieldErrors.email}
          </p>
        ) : null}
      </div>

      <div>
        <label htmlFor="password" className={labelClass}>
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className={inputClass}
          aria-invalid={fieldErrors.password ? true : undefined}
          aria-describedby={fieldErrors.password ? 'password-error' : undefined}
        />
        {fieldErrors.password ? (
          <p id="password-error" className="mt-1.5 text-sm text-danger">
            {fieldErrors.password}
          </p>
        ) : null}
      </div>

      {genericError ? (
        // The one generic failure line (FR-1) — never says which half was wrong.
        <p role="alert" className="text-sm font-medium text-danger">
          {genericError}
        </p>
      ) : null}

      <SubmitButton />
    </form>
  )
}
