import { useMemo, useState } from 'react'
import { NotesSheet } from '../components/TaskNotes'
import type { Tab } from '../components/tabs'
import type { Briefing, CalendarEvent, Task, Waiting } from '../data/types'
import { addDays, toISODate } from './dates'
import { isOutOfOffice } from './daySummary'
import { dayTitle, shownDay } from './dayView'
import { useNow } from './now'
import type { NewResearch } from './notes'
import { useDayOffset } from './useDayOffset'
import { useJustDone } from './useJustDone'
import type { Brief } from './useSummaries'
import { isWaiting } from './waiting'

export type TodayProps = {
  tasks: Task[]
  events: CalendarEvent[]
  /** The day (`YYYY-MM-DD`) to open on, today when not given. */
  initialDay?: string
  onToggle: (id: string) => void
  /** For Calendar and Today, `day` (`YYYY-MM-DD`) is the day to open on. */
  onNavigate: (tab: Tab, day?: string) => void
  /** `due` (`YYYY-MM-DD`) is the day being shown, when it isn't today. */
  onAdd: (due?: string) => void
  onOpen: (id: string) => void
  onReschedule: (id: string, due: string) => void
  /** Moves a waiting task's follow-up day. */
  onSetWaiting: (id: string, waiting: Waiting | null) => void
  /** The day's tasks dragged into a new order (ids, top to bottom); shared with the Tasks tab. */
  onReorder: (ids: string[]) => void
  briefings: Briefing[]
  onOpenBriefing: (id: string) => void
  brief: Brief
  research: NewResearch[]
  onOpenResearch: () => void
  onOpenEvent: (event: CalendarEvent) => void
  onOpenSettings?: () => void
}

/** Shared day navigation, task actions and details. Each layout chooses which events to show for that day. */
export function useToday({
  tasks,
  events,
  initialDay,
  onOpen,
  onAdd,
  onToggle,
  onSetWaiting,
  onReschedule,
  onOpenEvent,
}: TodayProps) {
  const now = useNow()
  const [offset, setOffset] = useDayOffset(initialDay)
  const day = useMemo(() => shownDay(now, offset), [now, offset])
  const dayKey = toISODate(day)
  const isToday = offset === 0
  const addTask = () => onAdd(isToday ? undefined : dayKey)
  // Keep work out-of-office blocks on Calendar only.
  const allEvents = useMemo(() => events.filter((e) => !isOutOfOffice(e)), [events])
  const [notesFor, setNotesFor] = useState<string | null>(null)
  const withNotes = notesFor ? tasks.find((t) => t.id === notesFor) : undefined

  const justDone = useJustDone()
  const completeTask = (t: Task) => {
    onToggle(t.id)
    justDone.remember(t)
  }
  const undoDone = () => {
    if (justDone.task) onToggle(justDone.task.id)
    justDone.forget()
  }
  // A waiting task moves its follow-up day instead of its due date.
  const later = (t: Task) => {
    const nextDay = toISODate(addDays(day, 1))
    if (isWaiting(t)) onSetWaiting(t.id, { on: t.waitingOn ?? '', followUp: nextDay })
    else onReschedule(t.id, nextDay)
  }

  return {
    now,
    allEvents,
    setOpenEvent: onOpenEvent,
    setNotesFor,
    offset,
    setOffset,
    day,
    dayKey,
    isToday,
    title: dayTitle(day, now),
    addTask,
    completeTask,
    justDone: justDone.task,
    undoDone,
    later,
    notesSheet: withNotes && (
      <NotesSheet
        task={withNotes}
        onClose={() => setNotesFor(null)}
        onEdit={() => {
          setNotesFor(null)
          onOpen(withNotes.id)
        }}
      />
    ),
  }
}
