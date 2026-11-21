import seed from '../data/maintenance.json'
import type { Task } from '../data/types'
import { nextOccurrence, pinRule, type RepeatFrom } from './repeat'
import { nextOf, occurrenceAfter } from './tasks'

export type MaintenanceGroup = {
  id: string
  root: Task
  current?: Task
  history: Task[]
  archived: boolean
  pending: boolean
}

export type MaintenanceInput = { due: string | null; lastDone?: string | null; interval?: number | null; anchor?: string | null }
export type MaintenancePatch = MaintenanceInput & { title: string; description: string; notes: string }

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

export function maintenanceSeed(): Task[] {
  return seed.map(row => ({
    id: row.id, maintenanceId: row.id, title: row.title, description: row.instructions, notes: row.notes,
    maintenanceArea: row.area, maintenanceWho: row.who, maintenanceFrequency: row.frequency,
    maintenanceArchived: false, done: false, category: 'Home', priority: 'normal',
    ...maintenanceSchedule({ maintenanceFrequency: row.frequency } as Task, { due: null }, '2026-11-08'),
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

/** Retained history and undated maintenance belong in House, not ordinary task lists. */
export function regularTasks(tasks: Task[]): Task[] {
  const visible = new Set(maintenanceGroups(tasks).filter(g => !g.archived && g.current?.due).map(g => g.current!.id))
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

const validDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s + 'T12:00:00Z').toISOString().slice(0, 10) === s

export function maintenanceInterval(task: Task): number | undefined {
  const specified = task.repeat?.match(/(?:^|;)INTERVAL=(\d+)/)?.[1]
  if (specified) return Number(specified)
  if (task.repeat) return 1
  return task.maintenanceFrequency === 'Every few years' ? undefined : task.maintenanceFrequency === 'Every 3 months' ? 3 : 1
}

export function maintenanceSchedule(task: Task, input: MaintenanceInput, today: string): { due: string | null; repeat?: string; repeatFrom: RepeatFrom } {
  for (const date of [input.due, input.lastDone, input.anchor]) if (date && !validDate(date)) throw new Error('Enter a valid date.')
  if (input.lastDone && input.lastDone > today) throw new Error('Last done cannot be in the future.')
  const frequency = task.maintenanceFrequency
  let repeat: string | undefined
  const seasonal = frequency === 'Spring' || frequency === 'Fall'
  const repeatFrom: RepeatFrom = seasonal ? 'due' : 'done'
  if (seasonal) {
    const anchor = input.anchor || (!task.repeat ? input.due || input.lastDone : null)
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
  return { due: input.due || derived || null, repeat, repeatFrom }
}

export function maintenanceSuccessor(task: Task, completedOn: string): Task {
  const next = nextOf(task, completedOn)
  return {
    ...(next ? occurrenceAfter(task, next) : { ...task, due: null, done: false }),
    id: maintenanceRecordId('next', task.id),
    repeatOf: task.id,
    nextId: undefined,
    done: false, doneAt: undefined, createdAt: undefined, updatedAt: undefined,
    notes: task.notes, maintenanceError: undefined,
  }
}

export type PostponeBy = { days: number } | { date: string }
export const POSTPONE_MAX_DAYS = 365
const isDate = (date: string) => /^\d{4}-\d{2}-\d{2}$/.test(date) && new Date(date + 'T12:00:00Z').toISOString().slice(0, 10) === date
const plusDays = (date: string, days: number) => new Date(Date.parse(date + 'T12:00:00Z') + days * 86_400_000).toISOString().slice(0, 10)

/** Postpone's new due date for an open, dated occurrence: 1 to 365 days on, or a picked date after the current one. */
export function postponedDue(task: Task, by: PostponeBy) {
  if (task.done) throw new Error('Completed entries are retained history. Postpone the current occurrence instead.')
  if (!task.due) throw new Error('This job has no due date to postpone. Set one by editing the job.')
  if ('days' in by) {
    if (!Number.isInteger(by.days) || by.days < 1 || by.days > POSTPONE_MAX_DAYS) throw new Error(`Postpone by 1 to ${POSTPONE_MAX_DAYS} days.`)
  } else if (!isDate(by.date)) throw new Error('Enter a valid date.')
  const due = 'days' in by ? plusDays(task.due, by.days) : by.date
  if (due <= task.due) throw new Error(`Pick a date later than ${maintenanceDate(task.due)}.`)
  return due
}
