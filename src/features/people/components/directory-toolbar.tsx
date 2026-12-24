// Story 2.4 — the /people directory toolbar (design-handoff/screens/
// screen-people.png): the GET search form + the five filter pills (Members /
// Tags / Age / Joined / Status) + Clear. SERVER component by construction
// (spec Never rule: no client-side filtering, no keystroke streaming —
// server-rendered links and forms only): the dropdowns are native <details>
// whose options are <a href>s from buildDirectoryHref (links-as-options: zero
// client JS, deep-linkable, multi-select tag toggling for free), and the
// search form is a plain GET to /people whose hidden inputs carry the active
// filters so `q` STACKS instead of replacing (Design Notes).
//
// The zone wall: the tag vocabulary rides in as {id, name} props — this module
// never imports features/tags (the app layer composes listTagSummaries into
// them, the page's buildTagJoin precedent), and the selected tag ids ride in
// through PeopleFilters (the people queries receive tag ids only).
//
// Slot doctrine (Recorded Decisions): Age renders per the handoff but stays
// INERT — no birthDate field exists anywhere in the data model, and inventing
// one would fake data; the pill is honestly disabled with the honest reason
// in its title. The handoff's "Email People" / "Export" buttons are NOT
// rendered: no story owns them yet and dead buttons are banned (spec Always).
import Link from 'next/link'
import {
  buildDirectoryHref,
  hasActiveDirectoryFilters,
  JOINED_PRESETS,
  type JoinedPreset,
  type PeopleFilters,
} from '../queries'
import { PERSON_STATUSES, PERSON_STATUS_LABELS } from '../schemas'

const TOOLBAR_CLASS =
  'mt-6 flex flex-wrap items-center gap-3 rounded-card border border-line bg-card p-4'
const SEARCH_FORM_CLASS = 'relative flex min-w-52 flex-1 items-center'
const SEARCH_INPUT_CLASS =
  'h-9 w-full rounded-control border border-line bg-page pl-9 pr-3 text-sm text-ink-900 placeholder:text-ink-400 focus:border-indigo-500 focus:outline-none'
const SEARCH_SUBMIT_CLASS =
  'absolute left-2 top-1/2 -translate-y-1/2 text-sm text-ink-400'
// The pill chrome (the handoff's outlined pills): card fill + line border.
const PILL_CLASS =
  'flex h-9 items-center gap-1 rounded-control border border-line bg-card px-3 text-sm text-ink-900 hover:bg-frost-100'
// The selected fill (Members on / a dimension with a selection).
const PILL_ACTIVE_CLASS =
  'flex h-9 items-center gap-1 rounded-control border border-indigo-700 bg-indigo-700 px-3 text-sm font-semibold text-white hover:bg-indigo-700'
// Honestly disabled chrome (the Age slot + the inactive Clear).
const PILL_DISABLED_CLASS =
  'flex h-9 cursor-not-allowed items-center gap-1 rounded-control border border-line bg-card px-3 text-sm text-ink-400 opacity-40'
const DETAILS_CLASS = 'relative'
// The native disclosure marker is replaced by the pill's own ▾ caret.
const SUMMARY_CLASS = `${PILL_CLASS} cursor-pointer list-none [&::-webkit-details-marker]:hidden`
const MENU_CLASS =
  'absolute left-0 top-full z-10 mt-1 flex min-w-44 flex-col rounded-control border border-line bg-card py-1'
const OPTION_CLASS = 'block px-3 py-1.5 text-left text-sm text-ink-900 hover:bg-frost-100'
const OPTION_SELECTED_CLASS = `${OPTION_CLASS} font-semibold`
const CLEAR_CLASS = 'text-sm font-semibold text-indigo-700 hover:underline'
const CLEAR_INACTIVE_CLASS = 'text-sm text-ink-400 opacity-40'

/** The Tags dropdown's vocabulary row — the app layer's summaries mapping. */
export interface DirectoryTagOption {
  id: string
  name: string
}

export interface DirectoryToolbarProps {
  /** The parsed URL filter state — every option href derives from it. */
  filters: PeopleFilters
  /** The live tag vocabulary (any-of multi-select); empty omits the pill. */
  tags: readonly DirectoryTagOption[]
}

/** The Joined dropdown's visible labels, in URL order. */
const JOINED_LABELS: Record<JoinedPreset, string> = {
  '30d': 'Last 30 days',
  '90d': 'Last 90 days',
  year: 'This year',
  'last-year': 'Last year',
}

/**
 * A <details> link dropdown: the summary is the pill, every option an <a>
 * from buildDirectoryHref. `selected` marks the option rows that ride the
 * active filters (the check + semibold); the summary caret is the pill's own.
 */
function FilterDropdown({
  label,
  active,
  options,
}: {
  label: string
  /** Whether any option in this dimension is selected (active fill). */
  active: boolean
  options: Array<{ key: string; label: string; href: string; selected: boolean }>
}) {
  return (
    // name="filters" turns the three dropdowns into ONE native accordion —
    // mutual exclusivity with zero JS (the spec's Never rule bars client
    // JS). Accepted zero-JS tradeoff (review): an open panel dismisses on
    // Escape or by activating another option — no outside-click close, which
    // would need client JS.
    <details className={DETAILS_CLASS} name="filters">
      {/* The active state rides color AND aria: a dimension with a selection
          announces itself as current, not just as filled. */}
      <summary
        aria-current={active ? 'true' : undefined}
        className={active ? PILL_ACTIVE_CLASS : SUMMARY_CLASS}
      >
        {label} ▾
      </summary>
      <div className={MENU_CLASS}>
        {options.map((option) => (
          <a
            key={option.key}
            href={option.href}
            className={option.selected ? OPTION_SELECTED_CLASS : OPTION_CLASS}
            aria-current={option.selected ? 'true' : undefined}
          >
            {option.selected ? `✓ ${option.label}` : option.label}
          </a>
        ))}
      </div>
    </details>
  )
}

