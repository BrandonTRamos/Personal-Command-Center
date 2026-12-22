import { useTabMotion } from './lib/useTabMotion'
import { lazy, Suspense, useCallback, useRef } from 'react'
import type { AppData } from './App'
import type { DesktopViews } from './desktop/DesktopApp'
import type { usePanels } from './lib/usePanels'
import { flushSync } from 'react-dom'
import { AddTaskSheet } from './components/AddTaskSheet'
import { ConfirmDeleteSheet } from './components/ConfirmDeleteSheet'
import { SearchContext } from './lib/searchContext'
import { TabBar } from './components/TabBar'
import { mobileTabOf, type Page } from './components/tabs'
import { BuildBanner } from './components/BuildBanner'
import { SaveErrorToast } from './components/SaveErrorToast'
import { UpdateBanner } from './components/UpdateBanner'
import type { SearchTarget } from './lib/search'
import { useFitsPanel } from './lib/useIsDesktop'
import { useNewTaskShortcut } from './lib/useNewTaskShortcut'
import { useSearchShortcut } from './lib/useSearchShortcut'
import { deleteTaskMessage } from './lib/tasks'
import { maintenanceGroups, clearableCompletedTasks } from './lib/maintenance'
import { Briefings } from './screens/Briefings'
import { Calendar } from './screens/Calendar'
import { Tasks } from './screens/Tasks'
import { Today } from './screens/Today'
import { More } from './screens/More'

const House = lazy(() => import('./screens/House').then((m) => ({ default: m.House })))
const Notes = lazy(() => import('./screens/Notes').then((m) => ({ default: m.Notes })))
const Orders = lazy(() => import('./screens/Orders').then((m) => ({ default: m.Orders })))
const NetWorth = lazy(() => import('./screens/NetWorth').then((m) => ({ default: m.NetWorth })))
const AwsScreen = lazy(() => import('./screens/Aws').then((m) => ({ default: m.AwsScreen })))
const SearchSheet = lazy(() => import('./components/SearchSheet').then((m) => ({ default: m.SearchSheet })))
const MaintenanceSheet = lazy(() =>
  import('./components/MaintenanceSheet').then((m) => ({ default: m.MaintenanceSheet })),
)
const SettingsSheet = lazy(() => import('./components/SettingsSheet').then((m) => ({ default: m.SettingsSheet })))
const EventSheet = lazy(() => import('./components/EventSheet').then((m) => ({ default: m.EventSheet })))
const BriefingReader = lazy(() => import('./components/BriefingReader').then((m) => ({ default: m.BriefingReader })))
const TaskDetailSheet = lazy(() => import('./components/TaskDetailSheet').then((m) => ({ default: m.TaskDetailSheet })))

type Props = { data: AppData; panels: ReturnType<typeof usePanels>; desktop?: DesktopViews }

