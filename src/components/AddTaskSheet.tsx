import { useMemo, useState, type SubmitEvent } from 'react'
import type { NewTask, Priority } from '../data/types'
import { toISODate } from '../lib/dates'
import { chooseDue, initialDue, quickAddDue } from '../lib/quickAdd'
import { useNow } from '../lib/now'
import { checkRepeat, stateFor } from '../lib/repeat'
import { Sheet } from './Sheet'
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

export function AddTaskSheet(props: Props) {
  return <NewTaskForm {...props} />
}

/** A separate form so typing never re-renders the task list. Its chosen date persists across submissions. */
export function QuickAdd(props: Pick<Props, 'onAdd' | 'categories'>) {
  return <NewTaskForm {...props} />
}

function NewTaskForm({ onAdd, onClose, categories, due: startDue, dateFirst = false, start }: Omit<Props, 'onClose'> & { onClose?: () => void }) {
  const quick = !onClose
  const id = quick ? 'quick-add' : 'add-task'
  const labelClassName = quick ? 'qa-label' : 'field-label'
  const today = toISODate(useNow())
  const [title, setTitle] = useState(start?.title ?? '')
  const [description, setDescription] = useState(start?.description ?? '')
  // Only Quick add follows today until the user chooses a date. An open sheet keeps its initial date.
  const [choice, setChoice] = useState(() => quick ? initialDue() : startDue ?? today)
  const due = quickAddDue(choice, today)
  const anchor = due || today
  const [time, setTime] = useState('')
  const [reminder, setReminder] = useState<Reminder>({ kind: 'none' })
  const [priority, setPriority] = useState<Priority>('normal')
  const [category, setCategory] = useState('')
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
    if (onClose) return onClose()
    setTitle('')
    setDescription('')
    setPriority('normal')
    setCategory('')
    setTime('')
    setReminder({ kind: 'none' })
    setRepeat(stateFor(null, null, today))
  }

  const titleField = (
    <input
      className="field"
      type="text"
      placeholder="What needs doing?"
      aria-label={quick ? undefined : 'Title'}
      autoFocus={!quick && !dateFirst}
      value={title}
      onChange={e => setTitle(e.target.value)}
    />
  )
  const priorityField = (
    <div className={labelClassName}>
      Priority
      <PriorityPicker value={priority} onChange={setPriority} />
    </div>
  )
  const fields = (
    <>
      {quick ? <label className="qa-label">Task{titleField}</label> : titleField}
      <label className={labelClassName}>
        Notes
        <textarea className="field" rows={3} placeholder="Optional" value={description} onChange={e => setDescription(e.target.value)} />
      </label>
      {quick && priorityField}
      <DueTimeFields
        id={id} labelClassName={labelClassName} dateFirst={dateFirst} due={due} onDue={value => setChoice(chooseDue(value))}
        time={time} onTime={setTime} reminder={reminder} onReminder={setReminder}
      />
      <RepeatField id={id} labelClassName={labelClassName} state={repeat} onChange={setRepeat} anchor={anchor} check={repeatCheck} />
      {!quick && priorityField}
      <CategoryField id={id} labelClassName={labelClassName} value={category} onChange={setCategory} suggestions={categories} />
    </>
  )
  const save = <button type="submit" className="btn primary" disabled={!title.trim() || !repeatCheck.ok}>Add task</button>
  if (!onClose) return (
    <form className="card side-card" onSubmit={submit} aria-label="Quick add">
      <div className="side-label">Quick add</div>
      {fields}
      {save}
    </form>
  )
  return (
    <Sheet label="Add task" onClose={onClose} className={dateFirst ? 'task-sheet add-task-date-first' : 'task-sheet'} onSubmit={submit}>
      <h2>New task</h2>
      {fields}
      <div className="sheet-actions">
        <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
        {save}
      </div>
    </Sheet>
  )
}
