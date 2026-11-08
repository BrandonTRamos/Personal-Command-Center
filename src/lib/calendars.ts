import type { CalendarName } from '../data/types'

export const CALENDAR_NAMES: CalendarName[] = ['Work', 'Family', 'Personal']

// Work is the Outlook calendar (blue), Family the shared calendar (green), Personal the private one (purple-blue).
export const CALENDAR_COLORS: Record<CalendarName, string> = {
  Work: '#3B6FD8',
  Family: '#2E9C6A',
  Personal: '#7457D6',
}
