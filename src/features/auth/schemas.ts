// Shared sign-in contract (AD-14): one Zod schema + one result shape,
// imported by the Server Action AND the client form — they cannot disagree.
import { z } from 'zod'

export const signInSchema = z.object({
  email: z
    .string({ error: 'Email is required.' })
    .trim()
    .min(1, 'Email is required.')
    .pipe(z.email('Enter a valid email address.')),
  password: z
    .string({ error: 'Password is required.' })
    .min(8, 'Password must be at least 8 characters.'),
})

export type SignInInput = z.infer<typeof signInSchema>

/** Per-field messages (AD-14 FieldErrors shape). */
export type SignInFieldErrors = Partial<Record<keyof SignInInput, string>>

/**
 * Non-field error codes for sign-in. `INVALID_CREDENTIALS` is the single
 * generic failure message — it never distinguishes unknown email from wrong
 * password (FR-1). `RATE_LIMITED` is the one allowed-to-differ case the spec
 * names ("too many attempts, try later"). (The cross-app ErrorCode enum
 * arrives in core/domain with Story 1.7; this feature-local union composes
 * into the same ActionResult shape meanwhile.)
 */
export const SIGN_IN_ERROR_CODES = ['INVALID_CREDENTIALS', 'RATE_LIMITED'] as const
export type SignInErrorCode = (typeof SIGN_IN_ERROR_CODES)[number]

// The one generic credential-failure message. Byte-identical for every
// failure class — never interpolate anything into it.
export const INVALID_CREDENTIALS_MESSAGE = 'Invalid email or password'
export const RATE_LIMITED_MESSAGE = 'Too many attempts, try again later'

export type SignInResult =
  | { ok: true }
  | { ok: false; error: SignInFieldErrors | { code: SignInErrorCode; message: string } }
