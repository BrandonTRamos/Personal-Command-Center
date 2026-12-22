import type { Priority, Task } from '../data/types'
import { stateFor, type RepeatState } from './repeat'
import { priorityOf } from './tasks'
import { reminderOf, type Reminder } from './taskTime'

/** What the task editor holds until Save. */
export type TaskDraft = {
  title: string
  notes: string
  due: string
  time: string
  reminder: Reminder
  priority: Priority
  category: string
  waiting: boolean
  waitingOn: string
  followUp: string
  repeat: RepeatState
}

export const draftOf = (task: Task, today: string): TaskDraft => ({
  title: task.title,
  notes: task.description ?? '',
  due: task.due ?? '',
  time: task.dueTime ?? '',
  reminder: reminderOf(task),
  priority: priorityOf(task),
  category: task.category ?? '',
  waiting: !!task.waitingSince,
  waitingOn: task.waitingOn ?? '',
  followUp: task.followUp ?? '',
  repeat: stateFor(task.repeat, task.repeatFrom, task.due ?? today),
})

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/**
 * The draft after its task changed elsewhere, such as from the row beside it: fields left alone take the task's new
 * values and edited ones stay as typed. Returns the same draft when there's nothing to take.
 */
export function followTask(draft: TaskDraft, before: TaskDraft, after: TaskDraft): TaskDraft {
  const keys = Object.keys(after) as (keyof TaskDraft)[]
  const taken = keys.filter((key) => same(draft[key], before[key]) && !same(draft[key], after[key]))
  return taken.length ? { ...draft, ...Object.fromEntries(taken.map((key) => [key, after[key]])) } : draft
}
