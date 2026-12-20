import type { Task, Vendor } from '../data/types'
import { NO_BOOKING, UNBOOKED } from './booking'
import { dayNumber, houseDate, isISODate } from './dates'
import { firstOnOrAfter, nextOccurrence, pinRule, type RepeatFrom } from './repeat'
import { nextOf, occurrenceAfter } from './tasks'
import { isWaiting, NOT_WAITING } from './waiting'
export { maintenanceSeed, missingJobs } from './maintenanceSeed'

export type MaintenanceGroup = {
  id: string
  root: Task
  current?: Task
  history: Task[]
  archived: boolean
  pending: boolean
}
export type MaintenanceInput = {
  due: string | null
  lastDone?: string | null
  interval?: number | null
  anchor?: string | null
}
export const MAINTENANCE_WHO = ['DIY', 'Pro'] as const
export type MaintenanceWho = (typeof MAINTENANCE_WHO)[number]
export const maintenanceWhoChoice = (label: string | null | undefined): MaintenanceWho | null =>
  MAINTENANCE_WHO.find((who) => who === label) ?? null
export type MaintenancePatch = MaintenanceInput & {
  title: string
  description: string
  notes: string
  who?: MaintenanceWho
  tags?: string[]
  usualVendorId?: string | null
}

// Preserve entry order and the first spelling, both on a job and in the reuse picker.
export function maintenanceTags(values: string[]) {
  const tags = new Map<string, string>()
  for (const value of values) {
    const tag = value.trim().replace(/\s+/g, ' ')
    if (tag && !tags.has(tag.toLowerCase())) tags.set(tag.toLowerCase(), tag)
  }
  return [...tags.values()]
}

export const maintenanceDate = (date: string | null | undefined) => (date ? houseDate(date) : 'Not set')
export const maintenanceHistoryOnly = (task: Task) =>
  !!task.maintenanceId && task.id !== task.maintenanceId && !task.repeatOf
// Kept as a constant so startup screens do not pull maintenance.json into the initial bundle.
export const MAINTENANCE_JOB_COUNT = 27

export function maintenanceRecordId(...parts: string[]): string {
  const text = JSON.stringify(parts)
  const hash = (initial: number) => {
    let h = initial
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
    return (h >>> 0).toString(16).padStart(8, '0')
  }
  return `house-${[2166136261, 2246822519, 3266489917, 668265263].map(hash).join('')}`
}

const latestDone = (a: Task, b: Task) =>
  (b.doneAt ?? '').localeCompare(a.doneAt ?? '') || (b.createdAt ?? '').localeCompare(a.createdAt ?? '')
const latestOpen = (a: Task, b: Task) =>
  (b.createdAt ?? '').localeCompare(a.createdAt ?? '') || b.id.localeCompare(a.id)

function jobsById(tasks: Task[]) {
  const jobs = new Map<string, MaintenanceGroup>()
  for (const task of tasks) {
    const id = task.maintenanceId
    if (!id) continue
    let job = jobs.get(id)
    if (!job) {
      job = { id, root: task, current: undefined, history: [], archived: !!task.maintenanceArchived, pending: true }
      jobs.set(id, job)
    } else if (task.id === id && job.root.id !== id) {
      job.root = task
      job.archived = !!task.maintenanceArchived
    }
    if (task.done) job.history.push(task)
    else if (!job.current || latestOpen(task, job.current) < 0) {
      job.current = task
      job.pending = false
    }
  }
  return jobs
}

export function maintenanceGroups(tasks: Task[]): MaintenanceGroup[] {
  const groups = [...jobsById(tasks).values()]
  for (const group of groups) group.history.sort(latestDone)
  return groups.sort((a, b) => (a.current ?? a.root).title.localeCompare((b.current ?? b.root).title))
}

export const maintenanceOpenTask = (group: MaintenanceGroup) => group.current ?? group.history[0] ?? group.root
export function maintenanceOpenTarget(groups: MaintenanceGroup[], id: string): string | null {
  const group = groups.find(
    (g) => g.id === id || g.root.id === id || g.current?.id === id || g.history.some((t) => t.id === id),
  )
  return group ? maintenanceOpenTask(group).id : null
}

