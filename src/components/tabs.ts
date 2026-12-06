import { CalendarIcon, CheckSquareIcon, HomeIcon, MoreIcon, NewspaperIcon, NotesIcon, WrenchIcon } from './Icons'

export type Tab = 'today' | 'calendar' | 'tasks' | 'house' | 'briefings'

/** Desktop pages; mobile has Notes and House as tabs and reaches Orders, Net worth and AWS through More. */
export type Page = Tab | 'aws' | 'notes' | 'orders' | 'netWorth'
export type MobileTab = Tab | 'notes' | 'more'

const PRIMARY_TABS = [
  { id: 'today', label: 'Today', Icon: HomeIcon },
  { id: 'calendar', label: 'Calendar', Icon: CalendarIcon },
  { id: 'tasks', label: 'Tasks', Icon: CheckSquareIcon },
] as const
const BRIEFINGS_TAB = { id: 'briefings', label: 'Briefings', Icon: NewspaperIcon } as const

const HOUSE_TAB = { id: 'house', label: 'House', Icon: WrenchIcon } as const

export const TABS = [...PRIMARY_TABS, HOUSE_TAB, BRIEFINGS_TAB] as const

export const MOBILE_TABS = [
  ...PRIMARY_TABS,
  BRIEFINGS_TAB,
  { id: 'notes', label: 'Notes', Icon: NotesIcon },
  HOUSE_TAB,
  { id: 'more', label: 'More', Icon: MoreIcon },
] as const
