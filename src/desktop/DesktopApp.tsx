import './desktop.css'
import type { AppData } from '../App'
import { AppLayout } from '../AppLayout'
import { usePanels } from '../lib/usePanels'
import { DesktopRail } from './DesktopRail'
import { BriefingsDesktop } from './BriefingsDesktop'
import { CalendarDesktop } from './CalendarDesktop'
import { TasksDesktop } from './TasksDesktop'
import { TodayDesktop } from './TodayDesktop'

// Only this lazy entry imports desktop views and their styles.
const views = { DesktopRail, BriefingsDesktop, CalendarDesktop, TasksDesktop, TodayDesktop }
export type DesktopViews = typeof views

export function DesktopApp({ data }: { data: AppData }) {
  const panels = usePanels()
  return <AppLayout data={data} panels={panels} desktop={views} />
}
