import seed from '../data/maintenance.json'
import type { Task, Vendor } from '../data/types'
import { NO_BOOKING, UNBOOKED } from './booking'
import { isISODate } from './dates'
import { firstOnOrAfter, nextOccurrence, pinRule, type RepeatFrom } from './repeat'
import { nextOf, occurrenceAfter } from './tasks'
import { isWaiting, NOT_WAITING } from './waiting'

export type MaintenanceGroup = {
  id: string
  root: Task
  current?: Task
  history: Task[]
  archived: boolean
  pending: boolean
}

export type MaintenanceInput = { due: string | null; lastDone?: string | null; interval?: number | null; anchor?: string | null }
/** Who usually does a Job. Two imported Jobs carry a mixed label ("DIY or Pro", "DIY check; Pro if problems"), shown as-is until a choice is made. */
export const MAINTENANCE_WHO = ['DIY', 'Pro'] as const
export type MaintenanceWho = typeof MAINTENANCE_WHO[number]
/** The label as a DIY / Pro choice; null for a mixed imported label nobody has picked yet (counts as neither). */
export const maintenanceWhoChoice = (label: string | null | undefined): MaintenanceWho | null => MAINTENANCE_WHO.find(who => who === label) ?? null
/** `who` left out keeps the Job's current label; `usualVendorId` left out keeps its usual Vendor, null clears it. */
export type MaintenancePatch = MaintenanceInput & { title: string; description: string; notes: string; who?: MaintenanceWho; usualVendorId?: string | null }

export const maintenanceDate = (date: string | null | undefined) => date
  ? new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  : 'Not set'

/** Initial last-done snapshots are retained facts, separate from the occurrence chain. */
export const maintenanceHistoryOnly = (task: Task) => !!task.maintenanceId && task.id !== task.maintenanceId && !task.repeatOf

/** Non-secret, deterministic record identities. Fixed width keeps long-running recurrence keys bounded. */
export function maintenanceRecordId(...parts: string[]): string {
  const text = JSON.stringify(parts)
  const hash = (initial: number) => {
    let h = initial
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
    return (h >>> 0).toString(16).padStart(8, '0')
  }
  return `house-${[2166136261, 2246822519, 3266489917, 668265263].map(hash).join('')}`
}

/** How many Jobs the frozen checklist holds. */
export const MAINTENANCE_JOB_COUNT = seed.length

/** The frozen checklist as Task rows. Seasonal Jobs get their default Anchor's next date on or after `today`. */
export function maintenanceSeed(today: string): Task[] {
  return seed.map(row => ({
    id: row.id, maintenanceId: row.id, title: row.title, description: row.instructions, notes: row.notes,
    maintenanceArea: row.area, maintenanceWho: row.who, maintenanceFrequency: row.frequency,
    maintenanceArchived: false, done: false, category: 'Home', priority: 'normal',
    ...maintenanceSchedule({ maintenanceFrequency: row.frequency } as Task, { due: null }, today),
  }))
}

export function maintenanceGroups(tasks: Task[]): MaintenanceGroup[] {
  const families = new Map<string, Task[]>()
  for (const task of tasks) if (task.maintenanceId) {
    const family = families.get(task.maintenanceId) ?? []
    family.push(task)
    families.set(task.maintenanceId, family)
  }
  return [...families].map(([id, family]) => {
    const root = family.find(t => t.id === id) ?? family[0]
    const history = family.filter(t => t.done).sort((a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? '') || (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
    const current = family.filter(t => !t.done).sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '') || b.id.localeCompare(a.id))[0]
    return { id, root, current, history, archived: !!root.maintenanceArchived, pending: !current && history.length > 0 }
  }).sort((a, b) => (a.current ?? a.root).title.localeCompare((b.current ?? b.root).title))
}

/** What a Job's details open on: its current occurrence, else its latest entry. */
export const maintenanceOpenTask = (group: MaintenanceGroup) => group.current ?? group.history[0] ?? group.root

/**
 * The occurrence to open for a Job named by its id or any of its occurrence ids (a booked push's `/?house=<id>`),
 * or null when no Job has it (yet: the list may still be loading).
 */
export function maintenanceOpenTarget(groups: MaintenanceGroup[], id: string): string | null {
  const group = groups.find(g => g.id === id || g.root.id === id || g.current?.id === id || g.history.some(t => t.id === id))
  return group ? maintenanceOpenTask(group).id : null
}

