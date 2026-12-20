import { lazy, Suspense, useCallback, useMemo, useState } from 'react'
import { AppLayout } from './AppLayout'
import { ConfirmDeleteSheet } from './components/ConfirmDeleteSheet'
import type { Page } from './components/tabs'
import { usePanels } from './lib/usePanels'
import { targetFromUrl, useOpenFromNotification } from './lib/openFromNotification'
import { useBriefings } from './lib/useBriefings'
import { useCalendarSync, useEvents } from './lib/useEvents'
import { useBadgeSeen } from './lib/badge'
import { useNativeOpenFromNotification } from './native/notificationTaps'
import { useNow } from './lib/now'
import { useIsDesktop } from './lib/useIsDesktop'
import { useSummaries } from './lib/useSummaries'
import { taskCategories } from './lib/tasks'
import { useTasks } from './lib/useTasks'
import { useNotes } from './lib/useNotes'
import { useHomeFacts } from './lib/useHomeFacts'
import { useVendors } from './lib/useVendors'
import { newResearch } from './lib/notes'
import { regularTasks } from './lib/maintenance'
import { isBooked, rebookWarning } from './lib/booking'
import { toISODate } from './lib/dates'

const DesktopApp = lazy(() => import('./desktop/DesktopApp').then((m) => ({ default: m.DesktopApp })))

function useAppData(closePhoneTask: () => void) {
  // Opened from a notification: start on that briefing, on Orders for an order update, on that note's research, or on
  // House with a booked Job's details.
  const [initial] = useState(targetFromUrl)
  const [page, setTab] = useState<Page | 'more'>(() =>
    !initial
      ? 'today'
      : 'briefing' in initial
        ? 'briefings'
        : 'note' in initial
          ? 'notes'
          : 'house' in initial
            ? 'house'
            : initial.page,
  )
  const [noteId, setNoteId] = useState(initial && 'note' in initial ? initial.note : null)
  const noteOpened = useCallback(() => setNoteId(null), [])
  const [houseJobId, setHouseJobId] = useState(initial && 'house' in initial ? initial.house : null)
  const houseOpened = useCallback(() => setHouseJobId(null), [])
  const [briefingId, setBriefingId] = useState(initial && 'briefing' in initial ? initial.briefing : null)
  // The Vendor list (House > Home), loaded once so it's ready when House opens; completing a job names its Vendor from it.
  const vendorsApi = useVendors()
  const taskApi = useTasks(vendorsApi.vendors)
  const { tasks: allTasks, add, remove, reschedule } = taskApi
  const tasks = useMemo(() => regularTasks(allTasks), [allTasks])
  // Next day (swipe) and the Later button: a Booked House job asks first, since moving it clears the booking.
  const [moving, setMoving] = useState<{ id: string; due: string } | null>(null)
  const movingTask = moving && allTasks.find((t) => t.id === moving.id)
  const moveTask = useCallback(
    (id: string, due: string) => {
      const task = allTasks.find((t) => t.id === id)
      if (task && isBooked(task)) setMoving({ id, due })
      else reschedule(id, due)
    },
    [allTasks, reschedule],
  )
  const events = useEvents()
  const sync = useCalendarSync()
  const briefings = useBriefings()
  // In the iPhone app, taps arrive through the native bridge instead of the service worker. The mode is checked here
  // literally so the Web app's build folds straight to `useOpenFromNotification` and stays byte for byte the same.
  const useNotificationTaps =
    // oxlint-disable-next-line react/hooks -- Vite fixes the native or web tap handler at build time so the hook cannot switch between renders
    import.meta.env.MODE === 'iphone' ? useNativeOpenFromNotification : useOpenFromNotification
  // oxlint-disable-next-line react/hooks -- the build selects one tap hook and every render calls it unconditionally in this slot
  useNotificationTaps((target) => {
    if ('page' in target) return setTab(target.page)
    if ('note' in target) {
      setNoteId(target.note)
      return setTab('notes')
    }
    if ('house' in target) {
      setHouseJobId(target.house)
      closePhoneTask()
      return setTab('house')
    }
    setBriefingId(target.briefing)
    setTab('briefings')
  })
  const unreadBriefings = briefings.briefings.some((b) => !b.readAt)
  const now = useNow()
  const briefTasks = useMemo(() => ({ add, remove }), [add, remove])
  const categories = useMemo(() => taskCategories(tasks), [tasks])
  const brief = useSummaries(now, briefTasks)
  // Notes live here so Today's research pill and the Notes screen share one list.
  const notesApi = useNotes()
  // House's Home facts live here too, so a job opened from Today or Tasks shows the facts for its area.
  const homeFactsApi = useHomeFacts()
  const research = useMemo(() => newResearch(notesApi.notes, notesApi.followUps), [notesApi.notes, notesApi.followUps])
  useBadgeSeen()

  // Any other navigation forgets a Job a booked push asked House to open, and a note still waiting to open (one that
  // hadn't loaded yet). Opening a note sets noteId after navigating, so it isn't lost.
  const changeTab = (next: Page | 'more') => {
    setTab(next)
    setHouseJobId(null)
    setNoteId(null)
  }
  const movingSheet = movingTask && moving && (
    <ConfirmDeleteSheet
      title="Clear the booking?"
      confirmLabel="Move it"
      message={rebookWarning(movingTask, vendorsApi.vendors, toISODate(now))}
      onConfirm={() => {
        reschedule(moving.id, moving.due)
        setMoving(null)
      }}
      onClose={() => setMoving(null)}
    />
  )

  return {
    page,
    changeTab,
    noteId,
    setNoteId,
    noteOpened,
    houseJobId,
    houseOpened,
    briefingId,
    setBriefingId,
    taskApi,
    tasks,
    moveTask,
    categories,
    events,
    sync,
    briefings,
    unreadBriefings,
    now,
    briefTasks,
    brief,
    notesApi,
    homeFactsApi,
    vendorsApi,
    research,
    movingSheet,
  }
}

export type AppData = ReturnType<typeof useAppData>

export default function App() {
  const phone = usePanels()
  const data = useAppData(() => phone.setOpenId(null))
  const desktop = useIsDesktop()
  if (!desktop) return <AppLayout data={data} panels={phone} />
  return (
    <>
      {data.movingSheet}
      <Suspense fallback={null}>
        <DesktopApp data={data} />
      </Suspense>
    </>
  )
}
