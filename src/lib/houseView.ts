import { houseDate } from './dates'
import type { HomeFact, Task, Vendor } from '../data/types'
import { factsForArea } from './homeFacts'
import { MAINTENANCE_JOB_COUNT, maintenanceOpenTask, maintenanceStatus, occurrenceSeason, usualVendorOf, type MaintenanceGroup, type maintenanceSections } from './maintenance'
import { appointmentLabel, bookingVendorOf, isBooked, isToBook } from './booking'
import { followUpLabel, isWaiting, waitingLabel } from './waiting'

type Sections = ReturnType<typeof maintenanceSections>
const activeGroups = (groups: MaintenanceGroup[]) => groups.filter((g) => !g.archived)
const activeJobsLabel = (n: number) => `${n} active ${n === 1 ? 'job' : 'jobs'}`
const percentOf = (done: number, total: number) => Math.round((done / total) * 100)

export function houseSummary(groups: MaintenanceGroup[], sections: Sections): string {
  if (!groups.length) return `${MAINTENANCE_JOB_COUNT}-job home maintenance checklist`
  const needs = sections.needsScheduling.length, overdue = sections.overdue.length, dueToday = sections.today.length
  const status = needs ? `${needs} ${needs === 1 ? 'needs a date' : 'need dates'}` : overdue ? `${overdue} overdue` : dueToday ? `${dueToday} due today` : 'All scheduled'
  return `${activeJobsLabel(activeGroups(groups).length)} · ${status}`
}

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
    return { label: `${season} rhythm`, done, total: seasonal.length, percent: percentOf(done, seasonal.length) }
  }
  if (!active.length) return null
  const scheduled = active.filter((g) => !!g.current?.due || g.pending).length
  return { label: 'Schedule coverage', done: scheduled, total: active.length, percent: percentOf(scheduled, active.length) }
}

export type HouseHero = { headline: string; detail: string; clear: boolean }

export function houseHero(groups: MaintenanceGroup[], sections: Sections, today: string): HouseHero {
  const activeLabel = activeJobsLabel(activeGroups(groups).length)
  const overdue = sections.overdue.length, dueToday = sections.today.length, needsDate = sections.needsScheduling.length, due = overdue + dueToday
  if (due) return {
    headline: `${due} ${due === 1 ? 'job needs' : 'jobs need'} attention`,
    detail: [overdue && `${overdue} overdue`, dueToday && `${dueToday} due today`, 'Also in Today and Tasks'].filter(Boolean).join(' · '),
    clear: false,
  }
  const next = sections.coming[0]?.current
  if (next) return { headline: 'Your next jobs are lined up.', detail: `${activeLabel} · Next up ${appointmentLabel({ due: next.due }, today)}`, clear: !needsDate }
  return { headline: needsDate ? 'Start with a first date.' : 'Your home, on your schedule.', detail: activeLabel, clear: !needsDate }
}

export function houseSetupPrompt(sections: Sections): string | null {
  const n = sections.needsScheduling.length
  return n ? `${n} ${n === 1 ? 'job needs' : 'jobs need'} a first date` : null
}

const rowVendor = (group: MaintenanceGroup, task: Task, vendors: Vendor[]) => bookingVendorOf(task, vendors) ?? usualVendorOf(group, vendors)

export function rowCallVendor(group: MaintenanceGroup, vendors: Vendor[]): Vendor | null {
  const task = group.current
  if (group.archived || !task || (isToBook(task) && task.booker === 'agent')) return null
  const vendor = rowVendor(group, task, vendors)
  return vendor?.phone?.trim() ? vendor : null
}

const STOP_WORDS = new Set(['the', 'and', 'for', 'with', 'your', 'from', 'that', 'this', 'check', 'test', 'clean', 'look', 'make', 'sure', 'around', 'when', 'have', 'into', 'every', 'about', 'most', 'more'])
const keywords = (text: string) => [...new Set(text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 4 && !STOP_WORDS.has(w)))]
const isYesNo = (value: string) => /^(yes|no)$/i.test(value.trim())

function capWords(text: string, max: number): string {
  if (text.length <= max) return text
  let out = ''
  for (const word of text.split(/\s+/)) {
    const next = out ? `${out} ${word}` : word
    if (next.length > max - 1) break
    out = next
  }
  return `${out || text.slice(0, max - 1)}…`
}

