import { CalendarIcon, CheckSquareIcon, HomeIcon, NewspaperIcon, WrenchIcon } from './Icons'

export type Tab = 'today' | 'calendar' | 'tasks' | 'house' | 'briefings'

export const TABS = [
  { id: 'today', label: 'Today', Icon: HomeIcon },
  { id: 'calendar', label: 'Calendar', Icon: CalendarIcon },
  { id: 'tasks', label: 'Tasks', Icon: CheckSquareIcon },
  { id: 'house', label: 'House', Icon: WrenchIcon },
  { id: 'briefings', label: 'Briefings', Icon: NewspaperIcon },
] as const
