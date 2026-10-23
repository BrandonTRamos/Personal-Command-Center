import { useState, type SubmitEvent } from 'react'
import type { Priority, Task, TaskPatch } from '../data/types'
import { fromISODate, monthDay, toISODate, weekdayShort } from '../lib/dates'
import { useNow } from '../lib/now'
import { findLinks } from '../lib/links'
import { checkRepeat, stateFor } from '../lib/repeat'
import { addedLabel, nextOf, priorityOf } from '../lib/tasks'
import { useEscape } from '../lib/useEscape'
import { reminderOf, type Reminder } from '../lib/taskTime'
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
  const [description, setDescription] = useState(task.description ?? '')
  const [notes, setNotes] = useState(task.notes ?? '')
  const [due, setDue] = useState(task.due ?? '')
  const [time, setTime] = useState(task.dueTime ?? '')
  const [reminder, setReminder] = useState<Reminder>(() => reminderOf(task))
  const [priority, setPriority] = useState<Priority>(priorityOf(task))
  const [category, setCategory] = useState(task.category ?? '')
  const now = useNow()
  const today = toISODate(now)
  const [repeat, setRepeat] = useState(() => stateFor(task.repeat, task.repeatFrom, task.due ?? today))
  const repeatCheck = checkRepeat(repeat, due || today)
  // Offered for the saved schedule; changes in the form apply once saved.
  const skipTo = !task.done && nextOf(task, today)
  const added = addedLabel(task, now)
  const links = findLinks(title, description, notes, task.note)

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
      description: description.trim(),
      notes: notes.trim(),
      priority,
      category: category.trim(),
      repeat: repeatCheck.value?.rule ?? null,
      repeatFrom: repeatCheck.value?.from ?? 'due',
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
        <label className="field-label">
          Description
          <textarea
            className="field"
            rows={3}
            placeholder="What is this task?"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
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
        <label className="field-label">
          Notes
          <textarea
            className="field"
            rows={5}
            placeholder="Anything worth remembering"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>
        {links.length > 0 && (
          <div className="field-label">
            Links
            <div className="link-list">
              {links.map((l) => (
                <a
                  key={l.href}
                  className="inline-link"
                  href={l.href}
                  {...(l.href.startsWith('mailto:') ? {} : { target: '_blank', rel: 'noopener noreferrer' })}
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
