import type { Priority, Task } from '../data/types'
import { byName, groupBy } from './lists'
import { isBooked } from './booking'
import {
  clockTime,
  addDays,
  dayDiff,
  fromISODate,
  monthDay,
  fullDate,
  startOfDay,
  toISODate,
  weekdayShort,
} from './dates'
import { nextOccurrence, ruleLabel, type NextOccurrenceOptions } from './repeat'
import { pastDueTime, reminderLabel, timeLabel } from './taskTime'
import { followUpLabel, followUpOn, isWaiting, waitingGroups, waitingLabel } from './waiting'

export const GROUP_ORDER = ['Late', 'Today', 'Tomorrow', 'This week', 'This weekend', 'Next week', 'Later'] as const
export type TaskGroupName = (typeof GROUP_ORDER)[number]
export type TaskTab = 'upcoming' | 'waiting' | 'done'

const cmpIso = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

function weekBounds(now: Date) {
  const today = startOfDay(now)
  const sat = (6 - now.getDay() + 7) % 7
  return {
    minutes: now.getHours() * 60 + now.getMinutes(),
    today: toISODate(today),
    tomorrow: toISODate(addDays(today, 1)),
    sat: toISODate(addDays(today, sat)),
    sun: toISODate(addDays(today, sat + 1)),
    nextSun: toISODate(addDays(today, sat + 8)),
  }
}

/** Late holds every open task past its day, or past its time today, so the group always matches the late count. */
function groupWithBounds({ due, dueTime }: Task, b: ReturnType<typeof weekBounds>): TaskGroupName {
  if (!due) return 'Later'
  if (due < b.today) return 'Late'
  if (due === b.today) return pastDueTime(dueTime, b.minutes) ? 'Late' : 'Today'
  if (due === b.tomorrow) return 'Tomorrow'
  if (due < b.sat) return 'This week'
  if (due <= b.sun) return 'This weekend'
  return due <= b.nextSun ? 'Next week' : 'Later'
}

export const groupOf = (task: Task, now: Date): TaskGroupName =>
  task.due ? groupWithBounds(task, weekBounds(now)) : 'Later'

export function taskList(tasks: Task[], now: Date, tab: TaskTab, matches: (task: Task) => boolean) {
  const b = weekBounds(now)
  const tabs = groupBy(tasks, (t) => (t.done ? 'done' : isWaiting(t) ? 'waiting' : 'upcoming'))
  const open = tabs.get('upcoming') ?? [],
    waiting = tabs.get('waiting') ?? [],
    completed = tabs.get('done') ?? []
  const pool = tabs.get(tab) ?? []
  const followUps = waiting.filter((t) => followUpOn(t, b.today, true)).length
  const due = groupBy(open, (t) => groupWithBounds(t, b))
  const late = due.get('Late')?.length ?? 0
  const groups =
    tab === 'done'
      ? [{ name: 'Done', items: sortCompleted(completed.filter(matches)) }]
      : tab === 'waiting'
        ? waitingGroups(waiting.filter(matches), b.today)
        : GROUP_ORDER.map((name) => ({ name, items: sortTasks((due.get(name) ?? []).filter(matches)) }))
  return { open, waiting, completed, pool, late, followUps, groups: groups.filter((g) => g.items.length > 0) }
}

export function oneDayLater(task: Task, now: Date): { label: 'Tomorrow' | 'Next day'; due: string } {
  const today = startOfDay(now)
  const due = task.due && fromISODate(task.due)
  return due && dayDiff(today, due) > 0
    ? { label: 'Next day', due: toISODate(addDays(due, 1)) }
    : { label: 'Tomorrow', due: toISODate(addDays(today, 1)) }
}

/** Whether `groupOf` is Late, without working out the week: rows, counts and badges ask this of every task. */
function isLate({ due, dueTime }: Task, now: Date): boolean {
  if (!due) return false
  const today = toISODate(now)
  return due < today || (due === today && pastDueTime(dueTime, now.getHours() * 60 + now.getMinutes()))
}

export function isOverdue(task: Task, now: Date): boolean {
  return !task.done && !isWaiting(task) && isLate(task, now)
}

