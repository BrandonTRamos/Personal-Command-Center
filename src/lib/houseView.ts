import { fromISODate, houseDate, isISODate, monthLong } from './dates'
import { groupBy } from './lists'
import type { Task, Vendor } from '../data/types'
import { timeLabel } from './taskTime'
import { maintenanceOpenTask, maintenanceStatus, occurrenceSeason, usualVendorOf, type MaintenanceGroup, type maintenanceSections } from './maintenance'
import { bookingVendorOf, isBooked, isToBook } from './booking'
import { followUpLabel, isWaiting, waitingLabel } from './waiting'

type Sections = ReturnType<typeof maintenanceSections>
const activeGroups = (groups: MaintenanceGroup[]) => groups.filter((g) => !g.archived)
const percentOf = (done: number, total: number) => Math.round((done / total) * 100)

export type SeasonalRhythm = { label: string; done: number; total: number; percent: number }

export function seasonalRhythm(groups: MaintenanceGroup[], today: string): SeasonalRhythm | null {
  const year = Number(today.slice(0, 4)), month = Number(today.slice(5, 7))
  const isSpring = month >= 3 && month <= 8, fallYear = month <= 2 ? year - 1 : year, season = isSpring ? 'Spring' : 'Fall'
  // String comparison so Feb 29 works as an upper bound in any year.
  const [start, end] = isSpring ? [`${year}-01-01`, `${year}-08-31`] : [`${fallYear}-07-01`, `${fallYear + 1}-02-29`]
  const active = activeGroups(groups), inSeason = (date: string) => date >= start && date <= end
  const doneThisSeason = (h: Task) => {
    if (!h.doneAt || !inSeason(h.doneAt)) return false
    const anchor = occurrenceSeason(h)
    return !anchor || inSeason(anchor)
  }
  const seasonal = active.filter((g) => (g.current ?? g.root).maintenanceFrequency === season)
  if (seasonal.length) {
    const done = seasonal.filter((g) => g.history.some(doneThisSeason)).length
    return { label: `${season} upkeep`, done, total: seasonal.length, percent: percentOf(done, seasonal.length) }
  }
  if (!active.length) return null
  const scheduled = active.filter((g) => !!g.current?.due || g.pending).length
  return { label: 'Schedule coverage', done: scheduled, total: active.length, percent: percentOf(scheduled, active.length) }
}

const rowVendor = (group: MaintenanceGroup, task: Task, vendors: Vendor[]) => bookingVendorOf(task, vendors) ?? usualVendorOf(group, vendors)

export function rowCallVendor(group: MaintenanceGroup, vendors: Vendor[]): Vendor | null {
  const task = group.current
  if (group.archived || !task || (isToBook(task) && task.booker === 'agent')) return null
  const vendor = rowVendor(group, task, vendors)
  return vendor?.phone?.trim() ? vendor : null
}

export function agendaRow(group: MaintenanceGroup, today: string, now: Date, desktop: boolean) {
  const task = maintenanceOpenTask(group)
  const who = [!desktop && task.maintenanceArea, task.maintenanceWho].filter(Boolean).join(' · ')
  if (group.archived) return { meta: who, date: 'Archived' }
  if (group.pending) return { meta: who, date: 'Scheduling next…' }

  const { status, daysOverdue } = maintenanceStatus(group, today)
  const date = daysOverdue ? `${daysOverdue} ${daysOverdue === 1 ? 'day' : 'days'} late`
    : status === 'due_today' ? 'Today'
    : task.due ? houseDate(task.due, today)
    : task.maintenanceFrequency === 'Every few years' && !task.repeat ? 'Set interval' : 'Set date'
  const booking = isBooked(task) ? ['Booked', task.dueTime && timeLabel(task.dueTime)].filter(Boolean).join(' · ')
    : isToBook(task) ? (task.booker === 'agent' ? `${task.bookingBy || 'Agent'} booking` : 'To book') : ''
  const waiting = isWaiting(task) ? [waitingLabel(task, now), task.followUp && followUpLabel(task.followUp, now)] : []
  const meta = [booking, ...waiting].filter(Boolean).join(' · ') || who
  return { meta, date, status }
}

const monthLabel = (date: string | null | undefined, fallback: string) =>
  date && isISODate(date) ? `${monthLong(fromISODate(date))} ${date.slice(0, 4)}` : fallback

/** Keep the due-date order from sectionsForGroups and use the same cutoff as job details. */
export function futureAgenda(coming: MaintenanceGroup[], today: string) {
  const byStatus = groupBy(coming, group => maintenanceStatus(group, today).status)
  const soon = byStatus.get('due_soon') ?? []
  const later = groupBy(byStatus.get('later') ?? [], group => monthLabel(group.current?.due, 'Other dates'))
  return { soon, later: [...later] }
}

/** Preserve the newest-first order of maintenanceHistory, including undated legacy records. */
export function historyMonths(history: Task[]) {
  return [...groupBy(history, task => monthLabel(task.doneAt, 'Other completions'))]
}

export type MaintenanceFilter = 'active' | 'needs' | 'archived'
export type MaintenanceChip = { id: MaintenanceFilter; label: string; count: number | null }

export function maintenanceFilterChips(groups: MaintenanceGroup[], sections: Sections): MaintenanceChip[] {
  const archived = groups.filter((g) => g.archived).length
  return [
    { id: 'active', label: 'Active', count: groups.length - archived },
    { id: 'needs', label: 'Needs dates', count: sections.needsScheduling.length },
    { id: 'archived', label: 'Archived', count: archived || null },
  ]
}