/** Retained history and undated maintenance (unless waiting on someone) belong in House, not ordinary task lists. */
export function regularTasks(tasks: Task[]): Task[] {
  // A waiting Job shows like any waiting task (Tasks' Waiting tab, Today on its follow-up day), even before it has a date.
  const visible = new Set(maintenanceGroups(tasks).filter(g => !g.archived && g.current && (g.current.due || isWaiting(g.current))).map(g => g.current!.id))
  return tasks.filter(t => !t.maintenanceId || visible.has(t.id))
}

export const clearableCompletedTasks = (tasks: Task[]) => tasks.filter(t => t.done && !t.maintenanceId)

export const maintenanceHistory = (tasks: Task[]) => tasks.filter(t => t.maintenanceId && t.done)
  .sort((a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? '') || (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))

export function maintenanceSections(tasks: Task[], today: string) {
  const groups = maintenanceGroups(tasks).filter(g => !g.archived)
  const dated = groups.filter(g => g.current?.due).sort((a, b) => a.current!.due!.localeCompare(b.current!.due!))
  return {
    overdue: dated.filter(g => g.current!.due! < today),
    today: dated.filter(g => g.current!.due === today),
    coming: dated.filter(g => g.current!.due! > today),
    needsScheduling: groups.filter(g => g.current && !g.current.due),
    pending: groups.filter(g => g.pending),
  }
}

/** The Anchor a Spring or Fall Job gets when none was chosen (month-day). */
export const DEFAULT_ANCHORS: Record<string, string> = { Spring: '04-01', Fall: '10-01' }
export const isSeasonal = (task: Pick<Task, 'maintenanceFrequency'>) => !!DEFAULT_ANCHORS[task.maintenanceFrequency ?? '']
/** An open seasonal Occurrence with neither an Anchor nor a due date: the only kind the default-Anchor fill-in changes. */
export const needsDefaultAnchor = (task: Task) =>
  !!task.maintenanceId && !task.done && !task.maintenanceArchived && isSeasonal(task) && !task.repeat && !task.due

/**
 * Whether House should start the default-Anchor fill-in: never while one is running (a second run would write
 * the same rows and lose the version check), and only for rows not tried yet, so it doesn't start again each
 * time a row it just filled drops off the list, and a row that failed isn't retried in a loop.
 */
export function anchorFillDue(unanchored: readonly string[], tried: ReadonlySet<string>, running: boolean) {
  return !running && unanchored.some(id => !tried.has(id))
}

/** Due soon always means the next 14 days (not today), in the app and for agents alike. */
export const DUE_SOON_DAYS = 14

export type MaintenanceStatus = 'overdue' | 'due_today' | 'due_soon' | 'later' | 'needs_scheduling'
export type MaintenanceStatusInfo = { status: MaintenanceStatus | null; daysUntilDue: number | null; daysOverdue: number | null }

const dayNumber = (date: string) => Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10))) / 86_400_000

/** One status from the open occurrence's due date alone; none while the next occurrence waits on a retry. */
export function maintenanceStatus(group: MaintenanceGroup, today: string): MaintenanceStatusInfo {
  const due = group.current?.due
  if (!group.current) return { status: null, daysUntilDue: null, daysOverdue: null }
  if (!due) return { status: 'needs_scheduling', daysUntilDue: null, daysOverdue: null }
  const days = dayNumber(due) - dayNumber(today)
  if (days < 0) return { status: 'overdue', daysUntilDue: null, daysOverdue: -days }
  return { status: days === 0 ? 'due_today' : days <= DUE_SOON_DAYS ? 'due_soon' : 'later', daysUntilDue: days, daysOverdue: null }
}

const inDays = (days: number) => days === 1 ? 'tomorrow' : `in ${days} days`

/** "Overdue · 3 days", "Due today", "Due soon · tomorrow", "Later · in 40 days", "Needs scheduling"; '' with no open occurrence. */
export function maintenanceStatusLabel({ status, daysUntilDue, daysOverdue }: MaintenanceStatusInfo): string {
  switch (status) {
    case 'overdue': return `Overdue · ${daysOverdue} ${daysOverdue === 1 ? 'day' : 'days'}`
    case 'due_today': return 'Due today'
    case 'due_soon': return `Due soon · ${inDays(daysUntilDue!)}`
    case 'later': return `Later · ${inDays(daysUntilDue!)}`
    case 'needs_scheduling': return 'Needs scheduling'
    default: return ''
  }
}

