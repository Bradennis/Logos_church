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
// Steps 4–5's directory-DB awaits are GUARDED: a MongoDB failure returns a
// NAMED NON-FIELD refusal — the action NEVER rejects on the directory DB, so
// useActionState always receives an update and the form is never lost to the
// root error boundary (the frozen "server actions return ActionResult"
// contract). revalidatePath('/people') sits OUTSIDE the guard: its failure is
// Next cache internals, not the directory DB.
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

// The fields the ACTION parses — the whitelist the issue→FieldErrors mapping
// walks (auth's first-message-wins pattern, per field). Status is deliberately
// ABSENT: intake NEVER parses a submitted status (the schema's visitor default
// is the only intake — a crafted POST cannot mint member/inactive; Story 2.7
// owns status changes).
const ISSUE_FIELDS: readonly string[] = ['firstName', 'lastName', 'email', 'phone']

// The directory DB's named refusal (steps 4–5's guard): honest, retry-shaped.
// A non-input field key, so the overlay renders it as its form-level alert.
// Not exported — a 'use server' file exports only async functions (plus
// types), and the modal never needs the constant itself.
const ADD_PERSON_DB_REFUSAL =
  'The directory database could not complete the save — please try again.'

/** Raw string extraction — the schema's preprocess (absentWhenBlank,
 * schemas.ts) owns trim/blank→absent, so this stays a typeof check: one
 * blank policy, no second implementation to drift. */
function formValue(formData: FormData, key: string): string | undefined {
  const value = formData.get(key)
  return typeof value === 'string' ? value : undefined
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
  //    transaction opens on a refusal. The submitted status is NEVER parsed:
  //    intake is the schema's visitor default (Story 2.7 owns status changes).
  const parsed = personSchema.safeParse({
    firstName: formValue(formData, 'firstName'),
    lastName: formValue(formData, 'lastName'),
    email: formValue(formData, 'email'),
    phone: formValue(formData, 'phone'),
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
  // 5. Persist through the factory's mutate(): domain insert + `person.create`
  //    audit row (actor = the Staff User id) in ONE transaction; canonical
  //    contacts stored; joinedAt = utcIso() (status defaults to visitor via
  //    the schema). The people indexes are ensured once per client before the
  //    write — DDL never sits inside a transaction.
  //    BOTH steps' directory-DB awaits are guarded below: a MongoDB failure is
  //    a named non-field refusal, never a rejected action.
  const acknowledged = formData.get('acknowledge') === '1'
  let id: string
  try {
    if (!acknowledged) {
      const matches = await findDuplicates(context, { email: input.email, phone: input.phone })
      if (matches.length > 0) {
        return err({ code: 'CONFLICT_DUPLICATE', message: duplicateMatchMessage(matches) })
      }
    }
    await ensurePeopleIndexesOnce()
    const repository = peopleRepository()
    id = await repository.insert(context, actor, 'person.create', {
      firstName: input.firstName,
      lastName: input.lastName,
      email: input.email === undefined ? undefined : canonicalEmail(input.email),
      phone: input.phone === undefined ? undefined : canonicalPhone(input.phone),
      status: input.status,
      joinedAt: utcIso(),
    })
  } catch {
    return err({ server: ADD_PERSON_DB_REFUSAL })
  }
  // Outside the guard: a revalidation failure is Next cache internals, not the
  // directory DB — it must not masquerade as a save refusal.
  revalidatePath('/people')
  return ok({ id })
}
