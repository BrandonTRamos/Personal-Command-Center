import { useState, type SubmitEvent } from 'react'
import type { Task, TaskPatch } from '../data/types'

type Props = {
  task: Task
  onSave: (id: string, patch: TaskPatch) => void
  onClose: () => void
}

export function TaskDetailSheet({ task, onSave, onClose }: Props) {
  const [title, setTitle] = useState(task.title)
  const [description, setDescription] = useState(task.description ?? '')
  const [notes, setNotes] = useState(task.notes ?? '')
  const [due, setDue] = useState(task.due ?? '')

  const submit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    const trimmed = title.trim()
    if (!trimmed) return
    onSave(task.id, { title: trimmed, due: due || null, description: description.trim(), notes: notes.trim() })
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
        </div>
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
        <div className="sheet-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn primary" disabled={!title.trim()}>
            Save
          </button>
        </div>
      </form>
    </div>
  )
}
