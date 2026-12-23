'use server'

// Story 2.1 — Add Person's Server Action (AD-3/AD-14): a thin action over the
// testable helpers (queries/schemas/repository), mirroring features/auth's
// split — the client never touches the repository or the duplicate logic
// itself. Order of gates (spec 2.1 I/O matrix):
//   1. session fail-closed — no valid session, named refusal, no write;
//   2. Zod parse — per-field FieldErrors, nothing persists, no transaction;
//   3. Assembly context — resolveAssemblyContext()'s AssemblyError becomes a
//      named refusal carrying its seed-command message (the message already
//      names the seed hint);
//   4. duplicate warn-not-block — exact match against the Assembly's records;
//      the CONFLICT_DUPLICATE step names them and NEVER blocks: the
//      acknowledge flag (a hidden form field) persists the person anyway;
//   5. persist through the repository — the factory's mutate(): the domain
//      insert and its `person.create` audit row commit in ONE transaction,
//      actor = the Staff User id; then revalidatePath('/people').
//
// A 'use server' file may export ONLY async functions (plus types): the copy
// constants live in schemas.ts and the duplicate copy in queries.ts, so the
// exported surface stays legal.
import { headers } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { auth } from '@/core/auth'
import { AssemblyError, resolveAssemblyContext } from '@/core/assembly'
import { err, ok, type ActionResult } from '@/core/domain'
import { utcIso } from '@/core/time'
import { ensurePeopleIndexesOnce, peopleRepository } from './repository'
import {
  findDuplicates,
  duplicateMatchMessage,
} from './queries'
import {
  ADD_PERSON_SESSION_REFUSAL,
  canonicalEmail,
  canonicalPhone,
  personSchema,
  type PersonFieldErrors,
} from './schemas'

/** The action's result shape (AD-14 ActionResult): success carries the new id. */
export type AddPersonResult = ActionResult<{ id: string }>

// The field names the schema can refuse on — the whitelist the issue→FieldErrors
// mapping walks (auth's first-message-wins pattern, per field).
const ISSUE_FIELDS: readonly string[] = ['firstName', 'lastName', 'email', 'phone', 'status']

function formValue(formData: FormData, key: string): string | undefined {
  const value = formData.get(key)
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  // '' / whitespace-only form values are absence — the optional contacts stay
  // optional instead of failing their format validation.
  return trimmed === '' ? undefined : trimmed
}

export async function addPersonAction(
  _prevState: AddPersonResult | null,
  formData: FormData,
): Promise<AddPersonResult> {
  // 1. Session fail-closed: the guard in proxy.ts gates the ROUTE, but a
  //    Server Action is reachable with a stale/revoked cookie — the actor is
  //    re-proven here, and no session means no write, named refusal.
  const requestHeaders = await headers().catch(() => undefined)
  if (requestHeaders === undefined) {
    return err({ session: ADD_PERSON_SESSION_REFUSAL })
  }
  const session = await auth.api.getSession({ headers: requestHeaders }).catch(() => null)
  const actor = session?.user?.id
  if (typeof actor !== 'string' || actor.length === 0) {
    return err({ session: ADD_PERSON_SESSION_REFUSAL })
  }

  // 2. Validate — the shared schema is the contract; nothing persists and no
  //    transaction opens on a refusal.
  const parsed = personSchema.safeParse({
    firstName: formValue(formData, 'firstName'),
    lastName: formValue(formData, 'lastName'),
    email: formValue(formData, 'email'),
    phone: formValue(formData, 'phone'),
    status: formValue(formData, 'status'),
  })
  if (!parsed.success) {
    const fieldErrors: PersonFieldErrors = {}
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0] ?? '')
      if (
        ISSUE_FIELDS.includes(field) &&
        fieldErrors[field as keyof PersonFieldErrors] === undefined
      ) {
        fieldErrors[field as keyof PersonFieldErrors] = issue.message
      }
    }
    return err(fieldErrors)
  }
  const input = parsed.data

  // 3. Assembly scope — the context's string is the repository's mandatory
  //    first arg; an unseeded Assembly is a named refusal, never a write.
  let context
  try {
    context = await resolveAssemblyContext()
  } catch (error) {
    if (error instanceof AssemblyError) {
      // The message already carries the seed command — honest and actionable.
      return err({ assembly: error.message })
    }
    throw error
  }

  // 4. Duplicate warn-not-block: re-checked ONLY when the acknowledge flag is
  //    absent (the hidden form field travels '1' from the interstitial's
  //    "Save anyway"); the match is exact equality on canonical contacts
  //    against the current Assembly's records — a warn, never a block.
  const acknowledged = formData.get('acknowledge') === '1'
  if (!acknowledged) {
    const matches = await findDuplicates(context, { email: input.email, phone: input.phone })
    if (matches.length > 0) {
      return err({ code: 'CONFLICT_DUPLICATE', message: duplicateMatchMessage(matches) })
    }
  }

  // 5. Persist through the factory's mutate(): domain insert + `person.create`
  //    audit row (actor = the Staff User id) in ONE transaction; canonical
  //    contacts stored; joinedAt = utcIso() (status defaults to visitor via
  //    the schema). The people indexes are ensured once per client before the
  //    write — DDL never sits inside a transaction.
  await ensurePeopleIndexesOnce()
  const repository = peopleRepository()
  const id = await repository.insert(context, actor, 'person.create', {
    firstName: input.firstName,
    lastName: input.lastName,
    email: input.email === undefined ? undefined : canonicalEmail(input.email),
    phone: input.phone === undefined ? undefined : canonicalPhone(input.phone),
    status: input.status,
    joinedAt: utcIso(),
  })
  revalidatePath('/people')
  return ok({ id })
}