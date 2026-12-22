import type { Task } from '../data/types'
import { movableOverdueTasks, restorableRescued } from './tasks'
import { useUndoWindow } from './useJustDone'

type Moved = { to: string; items: { id: string; title: string; due: string }[] }

/** Move to today for the Late tasks on show, with Undo for a few seconds. */
export function useMoveToToday(
  tasks: Task[],
  late: Task[],
  today: string,
  onReschedule: (id: string, due: string) => void,
) {
  const movable = movableOverdueTasks(late, today)
  const { value: moved, remember, forget } = useUndoWindow<Moved>()
  const move = () => {
    const items = movable.map((t) => ({ id: t.id, title: t.title, due: t.due! }))
    items.forEach((m) => onReschedule(m.id, today))
    remember({ to: today, items })
  }
  const undo = () => {
    if (moved) restorableRescued(moved.items, tasks, moved.to).forEach((m) => onReschedule(m.id, m.due))
    forget()
  }
  return { canMove: movable.length > 0, move, titles: moved?.items.map((m) => m.title) ?? null, undo }
}