export function rowHomeFactHint(task: Pick<Task, 'title' | 'maintenanceArea'>, facts: HomeFact[]): string | null {
  const areaFacts = factsForArea(facts, task.maintenanceArea).filter((f) => !isYesNo(f.value))
  if (!areaFacts.length) return null
  const title = keywords(task.title)
  let best: HomeFact | null = null, bestScore = 0
  for (const f of areaFacts) {
    const text = `${f.label} ${f.value}`.toLowerCase()
    const score = title.filter((w) => text.includes(w)).length
    if (score > bestScore) { best = f; bestScore = score }
  }
  const chosen = best ?? (areaFacts.length === 1 ? areaFacts[0] : null)
  if (!chosen) return null
  const value = chosen.value.trim()
  if (value.length > 12) return capWords(value.split(', ')[0].trim(), 28)
  const size = chosen.label.trim().match(/(\S+)\s+size$/i)
  return size ? `${size[1][0].toUpperCase()}${size[1].slice(1)} ${value}` : capWords(`${chosen.label.trim()}: ${value}`, 32)
}

export function rowMetaLine(group: MaintenanceGroup, vendors: Vendor[], facts: HomeFact[]): { base: string; fact: string | null } {
  const task = maintenanceOpenTask(group)
  const vendor = !group.archived && group.current ? rowVendor(group, group.current, vendors)?.name : undefined
  return { base: [task.maintenanceArea, task.maintenanceFrequency, vendor].filter(Boolean).join(' · '), fact: vendor ? null : rowHomeFactHint(task, facts) }
}

export type HousePillTone = 'over' | 'booked' | 'agent' | 'wait' | 'neutral'
export type HousePill = { id: string; label: string; tone: HousePillTone; icon?: 'check' | 'spark' }

export function rowStatusPills(group: MaintenanceGroup, today: string, now: Date): HousePill[] {
  const task = maintenanceOpenTask(group), pills: HousePill[] = [], current = group.current
  if (group.archived) pills.push({ id: 'archived', label: 'Archived', tone: 'neutral' })
  else if (group.pending) pills.push({ id: 'pending', label: 'Scheduling next…', tone: 'wait' })
  else if (current) {
    const { status } = maintenanceStatus(group, today)
    if (status === 'overdue') pills.push({ id: 'overdue', label: `Overdue · ${houseDate(current.due!, today)}`, tone: 'over' })
    if (isBooked(current)) pills.push({ id: 'booked', label: `Booked · ${appointmentLabel(current, today)}`, tone: 'booked', icon: 'check' })
    else if (isToBook(current)) pills.push(current.booker === 'agent'
      ? { id: 'booking', label: `${current.bookingBy || 'Agent'} booking`, tone: 'agent', icon: 'spark' }
      : { id: 'booking', label: 'To book', tone: 'wait' })
    else if (status === 'due_today') pills.push({ id: 'due', label: 'Due today', tone: 'wait' })
    else if (status === 'due_soon' || status === 'later') pills.push({ id: 'due', label: `Due ${houseDate(current.due!, today)}`, tone: 'neutral' })
    else if (status === 'needs_scheduling') pills.push({ id: 'due', label: current.maintenanceFrequency === 'Every few years' && !current.repeat ? 'Needs interval' : 'Needs date', tone: 'neutral' })
    if (isWaiting(current)) {
      pills.push({ id: 'waiting', label: waitingLabel(current, now), tone: 'wait' })
      if (current.followUp) pills.push({ id: 'follow-up', label: followUpLabel(current.followUp, now), tone: 'wait' })
    }
  }
  if (task.maintenanceWho) pills.push({ id: 'who', label: task.maintenanceWho, tone: 'neutral' })
  return pills
}

export type ChecklistFilter = 'active' | 'needs' | 'archived'
export type ChecklistChip = { id: ChecklistFilter; label: string; count: number | null }

export function checklistFilterChips(groups: MaintenanceGroup[], sections: Sections): ChecklistChip[] {
  const archived = groups.filter((g) => g.archived).length
  return [
    { id: 'active', label: 'All active', count: groups.length - archived },
    { id: 'needs', label: 'Needs dates', count: sections.needsScheduling.length },
    { id: 'archived', label: 'Archived', count: archived || null },
  ]
}
