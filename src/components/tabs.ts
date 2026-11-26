import { CalendarIcon, CheckSquareIcon, HomeIcon, MoreIcon, NewspaperIcon, WrenchIcon } from './Icons'

export type Tab = 'today' | 'calendar' | 'tasks' | 'house' | 'briefings'

/** Desktop pages; mobile reaches Notes, Orders, Net worth, House and AWS through More. */
export type Page = Tab | 'aws' | 'notes' | 'orders' | 'netWorth'
export type MobileTab = Exclude<Tab, 'house'> | 'more'

const PRIMARY_TABS = [
  { id: 'today', label: 'Today', Icon: HomeIcon },
  { id: 'calendar', label: 'Calendar', Icon: CalendarIcon },
  { id: 'tasks', label: 'Tasks', Icon: CheckSquareIcon },
] as const
const BRIEFINGS_TAB = { id: 'briefings', label: 'Briefings', Icon: NewspaperIcon } as const

export const TABS = [
  ...PRIMARY_TABS,
  { id: 'house', label: 'House', Icon: WrenchIcon },
  BRIEFINGS_TAB,
] as const

export const MOBILE_TABS = [
  ...PRIMARY_TABS,
  BRIEFINGS_TAB,
  { id: 'more', label: 'More', Icon: MoreIcon },
] as const
