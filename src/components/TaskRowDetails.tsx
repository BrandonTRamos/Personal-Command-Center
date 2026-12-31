import type { Task } from '../data/types'
import { ruleLabel } from '../lib/repeat'
import { reminderParts } from '../lib/taskTime'
import { PRIORITIES, priorityOf, taskNotes } from '../lib/tasks'
import { followUpLabel, isWaiting, waitingLabel } from '../lib/waiting'
import { BellIcon, NotesIcon } from './Icons'
import { Linkify } from './Linkify'

type Props = {
  task: Task
  now: Date
  /** The agent's note, the date or the first line of the notes, whichever this list shows. */
  text?: string
  /** On a waiting task: who it's waiting on, that it's time to follow up, or the day to, after `text`. */
  waiting?: 'who' | 'due' | 'when'
  /** Mark a task that has notes. Off where the notes have their own button or their first line shows. */
  notesMark?: boolean
}

function waitingText(task: Task, now: Date, waiting: Props['waiting']) {
  if (!waiting || waiting === 'when' || !isWaiting(task)) return ''
  if (waiting === 'who') return waitingLabel(task, now)
  return task.followUp ? 'Follow up' : ''
}

/**
 * A task's second line in every list: plain words on one line, in one order. CSS puts the dots between them and
 * shortens them when they don't fit, the free text first.
 */
export function TaskRowDetails({ task: t, now, text, waiting, notesMark }: Props) {
  const priority = priorityOf(t)
  const reminder = t.dueTime ? reminderParts(t) : null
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
        <span className="row-details-long row-repeat">
          <span className="sr-only">Repeats: </span>
          {ruleLabel(t.repeat, t.repeatFrom)}
        </span>
      )}
      {reminder && (
        <span className="row-details-icon">
          <BellIcon size={14} />
          <span className="sr-only">Reminder: {reminder.heard && `${reminder.heard} `}</span>
          {reminder.shown}
        </span>
      )}
      {text && (
        <span className="row-details-long">
          <Linkify text={text} />
        </span>
      )}
      {waiting === 'when' && isWaiting(t) && t.followUp && (
        <span className="row-follow-up">{followUpLabel(t.followUp, now)}</span>
      )}
      {t.source && (
        <span className="row-source">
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
