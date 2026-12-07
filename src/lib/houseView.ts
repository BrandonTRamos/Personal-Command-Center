// What the House screen says about the checklist as a whole (its header line and the hero's seasonal rhythm) and
// about each job row (its pills, the line under its title and whom to call). Pure: no DOM or AWS imports, so it stays testable.
import type { HomeFact, Task, Vendor } from '../data/types'
import { factsForArea } from './homeFacts'
import { MAINTENANCE_JOB_COUNT, maintenanceOpenTask, maintenanceStatus, occurrenceSeason, usualVendorOf, type MaintenanceGroup, type maintenanceSections } from './maintenance'
import { appointmentLabel, bookingVendorOf, isBooked, isToBook } from './booking'
import { followUpLabel, isWaiting, waitingLabel } from './waiting'

type Sections = ReturnType<typeof maintenanceSections>

const activeGroups = (groups: MaintenanceGroup[]) => groups.filter(g => !g.archived)
const activeJobsLabel = (n: number) => `${n} active ${n === 1 ? 'job' : 'jobs'}`

/** The header's live line: "27 active jobs · 4 need dates", or what to fix first, else "All scheduled". */
export function houseSummary(groups: MaintenanceGroup[], sections: Sections): string {
  if (!groups.length) return `${MAINTENANCE_JOB_COUNT}-job home maintenance checklist`
  const active = activeGroups(groups).length
  const needs = sections.needsScheduling.length
  const overdue = sections.overdue.length
  const dueToday = sections.today.length
  const status = needs ? `${needs} ${needs === 1 ? 'needs a date' : 'need dates'}`
    : overdue ? `${overdue} overdue`
      : dueToday ? `${dueToday} due today`
        : 'All scheduled'
  return `${activeJobsLabel(active)} · ${status}`
}

export type SeasonalRhythm = {
  /** "Spring rhythm" or "Fall rhythm", else "Schedule coverage" when no active job belongs to this season. */
  label: string
  done: number
  total: number
  /** Whole number 0 to 100. */
  percent: number
}

const percentOf = (done: number, total: number) => Math.round((done / total) * 100)

/**
 * How far along this season's Spring or Fall jobs are. March to August is Spring's cycle, counting work done from
 * Jan 1 (an early completion up to SEASON_LEAD_DAYS before its April 1 Anchor counts toward it) to Aug 31.
 * September to February is Fall's, counting from Jul 1 to the end of the next February. The completed Occurrence must
 * also belong to this season by the scheduling rule (`occurrenceSeason`), so last season's, finished late, doesn't count
 * when the Job is due again this season. With no active job of the season it falls back to how many active jobs have
 * a date; null with no active jobs at all.
 */
export function seasonalRhythm(groups: MaintenanceGroup[], today: string): SeasonalRhythm | null {
  const year = Number(today.slice(0, 4))
  const month = Number(today.slice(5, 7))
  const isSpring = month >= 3 && month <= 8
  const fallYear = month <= 2 ? year - 1 : year
  const season = isSpring ? 'Spring' : 'Fall'
  // String comparison, so Feb 29 works as an upper bound in any year.
  const [start, end] = isSpring ? [`${year}-01-01`, `${year}-08-31`] : [`${fallYear}-07-01`, `${fallYear + 1}-02-29`]
  const active = activeGroups(groups)
  const inSeason = (date: string) => date >= start && date <= end
  const doneThisSeason = (h: Task) => {
    if (!h.doneAt || !inSeason(h.doneAt)) return false
    const anchor = occurrenceSeason(h)
    return !anchor || inSeason(anchor)
  }
  const seasonal = active.filter(g => (g.current ?? g.root).maintenanceFrequency === season)
  if (seasonal.length) {
    const done = seasonal.filter(g => g.history.some(doneThisSeason)).length
    return { label: `${season} rhythm`, done, total: seasonal.length, percent: percentOf(done, seasonal.length) }
  }
  if (!active.length) return null
  const scheduled = active.filter(g => !!g.current?.due || g.pending).length
  return { label: 'Schedule coverage', done: scheduled, total: active.length, percent: percentOf(scheduled, active.length) }
}

