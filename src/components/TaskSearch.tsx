import { CloseIcon, SearchIcon } from './Icons'

/** Filters the task list as you type; matches title, notes, category, agent, priority, schedule and due date. */
export function TaskSearch({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <div className="task-search" role="search">
      <SearchIcon size={18} />
      <input
        type="text"
        inputMode="search"
        enterKeyHint="search"
        placeholder="Search tasks"
        aria-label="Search tasks"
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && value && (e.stopPropagation(), onChange(''))}
      />
      {value && (
        <button type="button" className="task-search-clear" aria-label="Clear search" onClick={() => onChange('')}>
          <CloseIcon size={16} />
        </button>
      )}
    </div>
  )
}
