import { CalendarIcon, CheckSquareIcon, HomeIcon, NewspaperIcon } from './Icons'

export type Tab = 'today' | 'calendar' | 'tasks' | 'briefings'

export const TABS = [
  { id: 'today', label: 'Today', Icon: HomeIcon },
  { id: 'calendar', label: 'Calendar', Icon: CalendarIcon },
  { id: 'tasks', label: 'Tasks', Icon: CheckSquareIcon },
  { id: 'briefings', label: 'Briefings', Icon: NewspaperIcon },
] as const
