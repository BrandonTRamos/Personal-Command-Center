import type { CalendarEvent, CalendarName } from '../data/types'

export const CALENDAR_NAMES: CalendarName[] = ['Work', 'Family', 'Personal', 'Birthdays', 'Holidays']

/**
 * Whose copy gives a merged event its title, place and notes: Work, then Personal, then the shared Family one, then
 * Google's Birthdays and Holidays (so your own title and notes win).
 */
export const CALENDAR_PRIORITY: CalendarName[] = ['Work', 'Personal', 'Family', 'Birthdays', 'Holidays']

// Work is the Outlook calendar (blue), Family the shared calendar (green), Personal the private one (purple-blue),
// Birthdays (contacts' birthdays) rose and Holidays (Google's holiday calendars) teal.
export const CALENDAR_COLORS: Record<CalendarName, string> = {
  Work: '#3B6FD8',
  Family: '#2E9C6A',
  Personal: '#7457D6',
  Birthdays: '#D6457A',
  Holidays: '#1F9AA8',
}

const BACKGROUND: CalendarName[] = ['Birthdays', 'Holidays']

/**
 * A birthday or holiday: shown, but not something to attend, so Today doesn't count it. A merged event counts as one
 * of these only when every copy is (they rank last, so its `calendar` says so).
 */
export const isBackground = (e: Pick<CalendarEvent, 'calendar'>) => BACKGROUND.includes(e.calendar)

/**
 * Colour variables for an event: `--c`, plus `--c2` (its second calendar) when it is merged from several calendars.
 * Elements that draw a colour edge also get `data-merged` (see `mergedAttr`) so CSS splits the edge in two.
 */
export function eventColors(e: Pick<CalendarEvent, 'calendar' | 'copies'>): Record<string, string> {
  const second = e.copies?.find((c) => c.calendar !== e.calendar)?.calendar
  return second
    ? { '--c': CALENDAR_COLORS[e.calendar], '--c2': CALENDAR_COLORS[second] }
    : { '--c': CALENDAR_COLORS[e.calendar] }
}

/** `data-merged` for an event shown from several calendars. */
export const mergedAttr = (e: Pick<CalendarEvent, 'copies'>) => ({
  'data-merged': e.copies && e.copies.length > 1 ? '' : undefined,
})

/** Whether an event matches an active calendar filter (`null` matches all calendars; merged events match any copy). */
export function matchesCalendarFilter(
  event: Pick<CalendarEvent, 'calendar' | 'copies'>,
  filter: CalendarName | null,
): boolean {
  if (filter === null) return true
  const copies = event.copies?.length ? event.copies : [event]
  return copies.some((c) => c.calendar === filter)
}

/** Short label naming a merged event's calendars in priority order (e.g. "Work + Family", or "Work + 2" for 3+), or null when unmerged. */
export function mergedLabel(e: Pick<CalendarEvent, 'copies'>): string | null {
  if (!e.copies || e.copies.length < 2) return null
  const unique = [...new Set(e.copies.map((c) => c.calendar))].sort(
    (a, b) => CALENDAR_PRIORITY.indexOf(a) - CALENDAR_PRIORITY.indexOf(b),
  )
  if (unique.length < 2) return null
  return unique.length === 2 ? `${unique[0]} + ${unique[1]}` : `${unique[0]} + ${unique.length - 1}`
}