/** How late a task is: "1 day late", "2 days late", or "since 8 AM" once past its time today. '' when it isn't. */
export function lateLabel(task: Task, now: Date): string {
  if (!isOverdue(task, now)) return ''
  const days = dayDiff(fromISODate(task.due!), now)
  return days ? `${days} ${days === 1 ? 'day' : 'days'} late` : `since ${timeLabel(task.dueTime!)}`
}

/** The full due date and time, read out after the late label: "due Saturday, December 19 at 8 AM". */
export function lateDue(task: Task, now: Date): string {
  const due = fromISODate(task.due!)
  const year = due.getFullYear() === now.getFullYear() ? '' : `, ${due.getFullYear()}`
  return `due ${fullDate(due)}${year}${task.dueTime ? ` at ${timeLabel(task.dueTime)}` : ''}`
}

const atTime = (task: Task) => (task.dueTime ? ` · ${timeLabel(task.dueTime)}` : '')
const datedLabel = (d: Date, now: Date) =>
  d.getFullYear() === now.getFullYear() ? monthDay(d) : `${monthDay(d)}, ${d.getFullYear()}`

export function dueLabel(task: Task, now: Date, days?: Map<string, string>): string {
  if (!task.due) return 'No date'
  let day = days?.get(task.due)
  if (!day) {
    const due = fromISODate(task.due),
      diff = dayDiff(now, due)
    day = diff === 0 ? 'Today' : Math.abs(diff) <= 6 ? `${weekdayShort(due)}, ${monthDay(due)}` : monthDay(due)
    days?.set(task.due, day)
  }
  return day + atTime(task)
}

function doneDay(doneAt: string, now: Date, words = { today: 'Today', yesterday: 'Yesterday' }): string {
  const done = fromISODate(doneAt),
    diff = dayDiff(now, done)
  if (diff === 0) return words.today
  if (diff === -1) return words.yesterday
  return diff < 0 && diff >= -6 ? weekdayShort(done) : datedLabel(done, now)
}

export const doneLabel = (task: Task, now: Date) => (task.doneAt ? doneDay(task.doneAt, now) : '—')

export function taskMeta(task: Task, now: Date): string {
  if (task.done)
    return task.doneAt
      ? `Completed ${doneDay(task.doneAt, now, { today: 'today', yesterday: 'yesterday' })}`
      : 'Completed'
  if (isWaiting(task)) {
    const due = task.due && fromISODate(task.due)
    return waitingLabel(task, now) + (due ? ` · Due ${weekdayShort(due)}, ${monthDay(due)}` : '')
  }
  if (task.note) return task.note + atTime(task)
  if (!task.due) return 'No due date'
  const due = fromISODate(task.due)
  const label = `${weekdayShort(due)}, ${monthDay(due)}${atTime(task)}`
  return isLate(task, now) ? `Due ${label}` : label
}

/** An agent's "Tonight" on a task due today at 6 PM: the time beside it says as much. */
const noteIsTheTime = (task: Task, now: Date) =>
  !!task.dueTime &&
  task.due === toISODate(now) &&
  !isOverdue(task, now) &&
  /^(today|tonight|this (morning|afternoon|evening))$/i.test(task.note?.trim() ?? '')

/** The agent's note in the details of a phone row, unless `rowDue` reads it out with the time. */
export const detailNote = (task: Task, now: Date) => (noteIsTheTime(task, now) ? '' : (task.note ?? ''))

/**
 * What stands at the right of a phone row that isn't late: the due time, after the day when no heading or note says it.
 * Under Today and Tomorrow the day is only read out.
 */
export function rowDue(task: Task, now: Date): { heard: string; shown: string } | null {
  if (task.done || isWaiting(task) || !task.due) return null
  const time = task.dueTime ? timeLabel(task.dueTime) : ''
  // An agent's note takes the day's place.
  if (task.note) return time ? { heard: noteIsTheTime(task, now) ? task.note : '', shown: time } : null
  const day = taskMeta({ ...task, dueTime: undefined }, now)
  const ahead = dayDiff(now, fromISODate(task.due))
  if (ahead === 0 || ahead === 1) return { heard: day, shown: time }
  return { heard: '', shown: time ? `${day} · ${time}` : day }
}

export const PRIORITIES: { value: Priority; label: string }[] = [
  { value: 'low', label: 'Low' },
  { value: 'normal', label: 'Normal' },
  { value: 'high', label: 'High' },
]
const PRIORITY_LABEL: Record<Priority, string> = { low: 'Low', normal: 'Normal', high: 'High' }
export const priorityOf = (task: Task): Priority => task.priority ?? 'normal'
const RANK: Record<Priority, number> = { high: 0, normal: 1, low: 2 }

