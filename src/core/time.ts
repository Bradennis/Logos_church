// Story 1.7 — the time kernel (epic spine): the ONLY source of
// "today"/"this week" in the app — Africa/Accra calendar math. Accra is a
// fixed UTC+0 year-round (no DST), so a tz database is unnecessary and no
// date library is used: every computation reads UTC accessors only, and the
// process timezone never enters. Timestamps persist UTC — `utcIso` is the
// one persistence format.

const MS_PER_DAY = 86_400_000

/**
 * Today's Accra calendar date as an ISO date (`YYYY-MM-DD`). Accra == UTC,
 * so this is the UTC calendar day of the instant — read with UTC accessors
 * only, never local ones (the unit tests pin both sides of the UTC midnight
 * boundary).
 */
export function todayAccra(now: Date = new Date()): string {
  const year = now.getUTCFullYear()
  const month = `${now.getUTCMonth() + 1}`.padStart(2, '0')
  const day = `${now.getUTCDate()}`.padStart(2, '0')
  return `${year}-${month}-${day}`
}

/**
 * The Monday of the Accra week containing `now`, as an ISO date. Weeks start
 * Monday (product rule); a Sunday instant belongs to the week that began the
 * previous Monday.
 */
export function startOfWeekAccra(now: Date = new Date()): string {
  // getUTCDay(): 0 = Sunday … 6 = Saturday. Monday-based day index:
  // Monday → 0 … Sunday → 6. Shifting whole days off the instant is exact
  // because Accra has no DST offsets to cross.
  const daysSinceMonday = (now.getUTCDay() + 6) % 7
  return todayAccra(new Date(now.getTime() - daysSinceMonday * MS_PER_DAY))
}

/**
 * The app's single timestamp persistence format: ISO-8601 in UTC (e.g.
 * `2026-12-18T00:00:00.000Z`). `Date#toISOString` is UTC by definition.
 */
export function utcIso(now: Date = new Date()): string {
  return now.toISOString()
}
