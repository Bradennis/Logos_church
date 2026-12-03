'use server'

// The ONLY sign-in mutation path (AD-3): parse with the shared Zod schema
// (AD-14) → call better-auth server-side → return ActionResult. The client
// never touches the better-auth API itself.
import { APIError } from 'better-auth'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { auth } from '../../core/auth'
import {
  INVALID_CREDENTIALS_MESSAGE,
  RATE_LIMITED_MESSAGE,
  signInSchema,
  type SignInFieldErrors,
  type SignInResult,
} from './schemas'
import {
  clearSignInAttempts,
  consumeSignInAttempt,
  signInAttemptKey,
} from './rate-limit'

function formValue(formData: FormData, key: string): unknown {
  const value = formData.get(key)
  return typeof value === 'string' ? value : undefined
}

function invalidCredentials(): SignInResult {
  return {
    ok: false,
    error: { code: 'INVALID_CREDENTIALS', message: INVALID_CREDENTIALS_MESSAGE },
  }
}

function rateLimited(): SignInResult {
  return { ok: false, error: { code: 'RATE_LIMITED', message: RATE_LIMITED_MESSAGE } }
}

export async function signInAction(
  _prevState: SignInResult | null,
  formData: FormData,
): Promise<SignInResult> {
  const parsed = signInSchema.safeParse({
    email: formValue(formData, 'email'),
    password: formValue(formData, 'password'),
  })
  if (!parsed.success) {
    const fieldErrors: SignInFieldErrors = {}
    for (const issue of parsed.error.issues) {
      const field = issue.path[0]
      if ((field === 'email' || field === 'password') && fieldErrors[field] === undefined) {
        fieldErrors[field] = issue.message
      }
    }
    return { ok: false, error: fieldErrors }
  }
  const { email, password } = parsed.data

  // Cap sign-in attempts: 5 / 10 min keyed by email+IP (NFR-S1). Request
  // headers also let better-auth resolve cookies/IP server-side.
  const requestHeaders = await headers().catch(() => undefined)
  const forwarded = requestHeaders?.get('x-forwarded-for')
  const rawIp =
    forwarded?.split(',')[0]?.trim() || requestHeaders?.get('x-real-ip') || undefined
  // Headerless traffic (no IP resolved, or one that sanitizes to nothing)
  // deliberately shares the single 'unknown-ip' bucket. Fail-closed —
  // refusing sign-in whenever no IP resolves — was rejected: one header
  // plumbing surprise (a new proxy, a platform change, a local run) would
  // lock every staff member out of the church's own admin tool. The shared
  // bucket still puts a global cap on anonymous abuse.
  const bucketKey = signInAttemptKey(rawIp, email)
  if (!consumeSignInAttempt(bucketKey).allowed) {
    return rateLimited()
  }

  try {
    const session = await auth.api.signInEmail({
      body: { email, password },
      ...(requestHeaders ? { headers: requestHeaders } : {}),
    })
    // Defensive: no session means no sign-in — same generic failure.
    if (!session) return invalidCredentials()
  } catch (error) {
    if (error instanceof APIError && error.statusCode === 429) return rateLimited()
    if (!(error instanceof APIError)) {
      // Unexpected failure (e.g. the database is unreachable) still answers
      // with the single generic message; only an operator-safe breadcrumb is
      // logged — never the library's message, never the credentials.
      console.error(
        JSON.stringify({
          level: 'error',
          event: 'sign_in_error',
          route: '/login',
          kind: error instanceof Error ? error.name : 'unknown',
        }),
      )
    }
    // One message for every failure class (FR-1, NFR-S1): unknown email, wrong
    // password, or anything else — no enumeration leak, byte-identical.
    return invalidCredentials()
  }

  // A successful sign-in clears this key's counter: the holder is proven,
  // and their earlier typos must never throttle them.
  clearSignInAttempts(bucketKey)

  // Next's cache-friendly redirect; throws, so nothing below runs.
  redirect('/dashboard')
}
