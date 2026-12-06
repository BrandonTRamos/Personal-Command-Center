import { lazy, Suspense, useCallback, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { AddTaskSheet } from './components/AddTaskSheet'
import { BriefingReader } from './components/BriefingReader'
import { ConfirmDeleteSheet } from './components/ConfirmDeleteSheet'
import { EventSheet } from './components/EventSheet'
import { SettingsSheet } from './components/SettingsSheet'
import { TaskDetailSheet } from './components/TaskDetailSheet'
import { SearchContext } from './lib/searchContext'
import { TabBar } from './components/TabBar'
import { mobileTabOf, type Page } from './components/tabs'
import type { CalendarEvent } from './data/types'
import { BuildBanner } from './components/BuildBanner'
import { SaveErrorToast } from './components/SaveErrorToast'
import { UpdateBanner } from './components/UpdateBanner'
import { briefingFromUrl, houseFromUrl, noteFromUrl, targetFromUrl, useOpenFromNotification } from './lib/openFromNotification'
import { useBriefings } from './lib/useBriefings'
import { useCalendarSync, useEvents } from './lib/useEvents'
import { useBadgeSeen } from './lib/badge'
import { useNativeOpenFromNotification } from './native/notificationTaps'
import { useNow } from './lib/now'
import { useIsDesktop } from './lib/useIsDesktop'
import type { SearchTarget } from './lib/search'
import { useSearchShortcut } from './lib/useSearchShortcut'
import { useSummaries } from './lib/useSummaries'
import { deleteTaskMessage, taskCategories } from './lib/tasks'
import { useTasks } from './lib/useTasks'
import { useNotes } from './lib/useNotes'
import { useHomeFacts } from './lib/useHomeFacts'
import { useVendors } from './lib/useVendors'
import { newResearch } from './lib/notes'
import { maintenanceGroups, regularTasks, clearableCompletedTasks } from './lib/maintenance'
import { isBooked, rebookWarning } from './lib/booking'
import { toISODate } from './lib/dates'
import { Briefings } from './screens/Briefings'
import { Calendar } from './screens/Calendar'
import { Tasks } from './screens/Tasks'
import { Today } from './screens/Today'
import { More } from './screens/More'

const DesktopApp = lazy(() => import('./desktop/DesktopApp').then((m) => ({ default: m.DesktopApp })))
const House = lazy(() => import('./screens/House').then(m => ({ default: m.House })))
const Notes = lazy(() => import('./screens/Notes').then(m => ({ default: m.Notes })))
const Orders = lazy(() => import('./screens/Orders').then(m => ({ default: m.Orders })))
const NetWorth = lazy(() => import('./screens/NetWorth').then(m => ({ default: m.NetWorth })))
const AwsScreen = lazy(() => import('./screens/Aws').then(m => ({ default: m.AwsScreen })))
const SearchSheet = lazy(() => import('./components/SearchSheet').then(m => ({ default: m.SearchSheet })))
const MaintenanceSheet = lazy(() => import('./components/MaintenanceSheet').then(m => ({ default: m.MaintenanceSheet })))

function App() {
  // Opened from a notification: start on that briefing, on Orders for an order update, on that note's research, or on
  // House with a booked Job's details.
  const [page, setTab] = useState<Page | 'more'>(() => {
    const target = targetFromUrl()
    return !target ? 'today' : 'briefing' in target ? 'briefings' : 'note' in target ? 'notes' : 'house' in target ? 'house' : target.page
  })
  const [noteId, setNoteId] = useState<string | null>(noteFromUrl)
  const noteOpened = useCallback(() => setNoteId(null), [])
  const [houseJobId, setHouseJobId] = useState<string | null>(houseFromUrl)
  const houseOpened = useCallback(() => setHouseJobId(null), [])
  const tab = mobileTabOf(page)
  const [briefingId, setBriefingId] = useState<string | null>(briefingFromUrl)
  const [deleteBriefingId, setDeleteBriefingId] = useState<string | null>(null)
  // The add-task sheet, with the due date to start from (today when not given).
  const [adding, setAdding] = useState<{ due?: string } | null>(null)
  // The day Calendar opens on when Today sends it there; tapping the Calendar tab opens today.
  const [calendarDay, setCalendarDay] = useState<string>()
  const [openId, setOpenId] = useState<string | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [clearing, setClearing] = useState(false)
  // Global search, and what it opens: an event's sheet, Settings, or an order on its screen (a note goes through noteId).
  const [searching, setSearching] = useState(false)
  const [openEvent, setOpenEvent] = useState<CalendarEvent | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [orderFocus, setOrderFocus] = useState<{ id: string } | null>(null)
  // iOS only raises the keyboard for a field focused during the tap itself; the search sheet loads a moment later, so
  // this hidden field takes focus in the tap and hands it to the sheet's search box (the keyboard stays up).
  const keyboardRef = useRef<HTMLInputElement>(null)
  // The Vendor list (House > Home), loaded once so it's ready when House opens; completing a job names its Vendor from it.
  const vendorsApi = useVendors()
  const taskApi = useTasks(vendorsApi.vendors)
  const { tasks: allTasks, toggle, add, update, remove, removeMany, reschedule, skip, setWaiting, reorder } = taskApi
  const tasks = useMemo(() => regularTasks(allTasks), [allTasks])
  // Next day (swipe) and the Later button: a Booked House job asks first, since moving it clears the booking.
  const [moving, setMoving] = useState<{ id: string; due: string } | null>(null)
  const movingTask = moving && allTasks.find(t => t.id === moving.id)
  const moveTask = useCallback((id: string, due: string) => {
    const task = allTasks.find(t => t.id === id)
    if (task && isBooked(task)) setMoving({ id, due })
    else reschedule(id, due)
  }, [allTasks, reschedule])
  const events = useEvents()
  const sync = useCalendarSync()
  const desktop = useIsDesktop()
  const briefings = useBriefings()
  // In the iPhone app, taps arrive through the native bridge instead of the service worker. The mode is checked here
  // literally so the Web app's build folds straight to `useOpenFromNotification` and stays byte for byte the same.
  const useNotificationTaps =
    import.meta.env.MODE === 'iphone' ? useNativeOpenFromNotification : useOpenFromNotification
  useNotificationTaps((target) => {
    if ('page' in target) return setTab(target.page)
    if ('note' in target) {
      setNoteId(target.note)
      return setTab('notes')
    }
    if ('house' in target) {
      setHouseJobId(target.house)
      setOpenId(null)
      return setTab('house')
    }
    setBriefingId(target.briefing)
    setTab('briefings')
  })
  const reading = briefings.briefings.find((b) => b.id === briefingId)
  const deleteBriefing = briefings.briefings.find((b) => b.id === deleteBriefingId)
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
  // One update opens that note; several open Notes, where they're marked New.
  const openResearch = () => {
    goTo('notes')
    if (research.length === 1) setNoteId(research[0].note.id)
  }
  useBadgeSeen()
  // Mount the date field while the tap can still open the native picker.
  const openAdd = (due?: string) => flushSync(() => setAdding({ due }))
  // Any other navigation forgets a Job a booked push asked House to open, and a note still waiting to open (one that
  // hadn't loaded yet). Opening a note sets noteId after navigating, so it isn't lost.
  const changeTab = (next: Page | 'more') => {
    setTab(next)
    setHouseJobId(null)
    setNoteId(null)
  }
  const goTo = (next: Page | 'more', day?: string) => {
    changeTab(next)
    setOrderFocus(null)
    setCalendarDay(day)
  }
  const openSearch = () => {
    keyboardRef.current?.focus({ preventScroll: true })
    setSearching(true)
  }
  // Desktop has its own (DesktopApp).
  useSearchShortcut(() => !desktop && setSearching(true))
  const pickSearch = (target: SearchTarget) => {
    if (target.kind === 'page') {
      if (target.page === 'settings') setSettingsOpen(true)
      else goTo(target.page)
    } else if (target.kind === 'task') setOpenId(target.id)
    else if (target.kind === 'event') setOpenEvent(target.event)
    else if (target.kind === 'briefing') setBriefingId(target.id)
    else if (target.kind === 'note') {
      goTo('notes')
      setNoteId(target.id)
    } else {
      goTo('orders')
      setOrderFocus({ id: target.id })
    }
  }
  const openTask = allTasks.find((t) => t.id === openId)
  const openMaintenance = openTask?.maintenanceId ? maintenanceGroups(allTasks).find(g => g.id === openTask.maintenanceId) : undefined
  const deleteTask = tasks.find((t) => t.id === deleteId)
  const doneIds = clearableCompletedTasks(allTasks).map((t) => t.id)

  const movingSheet = movingTask && moving && (
    <ConfirmDeleteSheet title="Clear the booking?" confirmLabel="Move it" message={rebookWarning(movingTask, vendorsApi.vendors, toISODate(now))}
      onConfirm={() => { reschedule(moving.id, moving.due); setMoving(null) }} onClose={() => setMoving(null)} />
  )

  if (desktop)
    return (
      <>
      {movingSheet}
      <Suspense fallback={null}>
        <DesktopApp
          tab={page === 'more' ? 'today' : page}
          onTab={changeTab}
          tasks={tasks}
          taskApi={taskApi}
          events={events}
          sync={sync}
          onToggle={toggle}
          onAdd={add}
          onUpdate={update}
          onRemove={remove}
          onRemoveMany={removeMany}
          onSkip={skip}
          onReschedule={moveTask}
          onSetWaiting={setWaiting}
          briefings={briefings}
          briefingId={briefingId}
          onBriefing={setBriefingId}
          unreadBriefings={unreadBriefings}
          brief={brief}
          noteId={noteId}
          onNoteOpened={noteOpened}
          houseJobId={houseJobId}
          onHouseOpened={houseOpened}
          onOpenNote={setNoteId}
          notes={notesApi}
          research={research}
          homeFacts={homeFactsApi}
          vendors={vendorsApi}
        />
      </Suspense>
      </>
    )

  return (
    <SearchContext.Provider value={openSearch}>
    <div className="app">
      <main className="main">
        {tab === 'today' && (
          <Today
            tasks={tasks}
            events={events}
            onToggle={toggle}
            onNavigate={goTo}
            onAdd={openAdd}
            onOpen={setOpenId}
            onReschedule={moveTask}
            onSetWaiting={setWaiting}
            onReorder={reorder}
            briefings={briefings.briefings}
            onOpenBriefing={setBriefingId}
            brief={brief}
            research={research}
            onOpenResearch={openResearch}
          />
        )}
        {tab === 'calendar' && <Calendar events={events} sync={sync} initialDay={calendarDay} />}
        {tab === 'tasks' && (
          <Tasks
            tasks={tasks}
            onToggle={toggle}
            onAdd={() => openAdd()}
            onOpen={setOpenId}
            onClearCompleted={() => setClearing(true)}
            onReschedule={moveTask}
            onSetWaiting={setWaiting}
            onReorder={reorder}
            allCompleted={taskApi.allCompleted}
            onLoadCompleted={taskApi.loadCompleted}
          />
        )}
        {tab === 'briefings' && <Briefings api={briefings} onOpen={setBriefingId} />}
        {(page === 'more' || page === 'aws') && (
          <More
            active={page === 'more'}
            onNavigate={goTo}
            notes={notesApi.notes}
            followUps={notesApi.followUps}
            allTasks={allTasks}
            onOpenSettings={() => setSettingsOpen(true)}
            sync={sync}
            now={now}
          />
        )}
        {page === 'notes' && (
          <Suspense fallback={<div className="screen">Loading notes…</div>}>
            <Notes api={notesApi} tasks={briefTasks} categories={categories} openNoteId={noteId} onOpened={noteOpened} onBack={() => goTo('more')} />
          </Suspense>
        )}
        {page === 'orders' && (
          <Suspense fallback={<div className="screen">Loading orders…</div>}>
            <Orders onBack={() => goTo('more')} open={orderFocus} />
          </Suspense>
        )}
        {page === 'netWorth' && (
          <Suspense fallback={<div className="screen">Loading net worth…</div>}>
            <NetWorth tasks={tasks} onAddTask={add} onBack={() => goTo('more')} />
          </Suspense>
        )}
        {page === 'house' && <Suspense fallback={<div className="screen">Loading home care…</div>}><House api={taskApi} homeFacts={homeFactsApi} vendors={vendorsApi} openJobId={houseJobId} onOpened={houseOpened} onBack={() => goTo('more')} /></Suspense>}
      </main>
      <TabBar active={tab} onChange={(next) => goTo(next)} dots={{ briefings: unreadBriefings, more: research.length > 0 }} />
      <input ref={keyboardRef} className="keyboard-proxy" aria-hidden="true" tabIndex={-1} />
      {/* The iPhone app has no service worker: TestFlight brings its new versions (vite.config.ts), so it shows the
          build banner instead of the Refresh banner. The mode is checked here, not through a shared constant, so the
          Web app's build folds this to <UpdateBanner /> and stays byte for byte the same. */}
      {import.meta.env.MODE !== 'iphone' ? <UpdateBanner /> : <BuildBanner />}
      <SaveErrorToast />
      {page === 'aws' && (
        <Suspense fallback={null}>
          <AwsScreen onClose={() => goTo('more')} />
        </Suspense>
      )}
      {searching && (
        <Suspense fallback={null}>
          <SearchSheet
            tasks={allTasks}
            events={events}
            briefings={briefings.briefings}
            onPick={pickSearch}
            onClose={() => setSearching(false)}
          />
        </Suspense>
      )}
      {openEvent && <EventSheet event={openEvent} events={events} onClose={() => setOpenEvent(null)} />}
      {settingsOpen && <SettingsSheet onClose={() => setSettingsOpen(false)} />}
      {reading && (
        <BriefingReader
          briefing={reading}
          api={briefings}
          onClose={() => setBriefingId(null)}
          onDelete={() => setDeleteBriefingId(reading.id)}
        />
      )}
      {deleteBriefing && (
        <ConfirmDeleteSheet
          title="Delete this briefing?"
          message={`“${deleteBriefing.title}” will be removed from every device. This can't be undone.`}
          onConfirm={() => {
            briefings.remove(deleteBriefing.id)
            setDeleteBriefingId(null)
            setBriefingId(null)
          }}
          onClose={() => setDeleteBriefingId(null)}
        />
      )}
      {movingSheet}
      {adding && <AddTaskSheet due={adding.due} dateFirst onAdd={add} categories={categories} onClose={() => setAdding(null)} />}
      {openTask && openMaintenance && <Suspense fallback={null}><MaintenanceSheet key={openTask.id} task={openTask} group={openMaintenance} api={taskApi} homeFacts={homeFactsApi.facts} vendors={vendorsApi.vendors} onClose={() => setOpenId(null)} onCurrent={setOpenId} /></Suspense>}
      {openTask && !openMaintenance && (
        <TaskDetailSheet
          key={openTask.id}
          task={openTask}
          onSave={update}
          onSkip={skip}
          onToggle={toggle}
          categories={categories}
          onClose={() => setOpenId(null)}
          onDelete={() => {
            setOpenId(null)
            setDeleteId(openTask.id)
          }}
        />
      )}
      {deleteTask && (
        <ConfirmDeleteSheet
          title="Delete this task?"
          message={deleteTaskMessage(deleteTask, new Date())}
          onConfirm={() => {
            remove(deleteTask.id)
            setDeleteId(null)
          }}
          onClose={() => setDeleteId(null)}
        />
      )}
      {clearing && doneIds.length > 0 && (
        <ConfirmDeleteSheet
          title="Delete all completed tasks?"
          message={`${doneIds.length === 1 ? 'The 1 completed task' : `All ${doneIds.length} completed tasks`} will be permanently removed. This can't be undone.`}
          onConfirm={() => {
            removeMany(doneIds)
            setClearing(false)
          }}
          onClose={() => setClearing(false)}
        />
      )}
    </div>
    </SearchContext.Provider>
  )
}

export default App
