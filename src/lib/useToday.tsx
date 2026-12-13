import { lazy, Suspense, useMemo, useState } from 'react'
import { NotesSheet } from '../components/TaskNotes'

const EventSheet = lazy(() => import('../components/EventSheet').then((m) => ({ default: m.EventSheet })))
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
  onToggle: (id: string) => void
  /** For Calendar, `day` (`YYYY-MM-DD`) is the day to open on. */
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
  /** Research and follow-up answers not yet opened (newResearch), as a pill below the selected day view. */
  research: NewResearch[]
  onOpenResearch: () => void
  onOpenSettings?: () => void
}

/** Shared day navigation, task actions and details. Each layout chooses which events to show for that day. */
export function useToday({ tasks, events, onOpen, onAdd, onToggle, onSetWaiting, onReschedule }: TodayProps) {
  const now = useNow()
  const [offset, setOffset] = useDayOffset()
  const day = useMemo(() => shownDay(now, offset), [now, offset])
  const dayKey = toISODate(day)
  const isToday = offset === 0
  const addTask = () => onAdd(isToday ? undefined : dayKey)
  // Keep work out-of-office blocks on Calendar only.
  const allEvents = useMemo(() => events.filter(e => !isOutOfOffice(e)), [events])
  const [openEvent, setOpenEvent] = useState<CalendarEvent | null>(null)
  const [notesFor, setNotesFor] = useState<string | null>(null)
  const withNotes = notesFor ? tasks.find(t => t.id === notesFor) : undefined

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
    now, allEvents, setOpenEvent, setNotesFor, offset, setOffset, day, dayKey, isToday, title: dayTitle(day, now),
    addTask, completeTask, justDone: justDone.task, undoDone, later,
    eventSheet: openEvent && <Suspense fallback={null}><EventSheet event={openEvent} events={allEvents} onClose={() => setOpenEvent(null)} /></Suspense>,
    notesSheet: withNotes && (
      <NotesSheet task={withNotes} onClose={() => setNotesFor(null)} onEdit={() => { setNotesFor(null); onOpen(withNotes.id) }} />
    ),
  }
}
