/** Shown for a few seconds after Move to today, with the moved tasks' titles. */
export function MovedToTodayUndo({ titles, onUndo }: { titles: string[] | null; onUndo: () => void }) {
  if (!titles) return null
  return (
    <div className="task-undo rescue-undo" role="status">
      {titles.length === 1 ? (
        <span className="rescue-undo-text">
          Moved “<span className="rescue-undo-title">{titles[0]}</span>” to today
        </span>
      ) : (
        <span>Moved {titles.length} late tasks to today</span>
      )}
      <button type="button" onClick={onUndo}>
        Undo
      </button>
    </div>
  )
}
