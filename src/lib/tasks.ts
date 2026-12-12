import type { Priority, Task } from '../data/types'
import { byName, groupBy } from './lists'
import { isBooked } from './booking'
import { clockTime, addDays, dayDiff, fromISODate, monthDay, startOfDay, toISODate, weekdayShort } from './dates'
import { nextOccurrence, ruleLabel, type NextOccurrenceOptions } from './repeat'
import { pastDueTime, reminderLabel, timeLabel } from './taskTime'
import { followUpLabel, followUpOn, isWaiting, waitingGroups, waitingLabel } from './waiting'

export const GROUP_ORDER = ['Overdue', 'Today', 'Tomorrow', 'This week', 'This weekend', 'Next week', 'Later'] as const
export type TaskGroupName = (typeof GROUP_ORDER)[number]
export type TaskTab = 'upcoming' | 'waiting' | 'done'

/**
 * Weekdays before the coming weekend are "This week", its Saturday and Sunday "This weekend", and the Monday to Sunday
 * after it "Next week" (on a Sunday, the weekend ahead is the next one). Today and Tomorrow come first.
 */
export function groupOf(task: Task, now: Date): TaskGroupName {
  if (!task.due) return 'Later'
  const diff = dayDiff(now, fromISODate(task.due))
  if (diff < 0) return 'Overdue'
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  const saturday = (6 - now.getDay() + 7) % 7
  if (diff < saturday) return 'This week'
  if (diff <= saturday + 1) return 'This weekend'
  if (diff <= saturday + 8) return 'Next week'
  return 'Later'
}

/** Phone and desktop share counts before filtering and the same row order after filtering. */
export function taskList(tasks: Task[], now: Date, tab: TaskTab, matches: (task: Task) => boolean) {
  const today = toISODate(now)
  const tabs = groupBy(tasks, t => t.done ? 'done' : isWaiting(t) ? 'waiting' : 'upcoming')
  const open = tabs.get('upcoming') ?? []
  const waiting = tabs.get('waiting') ?? []
  const completed = tabs.get('done') ?? []
  const pool = tabs.get(tab) ?? []
  const followUps = waiting.filter(t => followUpOn(t, today, true)).length
  const due = groupBy(open, t => groupOf(t, now))
  const minutes = now.getHours() * 60 + now.getMinutes()
  const overdue = (due.get('Overdue')?.length ?? 0) + (due.get('Today')?.filter(t => pastDueTime(t.dueTime, minutes)).length ?? 0)
  const summary = [open.length + ' open', overdue && overdue + ' overdue', waiting.length && waiting.length + ' waiting'].filter(Boolean).join(' · ')
  const groups = tab === 'done'
    ? [{ name: 'Done', items: sortCompleted(completed.filter(matches)) }]
    : tab === 'waiting'
      ? waitingGroups(waiting.filter(matches), today)
      : GROUP_ORDER.map(name => ({ name, items: sortTasks((due.get(name) ?? []).filter(matches)) }))
  return { open, waiting, completed, pool, summary, followUps, groups: groups.filter(g => g.items.length > 0) }
}

/**
 * Where swiping a task row left moves it: a task due today, overdue or undated goes to tomorrow; one already due later
 * moves a day past its own date ("Next day").
 */
export function oneDayLater(task: Task, now: Date): { label: 'Tomorrow' | 'Next day'; due: string } {
  const today = startOfDay(now)
  const due = task.due && fromISODate(task.due)
  if (due && dayDiff(today, due) > 0) return { label: 'Next day', due: toISODate(addDays(due, 1)) }
  return { label: 'Tomorrow', due: toISODate(addDays(today, 1)) }
}

/** Past its due date, or due today at a time that has gone by (it stays under Today, shown in red). Never while waiting. */
export function isOverdue(task: Task, now: Date): boolean {
  if (task.done || isWaiting(task)) return false
  const group = groupOf(task, now)
  return group === 'Overdue' || (group === 'Today' && pastDueTime(task.dueTime, now.getHours() * 60 + now.getMinutes()))
}

/** " · 5:30 PM" when the task has a due time, else ''. */
const atTime = (task: Task) => (task.dueTime ? ` · ${timeLabel(task.dueTime)}` : '')

/** Due column in the desktop task list: "Today", "Wed, Oct 21", "Nov 3", with " · 5:30 PM" when it has a time. */
export function dueLabel(task: Task, now: Date, days?: Map<string, string>): string {
  if (!task.due) return 'No date'
  let day = days?.get(task.due)
  if (!day) {
    const due = fromISODate(task.due)
    const diff = dayDiff(now, due)
    day = diff === 0 ? 'Today' : Math.abs(diff) <= 6 ? weekdayShort(due) + ', ' + monthDay(due) : monthDay(due)
    days?.set(task.due, day)
  }
  return day + atTime(task)
}