export function DirectoryToolbar({ filters, tags }: DirectoryToolbarProps) {
  const selectedTagIds = filters.tagIds ?? []
  const membersActive = filters.status === 'member'
  const clearActive = hasActiveDirectoryFilters(filters)

  return (
    <section className={TOOLBAR_CLASS} aria-label="Directory filters">
      {/* The GET search form: hidden inputs carry the active filters so `q`
          stacks instead of replacing (Design Notes); empty submit lands on
          the full register (parse defaults empty q). */}
      <form action="/people" method="get" className={SEARCH_FORM_CLASS}>
        {filters.status !== undefined ? (
          <input type="hidden" name="status" value={filters.status} />
        ) : null}
        {selectedTagIds.map((tagId) => (
          <input key={tagId} type="hidden" name="tag" value={tagId} />
        ))}
        {filters.joined !== undefined ? (
          <input type="hidden" name="joined" value={filters.joined} />
        ) : null}
        <input
          type="search"
          name="q"
          defaultValue={filters.q}
          placeholder="Search people..."
          aria-label="Search people"
          className={SEARCH_INPUT_CLASS}
        />
        {/* The submit button carries its OWN accessible name — sharing the
            input's name would make AT hear "Search people" twice. */}
        <button type="submit" aria-label="Search people submit" className={SEARCH_SUBMIT_CLASS}>
          🔍
        </button>
      </form>

      {/* Members: the one-tap toggle for status=member (Recorded Decision) —
          a plain pill link, no dropdown behind it. The active state rides
          color AND aria-current, not color alone (review). */}
      <a
        href={buildDirectoryHref(filters, { status: membersActive ? undefined : 'member' })}
        aria-current={membersActive ? 'true' : undefined}
        className={membersActive ? PILL_ACTIVE_CLASS : PILL_CLASS}
      >
        Members
      </a>

      {/* Tags: ANY-of multi-select over the live vocabulary (omitted entirely
          when the vocabulary is empty — no dead dropdown). */}
      {tags.length > 0 ? (
        <FilterDropdown
          label="Tags"
          active={selectedTagIds.length > 0}
          options={tags.map((tag) => {
            const selected = selectedTagIds.includes(tag.id)
            const nextTagIds = selected
              ? selectedTagIds.filter((tagId) => tagId !== tag.id)
              : [...selectedTagIds, tag.id]
            return {
              key: tag.id,
              label: tag.name,
              href: buildDirectoryHref(filters, { tagIds: nextTagIds }),
              selected,
            }
          })}
        />
      ) : null}

      {/* Age: inert per the Recorded Decision — no birthDate data exists; the
          honest affordance is a disabled pill saying so. The reason rides
          title AND the accessible name (review): AT often does not expose
          title on disabled controls, while the name is always announced;
          the label keeps the visible "Age" text so label-in-name stays
          compliant. */}
      <button
        type="button"
        disabled
        title="No age data yet"
        aria-label="Age: No age data yet"
        className={PILL_DISABLED_CLASS}
      >
        Age ▾
      </button>

      <FilterDropdown
        label="Joined"
        active={filters.joined !== undefined}
        options={[
          {
            key: 'all',
            label: 'All',
            href: buildDirectoryHref(filters, { joined: undefined }),
            selected: filters.joined === undefined,
          },
          ...JOINED_PRESETS.map((preset) => ({
            key: preset,
            label: JOINED_LABELS[preset],
            href: buildDirectoryHref(filters, { joined: preset }),
            selected: filters.joined === preset,
          })),
        ]}
      />

      <FilterDropdown
        label="Status"
        active={filters.status !== undefined}
        options={[
          {
            key: 'all',
            label: 'All',
            href: buildDirectoryHref(filters, { status: undefined }),
            selected: filters.status === undefined,
          },
          ...PERSON_STATUSES.map((status) => ({
            key: status,
            label: PERSON_STATUS_LABELS[status],
            href: buildDirectoryHref(filters, { status }),
            selected: filters.status === status,
          })),
        ]}
      />

      {/* Clear: /people — a real link while anything is filtered, honestly
          inactive when the register is already full. Story 2.5: a <Link> per
          @next/next/no-html-link-for-pages — the new /people/[id] route's
          regex (a lazy dynamic segment) also matches the normalized '/people/'
          parent path, so this literal-href anchor had to become a Link (same
          rendered markup). The dropdown options stay plain <a>s on purpose:
          links-as-options with expression hrefs, which the rule skips. */}
      {clearActive ? (
        <Link href="/people" className={CLEAR_CLASS}>
          Clear
        </Link>
      ) : (
        <span aria-disabled="true" className={CLEAR_INACTIVE_CLASS}>
          Clear
        </span>
      )}
    </section>
  )
}
