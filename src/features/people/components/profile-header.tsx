// Story 2.5 — the person-360 header card (screen-person-profile.png): the
// "< People" restoration link, the initials avatar, the "<Status> since
// <Mon YYYY>" subline, the contact rows WHEN PRESENT, the live tag pills, the
// name-only household-mate chips and the membership placeholder — with the
// gold "Tag Person" trigger at the card's right. A SERVER component: every
// interactive piece is a link or a props-driven trigger (the tag chrome and
// vocabulary ride in as props — the zone wall: this component imports no
// features/tags).
//
// Recorded Decisions (spec 2.5 Design Notes) — the PNG surfaces omitted for
// want of data or interaction, each commented at its site below:
//   - the Edit / Text▾ buttons: no story owns them anywhere in the map (the
//     dead-button ban);
//   - the Address row and the PNG's right-column annotations ("Primary ·
//     receives newsletter"): no field/semantics in the model;
//   - the household chips' relationship/age suffixes ("(husband)", "(son, 9)"):
//     that data exists nowhere — the chips are name-only.
import Link from 'next/link'
import { formatJoinedMonYear, personInitials, type HouseholdMateView, type PersonRow } from '../queries'
import { statusLabel } from '../schemas'
import type { TagPillView } from './directory-table'
import { AddTagTrigger, TAG_PERSON_TITLE_ID, type AddTagOption } from './add-tag-overlay'

const BACK_LINK_CLASS = 'inline-flex items-center gap-1 text-sm font-semibold text-indigo-700 hover:underline'
const CARD_CLASS = 'rounded-card border border-line bg-card p-6'
const AVATAR_CLASS =
  'flex h-24 w-24 shrink-0 items-center justify-center rounded-full bg-indigo-500 text-3xl font-semibold text-white'
const AVATAR_NEUTRAL_CLASS =
  'flex h-24 w-24 shrink-0 items-center justify-center rounded-full bg-ink-400 text-3xl font-semibold text-white'
const NAME_CLASS = 'text-3xl font-bold text-ink-900'
const SUBLIME_CLASS = 'mt-1 text-sm text-ink-600'
const CONTACT_ROW_CLASS = 'mt-1 text-sm'
const CONTACT_LABEL_CLASS = 'mr-2 text-xs font-semibold uppercase tracking-wide text-ink-600'
const CONTACT_VALUE_CLASS = 'text-ink-900'
const HOUSEHOLD_LABEL_CLASS = 'text-xs font-semibold uppercase tracking-wide text-ink-600'
const HOUSEHOLD_CHIP_CLASS = 'rounded-pill bg-frost-200 px-3 py-1 text-xs font-semibold text-ink-600'
const MEMBERSHIP_LABEL_CLASS = 'text-xs font-semibold uppercase tracking-wide text-ink-600'
const MEMBERSHIP_VALUE_CLASS = 'mt-1 text-xl font-bold text-ink-900 tabular-nums'
const ACTIONS_CLASS = 'flex items-start gap-3'

/**
 * The "< People" restoration link (the PNG's breadcrumb): the href is the
 * app-validated directory href (peopleBackHref), so the prior filters and page
 * return verbatim — zero JS, zero history API.
 */
export function PeopleBackLink({ href }: { href: string }) {
  return (
    <Link href={href} className={BACK_LINK_CLASS}>
      ‹ People
    </Link>
  )
}

export interface ProfileHeaderProps {
  /** The person's row shape (ids stringified, AD-13). */
  person: PersonRow
  /** Name-only household-mate chips (mates-excluding-self, the query's join). */
  householdMates: HouseholdMateView[]
  /** The validated "< People" href (?back= restored). */
  backHref: string
  /** The tag id → pill resolution (app-layer tags join; LIVE tags only). */
  tagPillsByTagId: Record<string, TagPillView>
  /** The live chip vocabulary for the Tag Person trigger (empty omits it). */
  tagOptions: AddTagOption[]
}

/** The header card + the "< People" link above it. */
export function ProfileHeader({
  person,
  householdMates,
  backHref,
  tagPillsByTagId,
  tagOptions,
}: ProfileHeaderProps) {
  const initials = personInitials(person.firstName, person.lastName)
  return (
    <>
      <div className="mb-4">
        <PeopleBackLink href={backHref} />
      </div>
      <section className={CARD_CLASS}>
        <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-6">
            <span
              aria-hidden="true"
              className={initials === null ? AVATAR_NEUTRAL_CLASS : AVATAR_CLASS}
            >
              {initials ?? ''}
            </span>
            <div>
              <h1 className={NAME_CLASS}>
                {person.firstName} {person.lastName}
              </h1>
              {/* The profile's subline formula: "<Status label> since <Mon
                  YYYY>" — the handoff's "Member since Mar 2019" line. */}
              <p className={SUBLIME_CLASS}>
                {statusLabel(person.status)} since {formatJoinedMonYear(person.joinedAt)}
              </p>
              {/* Contact rows WHEN PRESENT (the I/O matrix): the PNG's CONTACT
                  card fields that the model actually owns. The Address row and
                  the PNG's right-column annotations ("Primary · receives
                  newsletter") are OMITTED — no field/semantics exists for
                  them (Recorded Decision; the slot doctrine). */}
              {person.email !== undefined ? (
                <p className={CONTACT_ROW_CLASS}>
                  <span className={CONTACT_LABEL_CLASS}>Email</span>
                  <span className={CONTACT_VALUE_CLASS}>{person.email}</span>
                </p>
              ) : null}
              {person.phone !== undefined ? (
                <p className={CONTACT_ROW_CLASS}>
                  <span className={CONTACT_LABEL_CLASS}>Mobile</span>
                  <span className={CONTACT_VALUE_CLASS}>{person.phone}</span>
                </p>
              ) : null}
              {/* The live tag pills: the person's tagIds resolved against the
                  app-layer join — unresolvable (deleted) ids render nothing. */}
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                {person.tagIds.map((tagId) => {
                  const pill = tagPillsByTagId[tagId]
                  if (pill === undefined) return null
                  return (
                    <span key={tagId} className={pill.className}>
                      {pill.name}
                    </span>
                  )
                })}
              </div>
              {/* Household-mate chips (Recorded Decision: name-only — the
                  PNG's relationship/age suffixes would need data that exists
                  nowhere); the query falls back to a single household-name
                  chip when the Member is the household's only member. */}
              {householdMates.length > 0 ? (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className={HOUSEHOLD_LABEL_CLASS}>Household:</span>
                  {householdMates.map((mate) => (
                    <span key={mate.id} className={HOUSEHOLD_CHIP_CLASS}>
                      {mate.name}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
          <div className={ACTIONS_CLASS}>
            {/* Membership %: the AC's placeholder 0 until Story 2.7 owns the
                Tags-backed formula (OQ-6) — a compact label+value, honest. */}
            <div className="text-right">
              <p className={MEMBERSHIP_LABEL_CLASS}>Membership</p>
              <p className={MEMBERSHIP_VALUE_CLASS}>0%</p>
            </div>
            {/* The PNG's gold "Tag Person" CTA — omitted entirely when the tag
                vocabulary is empty (no dead affordance). The Edit / Text▾
                buttons beside it are OMITTED: no story owns them anywhere in
                the 59-story map (the dead-button ban). */}
            <AddTagTrigger
              personId={person.id}
              currentTagIds={person.tagIds}
              tagOptions={tagOptions}
              label="Tag Person"
              variant="gold"
              titleId={TAG_PERSON_TITLE_ID}
            />
          </div>
        </div>
      </section>
    </>
  )
}
