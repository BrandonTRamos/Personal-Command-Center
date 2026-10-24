import { useState, type SubmitEvent } from 'react'
import type { Priority, Task, TaskPatch } from '../data/types'
import { fromISODate, monthDay, toISODate, weekdayShort } from '../lib/dates'
import { useNow } from '../lib/now'
import { findLinks, linkAttrs } from '../lib/links'
import { isAppleMobile } from '../lib/platform'
import { checkRepeat, stateFor } from '../lib/repeat'
import { addedLabel, nextOf, priorityOf, taskNotes } from '../lib/tasks'
import { useEscape } from '../lib/useEscape'
import { reminderOf, type Reminder } from '../lib/taskTime'
import { WAITING_ON_MAX, waitingFor } from '../lib/waiting'
import { CategoryField } from './CategoryField'
import { DueTimeFields } from './DueTimeFields'
import { PriorityPicker } from './PriorityPicker'
import { RepeatField } from './RepeatField'

type Props = {
  task: Task
  onSave: (id: string, patch: TaskPatch) => void
  onClose: () => void
  onDelete: () => void
  /** Move a repeating task to its next occurrence without completing it. */
  onSkip: (id: string) => void
  /** Complete it, or reopen a completed one. The way to do it without swiping (rows have no checkbox on the phone). */
  onToggle: (id: string) => void
  /** Categories already in use, suggested in the Category field. */
  categories: string[]
}

