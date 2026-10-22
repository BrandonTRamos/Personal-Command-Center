import type { Task } from '../data/types'

/** Shown for a few seconds after a task is ticked off on Today, where done tasks leave the list. */
export function TaskDoneUndo({ task, onUndo }: { task: Task | null; onUndo: () => void }) {
  if (!task) return null
  return (
    <div className="task-undo" role="status">
      <span>Done: “{task.title}”</span>
      <button type="button" onClick={onUndo}>
        Undo
      </button>
    </div>
  )
}
