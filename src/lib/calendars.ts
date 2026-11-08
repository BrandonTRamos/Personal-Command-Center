import type { CalendarEvent, CalendarName } from '../data/types'

export const CALENDAR_NAMES: CalendarName[] = ['Work', 'Family', 'Personal']

// Work is the Outlook calendar (blue), Family the shared calendar (green), Personal the private one (purple-blue).
export const CALENDAR_COLORS: Record<CalendarName, string> = {
  Work: '#3B6FD8',
  Family: '#2E9C6A',
  Personal: '#7457D6',
}

/**
 * Colour variables for an event: `--c`, plus `--c2` (its second calendar) when it is merged from several calendars.
 * Elements that draw a colour edge also get `data-merged` (see `mergedAttr`) so CSS splits the edge in two.
 */
export function eventColors(e: Pick<CalendarEvent, 'calendar' | 'copies'>): Record<string, string> {
  const second = e.copies?.find((c) => c.calendar !== e.calendar)?.calendar
  return second ? { '--c': CALENDAR_COLORS[e.calendar], '--c2': CALENDAR_COLORS[second] } : { '--c': CALENDAR_COLORS[e.calendar] }
}

/** `data-merged` for an event shown from several calendars. */
export const mergedAttr = (e: Pick<CalendarEvent, 'copies'>) => ({ 'data-merged': e.copies && e.copies.length > 1 ? '' : undefined })
