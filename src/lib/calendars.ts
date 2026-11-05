import type { CalendarName } from '../data/types'

export const CALENDAR_NAMES: CalendarName[] = ['Work', 'Family', 'Personal']

// Family is the shared calendar (green), Personal the private one (blue).
export const CALENDAR_COLORS: Record<CalendarName, string> = {
  Work: '#C2671F',
  Family: '#2E9C6A',
  Personal: '#3B6FD8',
}
