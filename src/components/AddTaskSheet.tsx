import { useState, type SubmitEvent } from 'react'
import type { NewTask, Priority } from '../data/types'
import { toISODate } from '../lib/dates'
import { useNow } from '../lib/now'
import { checkRepeat, stateFor } from '../lib/repeat'
import { useSheet } from '../lib/useSheet'
import { type Reminder } from '../lib/taskTime'
import { CategoryField } from './CategoryField'
import { DueTimeFields } from './DueTimeFields'
import { PriorityPicker } from './PriorityPicker'
import { RepeatField } from './RepeatField'

type Props = {
  onAdd: (task: NewTask) => void
  onClose: () => void
  /** Due date to start with (`YYYY-MM-DD`); today when not given. */
  due?: string
  /** Mobile sheets open with the due date focused. */
  dateFirst?: boolean
  /** Categories already in use, suggested in the Category field. */
  categories: string[]
  /** Starting title and notes, and who the task is from (e.g. a note being made into a task). */
  start?: Pick<NewTask, 'title' | 'description' | 'source'>
}

function focusDueDate(input: HTMLInputElement | null) {
  if (!input || input === document.activeElement) return
  // iOS presents its date picker on focus. Chromium needs showPicker during the same tap.
  input.focus()
  if (!navigator.userActivation?.isActive) return
  try {
    input.showPicker?.()
  } catch {
    // If the browser blocks opening the picker, the date field still has focus.
  }
}

export function AddTaskSheet({ onAdd, onClose, categories, due: startDue, dateFirst = false, start }: Props) {
  const sheetRef = useSheet(onClose)
  const [title, setTitle] = useState(start?.title ?? '')
  const [description, setDescription] = useState(start?.description ?? '')
  const [due, setDue] = useState(() => startDue ?? toISODate(new Date()))
  const [time, setTime] = useState('')
  const [reminder, setReminder] = useState<Reminder>({ kind: 'none' })
  const [priority, setPriority] = useState<Priority>('normal')
  const [category, setCategory] = useState('')
  const [repeat, setRepeat] = useState(() => stateFor(null, null, startDue ?? toISODate(new Date())))
  const today = toISODate(useNow())
  const repeatCheck = checkRepeat(repeat, due || today)

  const submit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    const trimmed = title.trim()
    if (!trimmed || !repeatCheck.ok) return
    onAdd({
      title: trimmed,
      due: due || null,
      dueTime: time || undefined,
      remindBefore: reminder.kind === 'before' ? reminder.minutes : undefined,
      remindAt: reminder.kind === 'at' ? reminder.time : undefined,
      description: description.trim() || undefined,
      priority,
      category: category.trim() || undefined,
      repeat: repeatCheck.value?.rule,
      repeatFrom: repeatCheck.value?.from,
      ...(start?.source ? { source: start.source } : {}),
    })
    onClose()
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <form
        ref={sheetRef}
        className={dateFirst ? 'sheet task-sheet add-task-date-first' : 'sheet task-sheet'}
        role="dialog"
        aria-modal="true"
        aria-label="Add task"
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
      >
        <h2>New task</h2>
        <input
          className="field"
          type="text"
          placeholder="What needs doing?"
          aria-label="Title"
          autoFocus={!dateFirst}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <label className="field-label">
          Notes
          <textarea
            className="field"
            rows={3}
            placeholder="Optional"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>
        <div className="field-label">
          <label htmlFor="add-task-due">Due</label>
          <div className="qa-due">
            <input
              ref={dateFirst ? focusDueDate : undefined}
              id="add-task-due"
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
        <DueTimeFields
          id="add-task"
          due={due}
          time={time}
          onTime={setTime}
          reminder={reminder}
          onReminder={setReminder}
        />
        <RepeatField id="add-task" state={repeat} onChange={setRepeat} due={due} />
        <div className="field-label">
          Priority
          <PriorityPicker value={priority} onChange={setPriority} />
        </div>
        <CategoryField id="add-task" value={category} onChange={setCategory} suggestions={categories} />
        <div className="sheet-actions">
          <button type="button" className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn primary" disabled={!title.trim() || !repeatCheck.ok}>
            Add task
          </button>
        </div>
      </form>
    </div>
  )
}