export type HouseHero = {
  headline: string
  detail: string
  /** Nothing overdue, due today or needing a first date: the hero takes the brief's all-clear green edge. */
  clear: boolean
}

/** The Upcoming hero's headline and the line under it: what needs attention, else when the next job is. */
export function houseHero(groups: MaintenanceGroup[], sections: Sections, today: string): HouseHero {
  const activeLabel = activeJobsLabel(activeGroups(groups).length)
  const overdue = sections.overdue.length
  const dueToday = sections.today.length
  const needsDate = sections.needsScheduling.length
  const due = overdue + dueToday
  if (due) return {
    headline: `${due} ${due === 1 ? 'job needs' : 'jobs need'} attention`,
    detail: [overdue && `${overdue} overdue`, dueToday && `${dueToday} due today`, 'Also in Today and Tasks'].filter(Boolean).join(' · '),
    clear: false,
  }
  const next = sections.coming[0]?.current
  if (next) return { headline: 'Your next jobs are lined up.', detail: `${activeLabel} · Next up ${appointmentLabel({ due: next.due }, today)}`, clear: !needsDate }
  return { headline: needsDate ? 'Start with a first date.' : 'Your home, on your schedule.', detail: activeLabel, clear: !needsDate }
}

/** The hero's setup pill: "17 jobs need a first date", or null when every active job has one. */
export function houseSetupPrompt(sections: Sections): string | null {
  const n = sections.needsScheduling.length
  return n ? `${n} ${n === 1 ? 'job needs' : 'jobs need'} a first date` : null
}

/** The vendor a job row names: the booked one, else the usual one. */
const rowVendor = (group: MaintenanceGroup, task: Task, vendors: Vendor[]) => bookingVendorOf(task, vendors) ?? usualVendorOf(group, vendors)

/** The vendor a row's Call button rings: the booked one, else the usual one, with a phone number; none while an agent arranges it. */
export function rowCallVendor(group: MaintenanceGroup, vendors: Vendor[]): Vendor | null {
  const task = group.current
  if (group.archived || !task) return null
  if (isToBook(task) && task.booker === 'agent') return null
  const vendor = rowVendor(group, task, vendors)
  return vendor?.phone?.trim() ? vendor : null
}

// Words too common in Job titles to tie a fact to a Job.
const STOP_WORDS = new Set(['the', 'and', 'for', 'with', 'your', 'from', 'that', 'this', 'check', 'test', 'clean', 'look', 'make', 'sure', 'around', 'when', 'have', 'into', 'every', 'about', 'most', 'more'])
const keywords = (text: string) => [...new Set(text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length >= 4 && !STOP_WORDS.has(w)))]
const isYesNo = (value: string) => /^(yes|no)$/i.test(value.trim())

/** `text` cut on a word boundary so it, with its "…", is at most `max` characters. */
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

/**
 * A short Home fact for a job row's meta line ("Filter 16×25×1", "Rheem 50 gal gas"): the fact in the Job's area whose
 * label and value hold the most of the title's words (anywhere, ignoring case, so "filter" finds "Filters"), else the
 * area's only fact. A long value is cut before its first ", ". Yes/No facts belong in the details, never here.
 */
export function rowHomeFactHint(task: Pick<Task, 'title' | 'maintenanceArea'>, facts: HomeFact[]): string | null {
  const areaFacts = factsForArea(facts, task.maintenanceArea).filter(f => !isYesNo(f.value))
  if (!areaFacts.length) return null
  const title = keywords(task.title)
  let best: HomeFact | null = null
  let bestScore = 0
  for (const f of areaFacts) {
    const text = `${f.label} ${f.value}`.toLowerCase()
    const score = title.filter(w => text.includes(w)).length
    if (score > bestScore) { best = f; bestScore = score }
  }
  const chosen = best ?? (areaFacts.length === 1 ? areaFacts[0] : null)
  if (!chosen) return null
  const value = chosen.value.trim()
  if (value.length > 12) return capWords(value.split(', ')[0].trim(), 28)
  const size = chosen.label.trim().match(/(\S+)\s+size$/i)
  if (size) return `${size[1][0].toUpperCase()}${size[1].slice(1)} ${value}`
  return capWords(`${chosen.label.trim()}: ${value}`, 32)
}