export function AppLayout({ data, panels, desktop }: Props) {
  const {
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
  } = data
  const { tasks: allTasks, toggle, add, update, remove, removeMany, skip, setWaiting, reorder } = taskApi
  const {
    adding,
    setAdding,
    calendarDay,
    setCalendarDay,
    openId,
    setOpenId,
    deleteId,
    setDeleteId,
    clearing,
    setClearing,
    searching,
    setSearching,
    openEvent,
    setOpenEvent,
    settingsOpen,
    setSettingsOpen,
    orderFocus,
    setOrderFocus,
    deleteBriefingId,
    setDeleteBriefingId,
  } = panels
  const desktopTab = data.page === 'more' ? 'today' : data.page
  const page = desktop ? desktopTab : data.page
  const tab = mobileTabOf(page)
  const { content: motionRef, onClickCapture } = useTabMotion(page, true)
  // iOS only raises the keyboard for a field focused during the tap itself; this hidden field hands focus to the lazy search box.
  const keyboardRef = useRef<HTMLInputElement>(null)
  const goTo = (next: Page | 'more', day?: string) => {
    changeTab(next)
    setOrderFocus(null)
    setCalendarDay(day)
  }
  const openResearch = () => {
    goTo('notes')
    if (research.length === 1) setNoteId(research[0].note.id)
  }
  const openBriefing = (id: string) => {
    setBriefingId(id)
    if (desktop) goTo('briefings')
  }
  // Mount the date field synchronously while the phone tap can still open its native picker.
  const openAdd = (due?: string) => {
    if (desktop) setAdding({ due })
    else flushSync(() => setAdding({ due }))
  }
  const openSearch = useCallback(() => {
    keyboardRef.current?.focus({ preventScroll: true })
    setSearching(true)
  }, [setSearching])
  useSearchShortcut(() => setSearching(true))
  const addLineRef = useRef<HTMLInputElement>(null)
  // Search may still be loading, with no sheet on the page yet.
  useNewTaskShortcut(!!desktop && !searching, () => {
    if (page === 'tasks') addLineRef.current?.focus()
    else openAdd()
  })
  const pickSearch = (target: SearchTarget) => {
    if (target.kind === 'page') {
      if (target.page === 'settings') setSettingsOpen(true)
      else goTo(target.page)
    } else if (target.kind === 'task') setOpenId(target.id)
    else if (target.kind === 'event') setOpenEvent(target.event)
    else if (target.kind === 'briefing') openBriefing(target.id)
    else if (target.kind === 'note') {
      goTo('notes')
      setNoteId(target.id)
    } else {
      goTo('orders')
      setOrderFocus({ id: target.id })
    }
  }

  const reading = !desktop && briefingId ? briefings.briefings.find((b) => b.id === briefingId) : undefined
  const deleteBriefing = deleteBriefingId ? briefings.briefings.find((b) => b.id === deleteBriefingId) : undefined
  const openTask = openId ? allTasks.find((t) => t.id === openId) : undefined
  const openMaintenance = openTask?.maintenanceId
    ? maintenanceGroups(allTasks).find((g) => g.id === openTask.maintenanceId)
    : undefined
  const deleteTask = deleteId ? tasks.find((t) => t.id === deleteId) : undefined
  const archive = desktop && deleteTask?.maintenanceId
  const doneIds = clearing ? clearableCompletedTasks(allTasks).map((t) => t.id) : []
  const deleteBriefingSheet = deleteBriefing && (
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
  )
  const onTasksDesktop = !!desktop && page === 'tasks'
  const fitsPanel = useFitsPanel()
  const beside = onTasksDesktop && fitsPanel
  const taskDetails = openTask && !openMaintenance && (
    <Suspense fallback={null}>
      <TaskDetailSheet
        key={openTask.id}
        task={openTask}
        panel={beside}
        onSave={update}
        onSkip={skip}
        onToggle={toggle}
        categories={categories}
        onClose={() => setOpenId(null)}
        onDelete={() => {
          if (!beside) setOpenId(null)
          setDeleteId(openTask.id)
        }}
      />
    </Suspense>
  )
  const back = () => goTo('more')
  const destination = desktop ? { desktop: true } : { onBack: back }
  const loading = (name: string) => (
    <div data-tab-loading="" className={desktop ? undefined : 'screen'}>
      Loading {name}…
    </div>
  )
  const TodayView = desktop?.TodayDesktop ?? Today
  const taskActions = { tasks, onToggle: toggle, onOpen: setOpenId, onReschedule: moveTask, onSetWaiting: setWaiting }
  const taskList = {
    ...taskActions,
    onClearCompleted: () => setClearing(true),
    allCompleted: taskApi.allCompleted,
    onLoadCompleted: taskApi.loadCompleted,
  }

  return (
    <SearchContext.Provider value={desktop ? null : openSearch}>
      <div className={desktop ? 'dt-app' : 'app'}>
        {desktop && (
          <desktop.DesktopRail
            onClickCapture={onClickCapture}
            tab={desktopTab}
            go={goTo}
            tasks={tasks}
            briefings={briefings.briefings}
            research={research}
            now={now}
            sync={sync}
            onSearch={openSearch}
            onSettings={() => setSettingsOpen(true)}
          />
        )}
        <main ref={motionRef} className={desktop ? 'dt-main' : 'main'}>
          {page === 'today' && (
            <TodayView
              {...taskActions}
              events={events}
              initialDay={calendarDay}
              onNavigate={goTo}
              onAdd={openAdd}
              onReorder={reorder}
              briefings={briefings.briefings}
              onOpenBriefing={openBriefing}
              brief={brief}
              research={research}
              onOpenResearch={openResearch}
              onOpenEvent={setOpenEvent}
            />
          )}
          {page === 'calendar' &&
            (desktop ? (
              <desktop.CalendarDesktop
                events={events}
                tasks={tasks}
                initialDay={calendarDay}
                onOpenDay={(day) => goTo('today', day)}
              />
            ) : (
              <Calendar events={events} sync={sync} initialDay={calendarDay} onOpenEvent={setOpenEvent} />
            ))}
          {page === 'tasks' &&
            (desktop ? (
              <desktop.TasksDesktop
                {...taskList}
                onAdd={add}
                addLineRef={addLineRef}
                onDelete={setDeleteId}
                details={taskDetails}
                besideId={beside && taskDetails ? openTask?.id : undefined}
              />
            ) : (
              <Tasks {...taskList} onAdd={() => openAdd()} onReorder={reorder} />
            ))}
          {page === 'briefings' &&
            (desktop ? (
              <desktop.BriefingsDesktop
                deleting={!!deleteBriefing}
                api={briefings}
                selectedId={briefingId}
                onSelect={setBriefingId}
                onDelete={setDeleteBriefingId}
              />
            ) : (
              <Briefings api={briefings} onOpen={setBriefingId} />
            ))}
          {!desktop && (page === 'more' || page === 'aws') && (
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
            <Suspense fallback={loading('notes')}>
              <Notes
                {...destination}
                api={notesApi}
                tasks={briefTasks}
                categories={categories}
                openNoteId={noteId}
                onOpened={noteOpened}
              />
            </Suspense>
          )}
          {page === 'orders' && (
            <Suspense fallback={loading('orders')}>
              <Orders {...destination} open={orderFocus} />
            </Suspense>
          )}
          {page === 'netWorth' && (
            <Suspense fallback={loading('net worth')}>
              <NetWorth {...destination} tasks={desktop ? allTasks : tasks} onAddTask={add} />
            </Suspense>
          )}
          {page === 'house' && (
            <Suspense fallback={loading('home care')}>
              <House
                {...destination}
                api={taskApi}
                homeFacts={homeFactsApi}
                vendors={vendorsApi}
                openJobId={houseJobId}
                onOpened={houseOpened}
              />
            </Suspense>
          )}
          {desktop && page === 'aws' && (
            <Suspense fallback={loading('AWS')}>
              <AwsScreen desktop />
            </Suspense>
          )}
        </main>
        {!desktop && (
          <>
            <TabBar
              onClickCapture={onClickCapture}
              active={tab}
              onChange={(next) => goTo(next)}
              dots={{ briefings: unreadBriefings, more: research.length > 0 }}
            />
            <input ref={keyboardRef} className="keyboard-proxy" aria-hidden="true" tabIndex={-1} />
          </>
        )}
        {import.meta.env.MODE !== 'iphone' ? <UpdateBanner /> : !desktop && <BuildBanner />}
        <SaveErrorToast />
        {!desktop && page === 'aws' && (
          <Suspense fallback={null}>
            <AwsScreen onClose={back} />
          </Suspense>
        )}
        {searching && (
          <Suspense fallback={null}>
            <SearchSheet
              notes={notesApi}
              tasks={allTasks}
              events={events}
              briefings={briefings.briefings}
              onPick={pickSearch}
              onClose={() => setSearching(false)}
            />
          </Suspense>
        )}
        {openEvent && (
          <Suspense fallback={null}>
            <EventSheet event={openEvent} events={events} onClose={() => setOpenEvent(null)} />
          </Suspense>
        )}
        {settingsOpen && (
          <Suspense fallback={null}>
            <SettingsSheet onClose={() => setSettingsOpen(false)} />
          </Suspense>
        )}
        {reading && (
          <Suspense fallback={null}>
            <BriefingReader
              briefing={reading}
              api={briefings}
              onClose={() => setBriefingId(null)}
              onDelete={() => setDeleteBriefingId(reading.id)}
            />
          </Suspense>
        )}
        {!desktop && deleteBriefingSheet}
        {!desktop && movingSheet}
        {adding && (
          <AddTaskSheet
            due={adding.due}
            dateFirst={!desktop}
            onAdd={add}
            categories={categories}
            onClose={() => setAdding(null)}
          />
        )}
        {openTask && openMaintenance && (
          <Suspense fallback={null}>
            <MaintenanceSheet
              key={openTask.id}
              task={openTask}
              group={openMaintenance}
              api={taskApi}
              homeFacts={homeFactsApi.facts}
              vendors={vendorsApi.vendors}
              onClose={() => setOpenId(null)}
              onCurrent={setOpenId}
            />
          </Suspense>
        )}
        {!onTasksDesktop && taskDetails}
        {deleteTask && (
          <ConfirmDeleteSheet
            title={archive ? 'Archive this maintenance item?' : 'Delete this task?'}
            confirmLabel={archive ? 'Archive' : 'Delete'}
            message={
              archive
                ? `Tracking “${deleteTask.title}” will stop. Its service history is kept.`
                : deleteTaskMessage(deleteTask, now)
            }
            onConfirm={() => {
              remove(deleteTask.id)
              setDeleteId(null)
              // A repeating task moves on instead of going, so close its details here.
              if (openId === deleteTask.id) setOpenId(null)
            }}
            onClose={() => setDeleteId(null)}
          />
        )}
        {desktop && deleteBriefingSheet}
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