/** What needs attention in the next `days` days: overdue, due by then, needing a date, or waiting on a retry. Archived jobs never. */
export function maintenanceDueWithin(groups: MaintenanceGroup[], today: string, days: number): MaintenanceGroup[] {
  return groups.filter(group => {
    if (group.archived) return false
    if (group.pending) return true
    const { status, daysUntilDue } = maintenanceStatus(group, today)
    return status === 'overdue' || status === 'needs_scheduling' || (daysUntilDue !== null && daysUntilDue <= days)
  })
}

export function maintenanceInterval(task: Task): number | undefined {
  const specified = task.repeat?.match(/(?:^|;)INTERVAL=(\d+)/)?.[1]
  if (specified) return Number(specified)
  if (task.repeat) return 1
  return task.maintenanceFrequency === 'Every few years' ? undefined : task.maintenanceFrequency === 'Every 3 months' ? 3 : 1
}

export function maintenanceSchedule(task: Task, input: MaintenanceInput, today: string): { due: string | null; repeat?: string; repeatFrom: RepeatFrom } {
  for (const date of [input.due, input.lastDone, input.anchor]) if (date && !isISODate(date)) throw new Error('Enter a valid date.')
  if (input.lastDone && input.lastDone > today) throw new Error('Last done cannot be in the future.')
  const frequency = task.maintenanceFrequency
  let repeat: string | undefined
  const seasonal = frequency === 'Spring' || frequency === 'Fall'
  const repeatFrom: RepeatFrom = seasonal ? 'due' : 'done'
  if (seasonal) {
    const anchor = input.anchor || (!task.repeat ? input.due || input.lastDone || `${today.slice(0, 4)}-${DEFAULT_ANCHORS[frequency]}` : null)
    if (anchor) {
      const month = Number(anchor.slice(5, 7))
      if (!(frequency === 'Spring' ? [3, 4, 5] : [9, 10, 11]).includes(month)) throw new Error(`Choose a ${frequency.toLowerCase()} anchor date.`)
      repeat = pinRule('FREQ=YEARLY', anchor)
    } else repeat = task.repeat
  } else {
    if (input.interval === null && frequency !== 'Every few years') throw new Error('Choose a repeat interval.')
    const interval = input.interval === null ? undefined : input.interval ?? maintenanceInterval(task)
    if (interval !== undefined) {
      if (!Number.isInteger(interval) || interval < 1 || interval > 999) throw new Error('Choose a whole interval from 1 to 999.')
      const unit = frequency === 'Monthly' || frequency === 'Every 3 months' ? 'MONTHLY' : 'YEARLY'
      repeat = `FREQ=${unit}${interval === 1 ? '' : `;INTERVAL=${interval}`}`
    }
  }
  const derived = !input.due && input.lastDone && repeat ? nextOccurrence(repeat, repeatFrom, input.lastDone, input.lastDone)?.due : null
  // A seasonal Job left without a due date first comes due on its next Anchor day, so a default is never overdue.
  const firstAnchor = seasonal && !input.due && !derived && repeat ? firstOnOrAfter(repeat, today) : null
  return { due: input.due || derived || firstAnchor || null, repeat, repeatFrom }
}

/** How far before its Anchor day a seasonal Occurrence can be moved (Booked or edited) and still be that season's. */
const SEASON_LEAD_DAYS = 90

/**
 * The Anchor date of the season a seasonal Occurrence belongs to, wherever it was moved: the next Anchor on or after its
 * due date when that's at most 90 days ahead (Booked or edited earlier), otherwise the latest one on or before it
 * (postponed, however far).
 */
function seasonAnchor(rule: string, due: string): string | null {
  const after = firstOnOrAfter(rule, due)
  if (after && after <= plusDays(due, SEASON_LEAD_DAYS)) return after
  // The window back to a year before can hold two Anchors; the later one is the latest.
  let before = firstOnOrAfter(rule, plusDays(due, -366))
  const later = before && firstOnOrAfter(rule, plusDays(before, 1))
  if (later && later <= due) before = later
  return before && before <= due ? before : after
}

