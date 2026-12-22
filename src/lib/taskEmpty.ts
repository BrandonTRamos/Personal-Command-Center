import type { TaskTab } from './tasks'

const NOTHING: Record<TaskTab, string> = {
  upcoming: 'All clear. Nothing coming up.',
  waiting: 'Nothing waiting on anyone. To move a task here, open it and set its status to Waiting.',
  done: 'Nothing completed yet.',
}
const NAMES: Record<TaskTab, string> = { upcoming: 'upcoming', waiting: 'waiting', done: 'completed' }

/** Why desktop Tasks shows an empty tab. `hidden` counts the tab's tasks that only Added by leaves out. */
export function emptyTasksText(tab: TaskTab, query: string, hidden: number): string {
  const search = query.trim()
  if (hidden) {
    const tasks = hidden === 1 ? `the 1 ${NAMES[tab]} task` : `all ${hidden} ${NAMES[tab]} tasks`
    const matching = search && ` that ${hidden === 1 ? 'matches' : 'match'} “${search}”`
    return `Added by is hiding ${tasks}${matching}.`
  }
  if (search) return `No ${tab === 'upcoming' ? '' : `${NAMES[tab]} `}tasks match “${search}”.`
  return NOTHING[tab]
}
