import type { Summary } from '../data/types'

/** Checkbox that clears a brief item. The item leaves the brief right away; Undo covers misclicks. */
export function BriefCheck({ text, onDone }: { text: string; onDone: () => void }) {
  return (
    <label className="brief-check">
      <input type="checkbox" checked={false} aria-label={`Mark done: ${text}`} onChange={onDone} />
    </label>
  )
}

/** Shown for a few seconds after an item is cleared. */
export function BriefUndo({ cleared, onUndo }: { cleared: Summary | null; onUndo: () => void }) {
  if (!cleared) return null
  return (
    <div className="brief-undo" role="status">
      <span>Cleared “{cleared.text}”</span>
      <button type="button" onClick={onUndo}>
        Undo
      </button>
    </div>
  )
}