/** The Anchor date of the season a seasonal Occurrence belongs to (`seasonAnchor`); null without a due date or rule, or with a rule that can't be read. */
export function occurrenceSeason(task: Pick<Task, 'repeat' | 'due'>): string | null {
  if (!task.repeat || !task.due) return null
  try {
    return seasonAnchor(task.repeat, task.due)
  } catch {
    return null
  }
}

/**
 * When a completed Occurrence's Job next comes due. A seasonal one comes due once per season: on the first Anchor date
 * after both its season's Anchor (`seasonAnchor`, so a date moved up to 90 days before the Anchor day, or postponed
 * past it, still counts as this season) and the completion day. Everything else, and a seasonal one with no due date,
 * follows its rule.
 */
function maintenanceNext(task: Task, completedOn: string) {
  if (!isSeasonal(task) || !task.repeat || !task.due || task.repeatFrom === 'done') return nextOf(task, completedOn)
  try {
    const season = seasonAnchor(task.repeat, task.due)
    const next = season && nextOccurrence(task.repeat, 'due', season, completedOn)
    return next ? { due: next.due, repeat: next.rule } : null
  } catch {
    return null
  }
}

export function maintenanceSuccessor(task: Task, completedOn: string): Task {
  const next = maintenanceNext(task, completedOn)
  return {
    ...(next ? occurrenceAfter(task, next) : { ...task, due: null, done: false }),
    id: maintenanceRecordId('next', task.id),
    repeatOf: task.id,
    nextId: undefined,
    done: false, doneAt: undefined, createdAt: undefined, updatedAt: undefined,
    notes: task.notes, maintenanceError: undefined,
    // The usual Vendor carries on; `occurrenceAfter` (shared with ordinary tasks) doesn't know it.
    usualVendorId: task.usualVendorId,
    // Service details belong to the visit that was done, never the next one (the no-rule branch copies everything).
    serviceBy: undefined, serviceVendorId: undefined, serviceCost: undefined, serviceNotes: undefined,
    // Each visit is booked separately; a Booked one's time was the appointment's, so it goes too.
    ...(task.bookingState === 'booked' ? UNBOOKED : NO_BOOKING),
    // The next one starts open, not waiting (the no-rule branch copies everything; `occurrenceAfter` already drops it).
    ...NOT_WAITING,
  }
}

/**
 * The fields on an open Occurrence that point at a Vendor. Removing a Vendor clears each of them (`clearVendorLinks`);
 * a booking keeps its state without its Vendor.
 */
export const VENDOR_LINKS = ['usualVendorId', 'bookingVendorId'] as const satisfies readonly (keyof Task)[]

/** The Vendor a Job usually uses: its open Occurrence's link, if that Vendor is still in the list. */
export function usualVendorOf(group: MaintenanceGroup, vendors: Vendor[]): Vendor | undefined {
  const id = group.current?.usualVendorId
  return id ? vendors.find(v => v.id === id) : undefined
}

/** The Jobs (archived ones too) whose open Occurrence names this Vendor as its usual one. */
export function jobsUsingVendor(groups: MaintenanceGroup[], vendorId: string): MaintenanceGroup[] {
  return groups.filter(g => g.current?.usualVendorId === vendorId)
}

export type PostponeBy = { days: number } | { date: string }
export const POSTPONE_MAX_DAYS = 365
function plusDays(date: string, days: number) {
  return new Date(Date.parse(date + 'T12:00:00Z') + days * 86_400_000).toISOString().slice(0, 10)
}

/** Postpone's new due date for an open, dated occurrence: 1 to 365 days on, or a picked date after the current one. */
export function postponedDue(task: Task, by: PostponeBy) {
  if (task.done) throw new Error('Completed entries are retained history. Postpone the current occurrence instead.')
  if (!task.due) throw new Error('This job has no due date to postpone. Set one by editing the job.')
  if ('days' in by) {
    if (!Number.isInteger(by.days) || by.days < 1 || by.days > POSTPONE_MAX_DAYS) throw new Error(`Postpone by 1 to ${POSTPONE_MAX_DAYS} days.`)
  } else if (!isISODate(by.date)) throw new Error('Enter a valid date.')
  const due = 'days' in by ? plusDays(task.due, by.days) : by.date
  if (due <= task.due) throw new Error(`Pick a date later than ${maintenanceDate(task.due)}.`)
  return due
}
