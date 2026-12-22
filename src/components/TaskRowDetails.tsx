import type { Task } from '../data/types'
import { ruleLabel } from '../lib/repeat'
import { reminderLabel } from '../lib/taskTime'
import { PRIORITIES, priorityOf, taskNotes } from '../lib/tasks'
import { isWaiting, waitingLabel } from '../lib/waiting'
import { BellIcon, NotesIcon } from './Icons'
import { Linkify } from './Linkify'

type Props = {
  task: Task
  now: Date
  /** The agent's note, the date or the first line of the notes, whichever this list shows. */
  text?: string
  /** On a waiting task: who it's waiting on, or that it's time to follow up. */
  waiting?: 'who' | 'due'
  /** Mark a task that has notes. Off where the notes have their own button or their first line shows. */
  notesMark?: boolean
}

function waitingText(task: Task, now: Date, waiting: Props['waiting']) {
  if (!waiting || !isWaiting(task)) return ''
  if (waiting === 'who') return waitingLabel(task, now)
  return task.followUp ? 'Follow up' : ''
}

/**
 * A task's second line in every list: plain words on one line, in one order. CSS puts the dots between them and
 * shortens them when they don't fit, the free text first.
 */
export function TaskRowDetails({ task: t, now, text, waiting, notesMark }: Props) {
  const priority = priorityOf(t)
  const reminder = t.dueTime ? reminderLabel(t) : ''
  // The bell says "at", so only a screen reader hears it.
  const at = /^At (?=\d)/.test(reminder) && reminder.slice(3)
  const wait = waitingText(t, now, waiting)
  return (
    <span className="row-details">
      {priority !== 'normal' && (
        <span className="row-priority" data-priority={priority}>
          {PRIORITIES.find((p) => p.value === priority)!.label}
        </span>
      )}
      {t.category && <span className="row-category">{t.category}</span>}
      {wait && <span>{wait}</span>}
      {t.repeat && (
        <span className="row-details-long">
          <span className="sr-only">Repeats: </span>
          {ruleLabel(t.repeat, t.repeatFrom)}
        </span>
      )}
      {reminder && (
        <span className="row-details-icon">
          <BellIcon size={14} />
          <span className="sr-only">Reminder: {at && 'At '}</span>
          {at || reminder}
        </span>
      )}
      {text && (
        <span className="row-details-long">
          <Linkify text={text} />
        </span>
      )}
      {t.source && (
        <span>
          <span className="sr-only">from </span>
          {t.source}
        </span>
      )}
      {notesMark && taskNotes(t) && (
        <span className="row-details-icon" title="Has notes">
          <NotesIcon size={14} />
          <span className="sr-only">Has notes</span>
        </span>
      )}
    </span>
  )
}
