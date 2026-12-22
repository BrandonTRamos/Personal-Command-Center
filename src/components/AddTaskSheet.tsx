import { useMemo, useState, type SubmitEvent } from 'react'
import type { NewTask, Priority } from '../data/types'
import { toISODate } from '../lib/dates'
import { useNow } from '../lib/now'
import { checkRepeat, stateFor } from '../lib/repeat'
import { Sheet } from './Sheet'
import { PRIORITIES } from '../lib/tasks'
import { type Reminder } from '../lib/taskTime'
import { CategoryField } from './CategoryField'
import { DueTimeFields } from './DueTimeFields'
import { RepeatField } from './RepeatField'
import { ViewSwitch } from './ViewSwitch'

type Props = {
  onAdd: (task: NewTask) => void
  onClose: () => void
  due?: string
  dateFirst?: boolean
  categories: string[]
  start?: Pick<NewTask, 'title' | 'description' | 'source' | 'dueTime' | 'category'>
}

export function AddTaskSheet({ onAdd, onClose, categories, due: startDue, dateFirst = false, start }: Props) {
  const today = toISODate(useNow())
  const [title, setTitle] = useState(start?.title ?? '')
  const [description, setDescription] = useState(start?.description ?? '')
  // An open sheet keeps its initial date past midnight.
  const [due, setDue] = useState(startDue ?? today)
  const anchor = due || today
  const [time, setTime] = useState(start?.dueTime ?? '')
  const [reminder, setReminder] = useState<Reminder>({ kind: 'none' })
  const [priority, setPriority] = useState<Priority>('normal')
  const [category, setCategory] = useState(start?.category ?? '')
  const [repeat, setRepeat] = useState(() => stateFor(null, null, startDue ?? today))
  const repeatCheck = useMemo(() => checkRepeat(repeat, anchor), [repeat, anchor])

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
    <Sheet
      label="Add task"
      onClose={onClose}
      className={dateFirst ? 'task-sheet add-task-date-first' : 'task-sheet'}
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
      <DueTimeFields
        id="add-task"
        dateFirst={dateFirst}
        due={due}
        onDue={setDue}
        time={time}
        onTime={setTime}
        reminder={reminder}
        onReminder={setReminder}
      />
      <RepeatField id="add-task" state={repeat} onChange={setRepeat} anchor={anchor} check={repeatCheck} />
      <div className="field-label">
        Priority
        <ViewSwitch label="Priority" options={PRIORITIES} value={priority} onChange={setPriority} />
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
    </Sheet>
  )
}