/**
 * The day a task was completed: "Today", "Yesterday", the weekday up to six days back ("Mon"), then the date ("Oct 5",
 * "Dec 30, 2025" when it isn't this year). Phone and desktop share it so they switch to the date at the same point.
 */
function doneDay(doneAt: string, now: Date, words = { today: 'Today', yesterday: 'Yesterday' }): string {
  const done = fromISODate(doneAt)
  const diff = dayDiff(now, done)
  if (diff === 0) return words.today
  if (diff === -1) return words.yesterday
  if (diff < 0 && diff >= -6) return weekdayShort(done)
  return datedLabel(done, now)
}

/** "Oct 5", or "Dec 30, 2025" when it isn't this year. */
const datedLabel = (d: Date, now: Date) =>
  d.getFullYear() === now.getFullYear() ? monthDay(d) : `${monthDay(d)}, ${d.getFullYear()}`

/** Completed column in the desktop task list, where the header already says "Completed": "Today", "Mon", "Oct 5". */
export function doneLabel(task: Task, now: Date): string {
  return task.doneAt ? doneDay(task.doneAt, now) : '—'
}

/** Secondary line under a task title. */
export function taskMeta(task: Task, now: Date): string {
  if (task.done) {
    if (!task.doneAt) return 'Completed'
    return `Completed ${doneDay(task.doneAt, now, { today: 'today', yesterday: 'yesterday' })}`
  }
  if (isWaiting(task)) {
    const due = task.due && fromISODate(task.due)
    return waitingLabel(task, now) + (due ? ` · Due ${weekdayShort(due)}, ${monthDay(due)}` : '')
  }
  if (task.note) return task.note + atTime(task)
  if (!task.due) return 'No due date'
  const due = fromISODate(task.due)
  const label = `${weekdayShort(due)}, ${monthDay(due)}${atTime(task)}`
  return groupOf(task, now) === 'Overdue' ? `Due ${label}` : label
}

export const PRIORITIES: { value: Priority; label: string }[] = [
  { value: 'low', label: 'Low' },
  { value: 'normal', label: 'Normal' },
  { value: 'high', label: 'High' },
]

export const priorityOf = (task: Task): Priority => task.priority ?? 'normal'

const RANK: Record<Priority, number> = { high: 0, normal: 1, low: 2 }

/**
 * Completed tasks as the Completed tab shows them (phone and desktop): latest completion day first, then the most
 * recently changed (completion is stored as a day only), with tasks that have no completion day last. The id breaks
 * any remaining tie, so the order doesn't depend on the order rows arrive in.
 */
export function sortCompleted(tasks: Task[]): Task[] {
  return [...tasks].sort(
    (a, b) =>
      Number(!a.doneAt) - Number(!b.doneAt) ||
      (b.doneAt ?? '').localeCompare(a.doneAt ?? '') ||
      (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '') ||
      a.id.localeCompare(b.id),
  )
}

/**
 * Tasks the user arranged by dragging come first, in that order (`sortOrder`). The rest follow: highest priority
 * first, then earliest due (timed ones first on a day, by time), then oldest. Returns a new array.
 */
export function sortTasks(tasks: Task[]): Task[] {
  const placed = (t: Task) => t.sortOrder !== undefined && t.sortOrder !== null
  return [...tasks].sort(
    (a, b) =>
      Number(placed(b)) - Number(placed(a)) ||
      (placed(a) && placed(b) ? a.sortOrder! - b.sortOrder! : 0) ||
      RANK[priorityOf(a)] - RANK[priorityOf(b)] ||
      (a.due ?? '9999-12-31').localeCompare(b.due ?? '9999-12-31') ||
      (a.dueTime ?? '99:99').localeCompare(b.dueTime ?? '99:99') ||
      (a.createdAt ?? '').localeCompare(b.createdAt ?? ''),
  )
}

/** When a task was added: "Today, 2:15 PM", "Yesterday, 9:03 AM", "Oct 18, 4:40 PM". Empty if unknown. */
export function addedLabel(task: Task, now: Date): string {
  if (!task.createdAt) return ''
  const added = new Date(task.createdAt)
  if (Number.isNaN(added.getTime())) return ''
  const diff = dayDiff(now, added)
  const time = clockTime(added)
  if (diff === 0) return `Today, ${time}`
  if (diff === -1) return `Yesterday, ${time}`
  return `${datedLabel(added, now)}, ${time}`
}

