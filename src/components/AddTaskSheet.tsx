import { useState, type SubmitEvent } from 'react'
import type { NewTask, Priority } from '../data/types'
import { toISODate } from '../lib/dates'
import { PriorityPicker } from './PriorityPicker'

type Props = {
  onAdd: (task: NewTask) => void
  onClose: () => void
}

export function AddTaskSheet({ onAdd, onClose }: Props) {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [due, setDue] = useState(() => toISODate(new Date()))
  const [priority, setPriority] = useState<Priority>('normal')

  const submit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    const trimmed = title.trim()
    if (!trimmed) return
    onAdd({ title: trimmed, due: due || null, description: description.trim() || undefined, priority })
    onClose()
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <form
        className="sheet"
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
          autoFocus
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <label className="field-label">
          Description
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
        <div className="field-label">
          Priority
          <PriorityPicker value={priority} onChange={setPriority} />
        </div>
        <div className="sheet-actions">
          <button type="button" className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn primary" disabled={!title.trim()}>
            Add task
          </button>
        </div>
      </form>
    </div>
  )
}