export const sortCompleted = (tasks: Task[]) =>
  [...tasks].sort(
    (a, b) =>
      Number(!a.doneAt) - Number(!b.doneAt) ||
      cmpIso(b.doneAt ?? '', a.doneAt ?? '') ||
      cmpIso(b.updatedAt ?? '', a.updatedAt ?? '') ||
      a.id.localeCompare(b.id),
  )

export function sortTasks(tasks: Task[]): Task[] {
  const placed = (t: Task) => t.sortOrder !== undefined && t.sortOrder !== null
  return [...tasks].sort(
    (a, b) =>
      Number(placed(b)) - Number(placed(a)) ||
      (placed(a) && placed(b) ? a.sortOrder! - b.sortOrder! : 0) ||
      RANK[priorityOf(a)] - RANK[priorityOf(b)] ||
      cmpIso(a.due ?? '9999-12-31', b.due ?? '9999-12-31') ||
      cmpIso(a.dueTime ?? '99:99', b.dueTime ?? '99:99') ||
      cmpIso(a.createdAt ?? '', b.createdAt ?? ''),
  )
}

export function addedLabel(task: Task, now: Date): string {
  if (!task.createdAt) return ''
  const added = new Date(task.createdAt)
  if (Number.isNaN(added.getTime())) return ''
  const diff = dayDiff(now, added),
    time = clockTime(added)
  return `${diff === 0 ? 'Today' : diff === -1 ? 'Yesterday' : datedLabel(added, now)}, ${time}`
}

/** "Added Yesterday, 9:03 AM by you", or by the agent that added it. */
export function addedByLabel(task: Task, now: Date): string {
  const added = addedLabel(task, now)
  return `Added ${added && `${added} `}by ${task.source ?? 'you'}`
}

export function nextOf(
  task: Task,
  today: string,
  options?: NextOccurrenceOptions,
): { due: string; repeat: string } | null {
  if (!task.repeat) return null
  try {
    const next = nextOccurrence(task.repeat, task.repeatFrom ?? 'due', task.due, today, options)
    return next && { due: next.due, repeat: next.rule }
  } catch {
    return null
  }
}

export function skipNext(task: Task, today: string): { due: string; repeat: string } | null {
  return nextOf(task, task.repeatFrom === 'done' && task.due && task.due > today ? task.due : today)
}

export const continuesWhenDeleted = (task: Task) => !task.done && !!task.repeat && !task.maintenanceId

export function afterDelete(task: Task, today: string): (Task & { due: string; repeat: string }) | null {
  const next = continuesWhenDeleted(task) ? skipNext(task, today) : null
  return next && { ...task, ...next, waitingSince: undefined, waitingOn: undefined, followUp: undefined }
}

export function deleteTaskMessage(task: Task, now: Date): string {
  const next = afterDelete(task, toISODate(now))
  if (!next) return `“${task.title}” will be permanently removed. This can't be undone.`
  const due = fromISODate(next.due)
  return `“${task.title}” will be removed, and the next one will come up on ${weekdayShort(due)}, ${monthDay(due)}. To stop it repeating, set Repeat to Never instead.`
}

export function occurrenceAfter(task: Task, next: { due: string; repeat: string }) {
  return {
    title: task.title,
    note: task.note,
    source: task.source,
    description: task.description,
    category: task.category,
    sortOrder: task.sortOrder,
    priority: task.priority ?? ('normal' as Priority),
    due: next.due,
    dueTime: task.dueTime,
    remindBefore: task.remindBefore,
    remindAt: task.remindAt,
    repeat: next.repeat,
    repeatFrom: task.repeatFrom ?? 'due',
    repeatOf: task.id,
    done: false,
    maintenanceId: task.maintenanceId,
    maintenanceArea: task.maintenanceArea,
    maintenanceWho: task.maintenanceWho,
    maintenanceFrequency: task.maintenanceFrequency,
    maintenanceArchived: task.maintenanceArchived,
  }
}

export const taskNotes = (task: { description?: string | null; notes?: string | null }) =>
  [task.description, task.notes]
    .map((s) => s?.trim())
    .filter(Boolean)
    .join('\n\n')

