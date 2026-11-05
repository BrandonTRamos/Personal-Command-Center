import { LaterIcon } from './Icons'

type Props = {
  title: string
  /** "Tomorrow" or "Next day", as on the phone's swipe. */
  label: string
  onLater: () => void
}

/** Desktop's stand-in for the phone's swipe left: moves a task a day on. */
export function LaterButton({ title, label, onLater }: Props) {
  const hint = label === 'Tomorrow' ? 'Move to tomorrow' : 'Move to the next day'
  return (
    <button
      type="button"
      className="icon-ghost notes-btn"
      aria-label={`${hint}: ${title}`}
      title={hint}
      onClick={(e) => {
        // Rows open the task sheet on click; this only moves the task.
        e.stopPropagation()
        onLater()
      }}
    >
      <LaterIcon size={18} />
    </button>
  )
}