/**
 * The line under a job row's title: area · how often · the booked (else usual) vendor, or, with no vendor, a matching
 * Home fact to show emphasised after it. Never both, so the line stays on one line on a phone.
 */
export function rowMetaLine(group: MaintenanceGroup, vendors: Vendor[], facts: HomeFact[]): { base: string; fact: string | null } {
  const task = maintenanceOpenTask(group)
  const vendor = !group.archived && group.current ? rowVendor(group, group.current, vendors)?.name : undefined
  const base = [task.maintenanceArea, task.maintenanceFrequency, vendor].filter(Boolean).join(' · ')
  return { base, fact: vendor ? null : rowHomeFactHint(task, facts) }
}

/** A job row pill's colour: red overdue, green booked, purple an agent arranging it, amber waiting on something, else grey. */
export type HousePillTone = 'over' | 'booked' | 'agent' | 'wait' | 'neutral'
export type HousePill = {
  id: string
  label: string
  tone: HousePillTone
  /** A leading icon: a check for Booked, a spark for an agent's booking. */
  icon?: 'check' | 'spark'
}

/** "Nov 1", with the year when it isn't `today`'s. */
const shortDate = (date: string, today: string) => new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(date.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }) })

/**
 * A job row's pills, most urgent first: Archived or Scheduling next…; Overdue (kept beside a booking, so urgency is
 * never hidden); Booked, an agent's booking or To book, else when it's due or what it needs; waiting on someone and
 * its follow-up day; then who does it (DIY, Pro or a mixed imported label).
 */
export function rowStatusPills(group: MaintenanceGroup, today: string, now: Date): HousePill[] {
  const task = maintenanceOpenTask(group)
  const pills: HousePill[] = []
  const current = group.current
  if (group.archived) pills.push({ id: 'archived', label: 'Archived', tone: 'neutral' })
  else if (group.pending) pills.push({ id: 'pending', label: 'Scheduling next…', tone: 'wait' })
  else if (current) {
    const { status } = maintenanceStatus(group, today)
    if (status === 'overdue') pills.push({ id: 'overdue', label: `Overdue · ${shortDate(current.due!, today)}`, tone: 'over' })
    if (isBooked(current)) pills.push({ id: 'booked', label: `Booked · ${appointmentLabel(current, today)}`, tone: 'booked', icon: 'check' })
    else if (isToBook(current)) pills.push(current.booker === 'agent'
      ? { id: 'booking', label: `${current.bookingBy || 'Agent'} booking`, tone: 'agent', icon: 'spark' }
      : { id: 'booking', label: 'To book', tone: 'wait' })
    else if (status === 'due_today') pills.push({ id: 'due', label: 'Due today', tone: 'wait' })
    else if (status === 'due_soon' || status === 'later') pills.push({ id: 'due', label: `Due ${shortDate(current.due!, today)}`, tone: 'neutral' })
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

/** Checklist's filter chips with live counts: "All active 27", "Needs dates 4", and "Archived" (its count only once something is). */
export function checklistFilterChips(groups: MaintenanceGroup[], sections: Sections): ChecklistChip[] {
  const archived = groups.filter(g => g.archived).length
  return [
    { id: 'active', label: 'All active', count: groups.length - archived },
    { id: 'needs', label: 'Needs dates', count: sections.needsScheduling.length },
    { id: 'archived', label: 'Archived', count: archived || null },
  ]
}