/**
 * The next occurrence of a repeating task once this one is completed (or skipped) on `today`: its due date and the
 * rule to carry on. Null for a one-off task or when the series has ended.
 */
export function nextOf(task: Task, today: string, options?: NextOccurrenceOptions): { due: string; repeat: string } | null {
  if (!task.repeat) return null
  try {
    const next = nextOccurrence(task.repeat, task.repeatFrom ?? 'due', task.due, today, options)
    return next && { due: next.due, repeat: next.rule }
  } catch {
    // An unreadable rule (edited by hand in the database): treat it as a one-off rather than failing the tick.
    return null
  }
}

/**
 * Where Skip (and deleting, which moves the open occurrence on the same way) takes a repeating task. Like completing
 * it, except an "After completing" schedule counts from the later of today and its due date, so it always moves later.
 */
export function skipNext(task: Task, today: string): { due: string; repeat: string } | null {
  const from = task.repeatFrom === 'done' && task.due && task.due > today ? task.due : today
  return nextOf(task, from)
}

/** Deleting the open occurrence of an ordinary repeating task doesn't end the series (Repeat: Never does that). */
export const continuesWhenDeleted = (task: Task) => !task.done && !!task.repeat && !task.maintenanceId

/**
 * What deleting a task leaves: for the open occurrence of an ordinary repeating task, that same row as the next
 * occurrence (the date Skip would give, open and not waiting, as a new occurrence starts). It's one write, so there's
 * never a moment with the occurrence gone and its replacement not made yet, and the series links (`repeatOf`, the
 * completed one's `nextId`) stay as they are. Null when the task is simply removed: a completed, one-off or
 * maintenance task, or the last of a series whose count or end date is used up.
 */
export function afterDelete(task: Task, today: string): (Task & { due: string; repeat: string }) | null {
  const next = continuesWhenDeleted(task) ? skipNext(task, today) : null
  return next && { ...task, ...next, waitingSince: undefined, waitingOn: undefined, followUp: undefined }
}

/** The confirmation before deleting a task: a repeating one carries on, so it says when and how to stop it instead. */
export function deleteTaskMessage(task: Task, now: Date): string {
  const next = afterDelete(task, toISODate(now))
  if (!next) return `“${task.title}” will be permanently removed. This can't be undone.`
  const due = fromISODate(next.due)
  return `“${task.title}” will be removed, and the next one will come up on ${weekdayShort(due)}, ${monthDay(due)}. ` +
    'To stop it repeating, set Repeat to Never instead.'
}