export function regularTasks(tasks: Task[]): Task[] {
  const visible = new Set<string>()
  for (const { archived, current } of jobsById(tasks).values()) {
    if (!archived && current && (current.due || isWaiting(current))) visible.add(current.id)
  }
  return tasks.filter((t) => !t.maintenanceId || visible.has(t.id))
}

export const clearableCompletedTasks = (tasks: Task[]) => tasks.filter((t) => t.done && !t.maintenanceId)
export const maintenanceHistory = (tasks: Task[]) => tasks.filter((t) => t.maintenanceId && t.done).sort(latestDone)
export const maintenanceSections = (tasks: Task[], today: string) => sectionsForGroups(maintenanceGroups(tasks), today)

export function sectionsForGroups(all: MaintenanceGroup[], today: string) {
  const groups = all.filter((g) => !g.archived)
  const dated = groups.filter((g) => g.current?.due).sort((a, b) => a.current!.due!.localeCompare(b.current!.due!))
  return {
    overdue: dated.filter((g) => g.current!.due! < today),
    today: dated.filter((g) => g.current!.due === today),
    coming: dated.filter((g) => g.current!.due! > today),
    needsScheduling: groups.filter((g) => g.current && !g.current.due),
    pending: groups.filter((g) => g.pending),
  }
}

export const DEFAULT_ANCHORS: Record<string, string> = { Spring: '04-01', Fall: '10-01' }
export const isSeasonal = (task: Pick<Task, 'maintenanceFrequency'>) =>
  !!DEFAULT_ANCHORS[task.maintenanceFrequency ?? '']
export const DUE_SOON_DAYS = 14

export type MaintenanceStatus = 'overdue' | 'due_today' | 'due_soon' | 'later' | 'needs_scheduling'
export type MaintenanceStatusInfo = {
  status: MaintenanceStatus | null
  daysUntilDue: number | null
  daysOverdue: number | null
}

export function maintenanceStatus(group: MaintenanceGroup, today: string): MaintenanceStatusInfo {
  const due = group.current?.due
  if (!group.current) return { status: null, daysUntilDue: null, daysOverdue: null }
  if (!due) return { status: 'needs_scheduling', daysUntilDue: null, daysOverdue: null }
  const days = dayNumber(due) - dayNumber(today)
  if (days < 0) return { status: 'overdue', daysUntilDue: null, daysOverdue: -days }
  return {
    status: days === 0 ? 'due_today' : days <= DUE_SOON_DAYS ? 'due_soon' : 'later',
    daysUntilDue: days,
    daysOverdue: null,
  }
}

const inDays = (days: number) => (days === 1 ? 'tomorrow' : `in ${days} days`)

export function maintenanceStatusLabel({ status, daysUntilDue, daysOverdue }: MaintenanceStatusInfo): string {
  switch (status) {
    case 'overdue':
      return `Overdue · ${daysOverdue} ${daysOverdue === 1 ? 'day' : 'days'}`
    case 'due_today':
      return 'Due today'
    case 'due_soon':
      return `Due soon · ${inDays(daysUntilDue!)}`
    case 'later':
      return `Later · ${inDays(daysUntilDue!)}`
    case 'needs_scheduling':
      return 'Needs scheduling'
    default:
      return ''
  }
}

