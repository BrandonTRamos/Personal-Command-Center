import { CalendarIcon, CheckSquareIcon, HomeIcon } from './Icons'

export type Tab = 'today' | 'calendar' | 'tasks'

export const TABS = [
  { id: 'today', label: 'Today', Icon: HomeIcon },
  { id: 'calendar', label: 'Calendar', Icon: CalendarIcon },
  { id: 'tasks', label: 'Tasks', Icon: CheckSquareIcon },
] as const