/** The one line of notes a desktop row has room for, or the agent's short note without any. */
export const rowNote = (task: Task) => taskNotes(task).split('\n')[0].trim() || (task.note ?? '')

export const CATEGORY_MAX = 40
export const cleanCategory = (raw: string | null | undefined) =>
  (raw ?? '').trim().replace(/\s+/g, ' ').slice(0, CATEGORY_MAX).trim() || undefined

export function taskCategories(tasks: { category?: string | null }[]): string[] {
  const byKey = new Map<string, string>()
  for (const t of tasks) {
    const name = cleanCategory(t.category)
    if (name && !byKey.has(name.toLowerCase())) byKey.set(name.toLowerCase(), name)
  }
  return [...byKey.values()].sort(byName)
}

export type TaskQuickFilter = null | { kind: 'priority'; value: 'high' } | { kind: 'category'; value: string }
export type TaskFilterChip = { id: string; label: string; filter: TaskQuickFilter; tone?: 'high' }

export function taskFilterChips(tasks: Task[], active: TaskQuickFilter = null): TaskFilterChip[] {
  const hasHigh = active?.kind === 'priority' || tasks.some((t) => priorityOf(t) === 'high')
  const categories = taskCategories(active?.kind === 'category' ? [...tasks, { category: active.value }] : tasks)
  if (!hasHigh && !categories.length) return []
  return [
    { id: 'all', label: 'All', filter: null },
    ...(hasHigh
      ? [{ id: 'priority:high', label: 'High', filter: { kind: 'priority', value: 'high' }, tone: 'high' } as const]
      : []),
    ...categories.map((c) => ({
      id: `cat:${c.toLowerCase()}`,
      label: c,
      filter: { kind: 'category' as const, value: c },
    })),
  ]
}

const categoryKey = (raw: string | null | undefined) => cleanCategory(raw)?.toLowerCase() ?? ''

export function matchesTaskFilter(task: Task, filter: TaskQuickFilter): boolean {
  if (!filter) return true
  if (filter.kind === 'priority') return priorityOf(task) === 'high'
  const target = categoryKey(filter.value)
  return target !== '' && categoryKey(task.category) === target
}

export function sameTaskFilter(a: TaskQuickFilter, b: TaskQuickFilter): boolean {
  if (!a || !b) return a === b
  return a.kind === b.kind && (a.kind === 'priority' || categoryKey(a.value) === categoryKey(b.value))
}

export function matchCategory(raw: string | null | undefined, existing: string[]): string | undefined {
  const name = cleanCategory(raw)
  return name ? (existing.find((c) => c.toLowerCase() === name.toLowerCase()) ?? name) : undefined
}

export function searchText(task: Task, now: Date, days?: Map<string, string>): string {
  let repeat = ''
  try {
    repeat = task.repeat ? ruleLabel(task.repeat, task.repeatFrom) : ''
  } catch {}
  const reminder = reminderLabel(task),
    late = lateLabel(task, now)
  return [
    task.title,
    task.description,
    task.notes,
    task.note,
    task.category,
    task.source ?? 'You',
    PRIORITY_LABEL[priorityOf(task)],
    repeat,
    dueLabel(task, now, days),
    late && `Late Overdue ${late}`,
    reminder && `Reminder ${reminder}`,
    task.done ? `Completed ${doneLabel(task, now)}` : '',
    isWaiting(task) && waitingLabel(task, now),
    isWaiting(task) && task.followUp && followUpLabel(task.followUp, now),
  ]
    .filter(Boolean)
    .join('\n')
    .toLowerCase()
}

/** What Move to today moves: tasks due before today. Ones past their time today are already due today. */
export const movableOverdueTasks = (items: Task[], today: string) =>
  items.filter((t) => !t.done && !isWaiting(t) && !!t.due && t.due < today && !isBooked(t))

export function restorableRescued<M extends { id: string }>(moved: M[], tasks: Task[], to: string): M[] {
  return moved.filter((m) => {
    const t = tasks.find((x) => x.id === m.id)
    return !!t && !t.done && t.due === to && !isWaiting(t) && !isBooked(t)
  })
}

export function matchesSearch(task: Task, query: string, now: Date): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return true
  const text = searchText(task, now)
  return words.every((w) => text.includes(w))
}