/** The new task created when a repeating one is completed: same title, notes, details and schedule. */
export function occurrenceAfter(task: Task, next: { due: string; repeat: string }) {
  return {
    title: task.title,
    note: task.note,
    source: task.source,
    description: task.description,
    category: task.category,
    // The next one takes the same place in its day's list as this one had.
    sortOrder: task.sortOrder,
    priority: task.priority ?? ('normal' as Priority),
    due: next.due,
    // The time and reminder carry over; a reminder is relative to the due date, so it moves with it.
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

/**
 * A task's notes as shown on its row: an ordinary task's one Notes field (`description`); a House Job's instructions
 * (`description`) and then its notes (`notes`).
 */
export const taskNotes = (task: { description?: string | null; notes?: string | null }) =>
  [task.description, task.notes]
    .map((s) => s?.trim())
    .filter(Boolean)
    .join('\n\n')

/** Longest category name; the MCP tool enforces the same. */
export const CATEGORY_MAX = 40

/** A typed category tidied up: trimmed, single spaces, at most 40 characters. Empty means none. */
export function cleanCategory(raw: string | null | undefined): string | undefined {
  const name = (raw ?? '').trim().replace(/\s+/g, ' ').slice(0, CATEGORY_MAX).trim()
  return name || undefined
}

/** Every category in use, one spelling each (the first seen), sorted. */
export function taskCategories(tasks: { category?: string | null }[]): string[] {
  const byKey = new Map<string, string>()
  for (const t of tasks) {
    const name = cleanCategory(t.category)
    if (name && !byKey.has(name.toLowerCase())) byKey.set(name.toLowerCase(), name)
  }
  return [...byKey.values()].sort(byName)
}

/** A one-tap filter on the phone's Tasks screen: High priority, or one category. null = All. */
export type TaskQuickFilter = null | { kind: 'priority'; value: 'high' } | { kind: 'category'; value: string }

export type TaskFilterChip = {
  id: string
  label: string
  filter: TaskQuickFilter
  tone?: 'danger'
}

/** The filter chips for a tab's tasks: All, High when any task is High priority, then each category in use.
    None when there's nothing to filter by. The `active` filter keeps its chip even once no task is left under it,
    so it still shows pressed and can be cleared. */
export function taskFilterChips(tasks: Task[], active: TaskQuickFilter = null): TaskFilterChip[] {
  const hasHigh = active?.kind === 'priority' || tasks.some((t) => priorityOf(t) === 'high')
  const categories = taskCategories(active?.kind === 'category' ? [...tasks, { category: active.value }] : tasks)
  if (!hasHigh && categories.length === 0) return []
  return [
    { id: 'all', label: 'All', filter: null },
    ...(hasHigh
      ? [{ id: 'priority:high', label: 'High', filter: { kind: 'priority', value: 'high' }, tone: 'danger' } as const]
      : []),
    ...categories.map((c) => ({ id: `cat:${c.toLowerCase()}`, label: c, filter: { kind: 'category' as const, value: c } })),
  ]
}

/** A category filter's value as categories are compared: tidied and lower-cased ('' when empty). */
const categoryKey = (raw: string | null | undefined) => cleanCategory(raw)?.toLowerCase() ?? ''

/** Whether a task shows under a quick filter (categories compared ignoring case and spacing; an empty one matches
    nothing). */
export function matchesTaskFilter(task: Task, filter: TaskQuickFilter): boolean {
  if (!filter) return true
  if (filter.kind === 'priority') return priorityOf(task) === 'high'
  const target = categoryKey(filter.value)
  return target !== '' && categoryKey(task.category) === target
}

/** Whether two quick filters are the same (categories as `matchesTaskFilter` compares them), to mark the active chip. */
export function sameTaskFilter(a: TaskQuickFilter, b: TaskQuickFilter): boolean {
  if (!a || !b) return a === b
  if (a.kind !== b.kind) return false
  return a.kind === 'priority' || categoryKey(a.value) === categoryKey(b.value)
}

/** A category to store: tidied, and spelled like an existing one that differs only in case ("home" → "Home"). */
export function matchCategory(raw: string | null | undefined, existing: string[]): string | undefined {
  const name = cleanCategory(raw)
  if (!name) return undefined
  return existing.find((c) => c.toLowerCase() === name.toLowerCase()) ?? name
}

/** Everything a task can be found by in the search box (and global search), lower-cased. */
export function searchText(task: Task, now: Date, days?: Map<string, string>): string {
  let repeat = ''
  try {
    repeat = task.repeat ? ruleLabel(task.repeat, task.repeatFrom) : ''
  } catch {
    // An unreadable rule (edited by hand) just isn't searchable.
  }
  const reminder = reminderLabel(task)
  const priority = PRIORITIES.find((p) => p.value === priorityOf(task))?.label
  return [
    task.title,
    task.description,
    task.notes,
    task.note,
    task.category,
    task.source ?? 'You',
    priority,
    repeat,
    dueLabel(task, now, days),
    reminder && `Reminder ${reminder}`,
    task.done ? `Completed ${doneLabel(task, now)}` : '',
    isWaiting(task) && waitingLabel(task, now),
    isWaiting(task) && task.followUp && followUpLabel(task.followUp, now),
  ]
    .filter(Boolean)
    .join('\n')
    .toLowerCase()
}

/**
 * The tasks of an Overdue group that Move to Today may move: open, not waiting, dated, and not a Booked
 * House job (moving one clears its appointment, so it stays put for Brandon to move on its own).
 */
export function movableOverdueTasks(items: Task[]): Task[] {
  return items.filter((t) => !t.done && !isWaiting(t) && !!t.due && !isBooked(t))
}

/** Which tasks Move to Today's Undo puts back on their old day: only those still open, not waiting and not Booked on
    the day they were moved to `to`, so a task completed, moved again, set to waiting or booked since keeps that. */
export function restorableRescued<M extends { id: string }>(moved: M[], tasks: Task[], to: string): M[] {
  return moved.filter((m) => {
    const t = tasks.find((x) => x.id === m.id)
    return !!t && !t.done && t.due === to && !isWaiting(t) && !isBooked(t)
  })
}

/** True when every word of `query` appears somewhere in the task (title, notes, category, agent, priority...). */
export function matchesSearch(task: Task, query: string, now: Date): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return true
  const text = searchText(task, now)
  return words.every((w) => text.includes(w))
}