export function TaskDetailSheet({ task, onSave, onClose, onDelete, onSkip, onToggle, categories }: Props) {
  useEscape(onClose)
  const [title, setTitle] = useState(task.title)
  // One Notes field: older tasks' separate notes text is shown after the description and saved into it.
  const [notes, setNotes] = useState(() => taskNotes(task))
  const [due, setDue] = useState(task.due ?? '')
  const [time, setTime] = useState(task.dueTime ?? '')
  const [reminder, setReminder] = useState<Reminder>(() => reminderOf(task))
  const [priority, setPriority] = useState<Priority>(priorityOf(task))
  const [category, setCategory] = useState(task.category ?? '')
  // Open or waiting on someone (a completed task keeps whatever it had, so unchecking it restores that).
  const [waiting, setWaiting] = useState(!!task.waitingSince)
  const [waitingOn, setWaitingOn] = useState(task.waitingOn ?? '')
  const [followUp, setFollowUp] = useState(task.followUp ?? '')
  const now = useNow()
  const today = toISODate(now)
  const [repeat, setRepeat] = useState(() => stateFor(task.repeat, task.repeatFrom, task.due ?? today))
  const repeatCheck = checkRepeat(repeat, due || today)
  // Offered for the saved schedule; changes in the form apply once saved.
  const skipTo = !task.done && nextOf(task, today)
  const added = addedLabel(task, now)
  const links = findLinks(title, notes, task.note)

  const submit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    const trimmed = title.trim()
    if (!trimmed || !repeatCheck.ok) return
    onSave(task.id, {
      title: trimmed,
      due: due || null,
      dueTime: time || null,
      remindBefore: reminder.kind === 'before' ? reminder.minutes : null,
      remindAt: reminder.kind === 'at' ? reminder.time : null,
      description: notes.trim(),
      // Folded into description above, so the old separate field is cleared.
      notes: '',
      priority,
      category: category.trim(),
      repeat: repeatCheck.value?.rule ?? null,
      repeatFrom: repeatCheck.value?.from ?? 'due',
      waiting: waiting ? { on: waitingOn, followUp: followUp || null } : null,
    })
    onClose()
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <form
        className="sheet wide"
        role="dialog"
        aria-modal="true"
        aria-label="Task details"
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
      >
        <div className="sheet-head">
          <h2>Task</h2>
          {task.source && <span className="tag">{task.source}</span>}
          <button
            type="button"
            className="btn task-done-btn"
            aria-pressed={task.done}
            onClick={() => {
              onToggle(task.id)
              onClose()
            }}
          >
            {task.done ? 'Mark not done' : 'Mark done'}
          </button>
        </div>
        {added && <div className="muted-13">Added {added}</div>}
        <label className="field-label">
          Title
          <input className="field" type="text" value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        {!task.done && (
          <div className="field-label">
            Status
            <div className="segmented" role="group" aria-label="Status">
              <button type="button" aria-pressed={!waiting} onClick={() => setWaiting(false)}>
                Open
              </button>
              <button type="button" aria-pressed={waiting} onClick={() => setWaiting(true)}>
                Waiting on someone
              </button>
            </div>
          </div>
        )}
        {!task.done && waiting && (
          <>
            <label className="field-label">
              Waiting on
              <input
                className="field"
                type="text"
                placeholder="Who or what, e.g. Mike (optional)"
                maxLength={WAITING_ON_MAX}
                value={waitingOn}
                onChange={(e) => setWaitingOn(e.target.value)}
              />
              {task.waitingSince && (
                <span className="field-hint">Waiting {waitingFor(task.waitingSince, now)}.</span>
              )}
            </label>
            <div className="field-label">
              <label htmlFor="task-follow-up">Follow up</label>
              <div className="qa-due">
                <input
                  id="task-follow-up"
                  className="field"
                  type="date"
                  value={followUp}
                  onChange={(e) => setFollowUp(e.target.value)}
                  onClick={(e) => e.currentTarget.showPicker?.()}
                />
                <button
                  type="button"
                  className="btn qa-nodate"
                  aria-pressed={followUp === ''}
                  onClick={() => setFollowUp('')}
                >
                  None
                </button>
              </div>
              <span className="field-hint">
                {followUp
                  ? 'If it’s still waiting then, it comes back to Today and you get a notification at your morning brief time.'
                  : 'While waiting it stays off Today and its reminder is paused.'}
              </span>
            </div>
          </>
        )}
        <label className="field-label">
          Notes
          <textarea
            className="field"
            rows={4}
            placeholder="Details, links, anything worth remembering"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>
        <div className="field-label">
          <label htmlFor="task-due">Due</label>
          <div className="qa-due">
            <input
              id="task-due"
              className="field"
              type="date"
              value={due}
              onChange={(e) => setDue(e.target.value)}
              onClick={(e) => e.currentTarget.showPicker?.()}
            />
            <button type="button" className="btn qa-nodate" aria-pressed={due === ''} onClick={() => setDue('')}>
              No date
            </button>
          </div>
        </div>
        <DueTimeFields id="task" due={due} time={time} onTime={setTime} reminder={reminder} onReminder={setReminder} />
        <RepeatField id="task" state={repeat} onChange={setRepeat} due={due} />
        {skipTo && (
          <button
            type="button"
            className="link-btn repeat-skip"
            onClick={() => {
              onSkip(task.id)
              onClose()
            }}
          >
            Skip this one · next is {weekdayShort(fromISODate(skipTo.due))}, {monthDay(fromISODate(skipTo.due))}
          </button>
        )}
        <div className="field-label">
          Priority
          <PriorityPicker value={priority} onChange={setPriority} />
        </div>
        <CategoryField id="task" value={category} onChange={setCategory} suggestions={categories} />
        {links.length > 0 && (
          <div className="field-label">
            Links
            <div className="link-list">
              {links.map((l) => (
                <a
                  key={l.href}
                  className="inline-link"
                  {...linkAttrs(l.href, isAppleMobile())}
                >
                  {l.text}
                </a>
              ))}
            </div>
          </div>
        )}
        <div className="sheet-actions">
          <button type="button" className="btn danger-outline" onClick={onDelete}>
            Delete
          </button>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn primary" disabled={!title.trim() || !repeatCheck.ok}>
            Save
          </button>
        </div>
      </form>
    </div>
  )
}
