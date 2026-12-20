import {
  CalendarIcon,
  CheckSquareIcon,
  HomeIcon,
  MoreIcon,
  NewspaperIcon,
  NotesIcon,
  PackageIcon,
  ServerIcon,
  TrendIcon,
  WrenchIcon,
} from './Icons'

export type Tab = 'today' | 'calendar' | 'tasks' | 'house' | 'briefings'

/** Desktop pages; the phone reaches Notes, House, Orders, Net worth and AWS through More. */
export type Page = Tab | 'aws' | 'notes' | 'orders' | 'netWorth'
export type MobileTab = 'today' | 'calendar' | 'tasks' | 'briefings' | 'more'

const PRIMARY_TABS = [
  { id: 'today', label: 'Today', Icon: HomeIcon },
  { id: 'calendar', label: 'Calendar', Icon: CalendarIcon },
  { id: 'tasks', label: 'Tasks', Icon: CheckSquareIcon },
] as const
const BRIEFINGS_TAB = { id: 'briefings', label: 'Briefings', Icon: NewspaperIcon } as const

export const TABS = [
  ...PRIMARY_TABS,
  BRIEFINGS_TAB,
  { id: 'notes', label: 'Notes', Icon: NotesIcon },
  { id: 'house', label: 'House', Icon: WrenchIcon },
  { id: 'orders', label: 'Orders', Icon: PackageIcon },
  { id: 'netWorth', label: 'Net worth', Icon: TrendIcon },
  { id: 'aws', label: 'AWS', Icon: ServerIcon },
] as const

export const MOBILE_TABS = [...PRIMARY_TABS, BRIEFINGS_TAB, { id: 'more', label: 'More', Icon: MoreIcon }] as const

/** The phone tab a page sits under: every page reached through More keeps More selected. */
export function mobileTabOf(page: Page | 'more'): MobileTab {
  return page === 'today' || page === 'calendar' || page === 'tasks' || page === 'briefings' ? page : 'more'
}
