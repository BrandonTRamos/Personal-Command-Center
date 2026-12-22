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

/** The editor's state. The task counts as saved only once the save has gone through. */
export type TaskForm = {
  /** The task the draft was last matched to, so fields that differ from it are unsaved edits. */
  base: TaskDraft
  draft: TaskDraft
  /** What was sent, while the save is under way. */
  sent: TaskDraft | null
  status: 'editing' | 'saving' | 'saved'
}

export const openForm = (task: TaskDraft): TaskForm => ({ base: task, draft: task, sent: null, status: 'editing' })

export const editForm = (form: TaskForm, change: Partial<TaskDraft>): TaskForm => ({
  ...form,
  draft: { ...form.draft, ...change },
  status: form.sent ? 'saving' : 'editing',
})

export const savingForm = (form: TaskForm): TaskForm => ({ ...form, sent: form.draft, status: 'saving' })

/** After the save. A failed one leaves every edit unsaved, ready to send again. */
export function savedForm(form: TaskForm, ok: boolean): TaskForm {
  if (!ok || !form.sent) return { ...form, sent: null, status: 'editing' }
  return { ...form, base: form.sent, sent: null, status: form.draft === form.sent ? 'saved' : 'editing' }
}

/** Follows the task (see `followTask`), but not during a save: the list already shows the edits, and may undo them. */
export const followForm = (form: TaskForm, task: TaskDraft): TaskForm =>
  form.sent || form.base === task ? form : { ...form, base: task, draft: followTask(form.draft, form.base, task) }