export function maintenanceDueWithin(groups: MaintenanceGroup[], today: string, days: number): MaintenanceGroup[] {
  return groups.filter((group) => {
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
  return task.maintenanceFrequency === 'Every few years'
    ? undefined
    : task.maintenanceFrequency === 'Every 3 months'
      ? 3
      : 1
}

export function maintenanceSchedule(
  task: Task,
  input: MaintenanceInput,
  today: string,
): { due: string | null; repeat?: string; repeatFrom: RepeatFrom } {
  for (const date of [input.due, input.lastDone, input.anchor])
    if (date && !isISODate(date)) throw new Error('Enter a valid date.')
  if (input.lastDone && input.lastDone > today) throw new Error('Last done cannot be in the future.')
  const frequency = task.maintenanceFrequency
  let repeat: string | undefined
  const seasonal = frequency === 'Spring' || frequency === 'Fall'
  const repeatFrom: RepeatFrom = seasonal ? 'due' : 'done'
  if (seasonal) {
    const anchor =
      input.anchor ||
      (!task.repeat ? input.due || input.lastDone || `${today.slice(0, 4)}-${DEFAULT_ANCHORS[frequency]}` : null)
    if (anchor) {
      if (!(frequency === 'Spring' ? [3, 4, 5] : [9, 10, 11]).includes(Number(anchor.slice(5, 7))))
        throw new Error(`Choose a ${frequency.toLowerCase()} anchor date.`)
      repeat = pinRule('FREQ=YEARLY', anchor)
    } else repeat = task.repeat
  } else {
    if (input.interval === null && frequency !== 'Every few years') throw new Error('Choose a repeat interval.')
    const interval = input.interval === null ? undefined : (input.interval ?? maintenanceInterval(task))
    if (interval !== undefined) {
      if (!Number.isInteger(interval) || interval < 1 || interval > 999)
        throw new Error('Choose a whole interval from 1 to 999.')
      const unit = frequency === 'Monthly' || frequency === 'Every 3 months' ? 'MONTHLY' : 'YEARLY'
      repeat = `FREQ=${unit}${interval === 1 ? '' : `;INTERVAL=${interval}`}`
    }
  }
  const derived =
    !input.due && input.lastDone && repeat
      ? nextOccurrence(repeat, repeatFrom, input.lastDone, input.lastDone)?.due
      : null
  const firstAnchor = seasonal && !input.due && !derived && repeat ? firstOnOrAfter(repeat, today) : null
  return { due: input.due || derived || firstAnchor || null, repeat, repeatFrom }
}

const SEASON_LEAD_DAYS = 90
const plusDays = (date: string, days: number) =>
  new Date(Date.parse(date + 'T12:00:00Z') + days * 86_400_000).toISOString().slice(0, 10)

function seasonAnchor(rule: string, due: string): string | null {
  const after = firstOnOrAfter(rule, due)
  if (after && after <= plusDays(due, SEASON_LEAD_DAYS)) return after
  let before = firstOnOrAfter(rule, plusDays(due, -366))
  const later = before && firstOnOrAfter(rule, plusDays(before, 1))
  if (later && later <= due) before = later
  return before && before <= due ? before : after
}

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
    done: false,
    doneAt: undefined,
    createdAt: undefined,
    updatedAt: undefined,
    notes: task.notes,
    maintenanceTags: task.maintenanceTags,
    maintenanceError: undefined,
    usualVendorId: task.usualVendorId,
    serviceBy: undefined,
    serviceVendorId: undefined,
    serviceCost: undefined,
    serviceNotes: undefined,
    ...(task.bookingState === 'booked' ? UNBOOKED : NO_BOOKING),
    ...NOT_WAITING,
  }
}

export const VENDOR_LINKS = ['usualVendorId', 'bookingVendorId'] as const satisfies readonly (keyof Task)[]
export const usualVendorOf = (group: MaintenanceGroup, vendors: Vendor[]): Vendor | undefined =>
  group.current?.usualVendorId ? vendors.find((v) => v.id === group.current!.usualVendorId) : undefined
export const jobsUsingVendor = (groups: MaintenanceGroup[], vendorId: string) =>
  groups.filter((g) => g.current?.usualVendorId === vendorId)

export type PostponeBy = { days: number } | { date: string }
export const POSTPONE_MAX_DAYS = 365

export function postponedDue(task: Task, by: PostponeBy) {
  if (task.done) throw new Error('Completed entries are retained history. Postpone the current occurrence instead.')
  if (!task.due) throw new Error('This job has no due date to postpone. Set one by editing the job.')
  if ('days' in by) {
    if (!Number.isInteger(by.days) || by.days < 1 || by.days > POSTPONE_MAX_DAYS)
      throw new Error(`Postpone by 1 to ${POSTPONE_MAX_DAYS} days.`)
  } else if (!isISODate(by.date)) throw new Error('Enter a valid date.')
  const due = 'days' in by ? plusDays(task.due, by.days) : by.date
  if (due <= task.due) throw new Error(`Pick a date later than ${maintenanceDate(task.due)}.`)
  return due
}
