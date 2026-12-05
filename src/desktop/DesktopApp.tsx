import { lazy, Suspense, useMemo, useState } from 'react'
import type { NewResearch } from '../lib/notes'
import type { NotesApi } from '../lib/useNotes'
import type { HomeFactsApi } from '../lib/useHomeFacts'
import type { VendorsApi } from '../lib/useVendors'
import './desktop.css'
import { AddTaskSheet } from '../components/AddTaskSheet'
import { ConfirmDeleteSheet } from '../components/ConfirmDeleteSheet'
import { TaskDetailSheet } from '../components/TaskDetailSheet'
import { Logo } from '../components/Logo'
import { EventSheet } from '../components/EventSheet'
import { NotesIcon, PackageIcon, SearchIcon, ServerIcon, SettingsIcon, TrendIcon } from '../components/Icons'
import { SettingsSheet } from '../components/SettingsSheet'
import { SyncStatus } from '../components/SyncStatus'
import { ThemeSelect } from '../components/ThemeSelect'
import { SaveErrorToast } from '../components/SaveErrorToast'
import { UpdateBanner } from '../components/UpdateBanner'
import { TABS, type Page } from '../components/tabs'
import { deleteTaskMessage, taskCategories } from '../lib/tasks'
import type { CalendarEvent, NewTask, Task, TaskPatch, Waiting } from '../data/types'
import type { SyncState } from '../lib/events'
import type { BriefingsApi } from '../lib/useBriefings'
import type { Brief } from '../lib/useSummaries'
import { BriefingsDesktop } from './BriefingsDesktop'
import { CalendarDesktop } from './CalendarDesktop'
import { TasksDesktop } from './TasksDesktop'
import { TodayDesktop } from './TodayDesktop'
import { maintenanceGroups, clearableCompletedTasks } from '../lib/maintenance'
import type { TaskApi } from '../lib/useTasks'
import type { SearchTarget } from '../lib/search'
import { isApple } from '../lib/platform'
import { useSearchShortcut } from '../lib/useSearchShortcut'

const House = lazy(() => import('../screens/House').then(m => ({ default: m.House })))
const Notes = lazy(() => import('../screens/Notes').then(m => ({ default: m.Notes })))
const Orders = lazy(() => import('../screens/Orders').then(m => ({ default: m.Orders })))
const NetWorth = lazy(() => import('../screens/NetWorth').then(m => ({ default: m.NetWorth })))
const AwsScreen = lazy(() => import('../screens/Aws').then((m) => ({ default: m.AwsScreen })))
const SearchSheet = lazy(() => import('../components/SearchSheet').then(m => ({ default: m.SearchSheet })))
const MaintenanceSheet = lazy(() => import('../components/MaintenanceSheet').then(m => ({ default: m.MaintenanceSheet })))

type Props = {
  tab: Page
  onTab: (tab: Page) => void
  tasks: Task[]
  taskApi: TaskApi
  events: CalendarEvent[]
  sync: SyncState
  onToggle: (id: string) => void
  onAdd: (task: NewTask) => void
  onUpdate: (id: string, patch: TaskPatch) => void
  onRemove: (id: string) => void
  onRemoveMany: (ids: string[]) => void
  onSkip: (id: string) => void
  /** Moves a task to another day (`YYYY-MM-DD`). */
  onReschedule: (id: string, due: string) => void
  onSetWaiting: (id: string, waiting: Waiting | null) => void
  briefings: BriefingsApi
  /** The briefing shown on the Briefings page. */
  briefingId: string | null
  onBriefing: (id: string | null) => void
  unreadBriefings: boolean
  brief: Brief
  /** A note to open on Notes (from a notification), and what to call once it's open. */
  noteId?: string | null
  onNoteOpened?: () => void
  /** A House Job to open (from a booked push), and what to call once it's open. */
  houseJobId?: string | null
  onHouseOpened?: () => void
  /** Opens a note on Notes (picked in search), through `noteId`. */
  onOpenNote: (id: string) => void
  /** The notes, shared with Today's research pill. */
  notes: NotesApi
  research: NewResearch[]
  /** House's Home facts (shared with the job sheet opened from Today or Tasks). */
  homeFacts: HomeFactsApi
  /** House's Vendor list. */
  vendors: VendorsApi
}

export function DesktopApp({
  tab,
  onTab,
  tasks,
  taskApi,
  events,
  sync,
  onToggle,
  onAdd,
  onUpdate,
  onRemove,
  onRemoveMany,
  onSkip,
  onReschedule,
  onSetWaiting,
  briefings,
  briefingId,
  onBriefing,
  unreadBriefings,
  brief,
  noteId,
  onNoteOpened,
  houseJobId,
  onHouseOpened,
  onOpenNote,
  notes,
  research,
  homeFacts,
  vendors,
}: Props) {
  const categories = useMemo(() => taskCategories(tasks), [tasks])
  // The add-task sheet, with the due date to start from (today when not given).
  const [adding, setAdding] = useState<{ due?: string } | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const openTask = taskApi.tasks.find((t) => t.id === openId)
  const openMaintenance = openTask?.maintenanceId ? maintenanceGroups(taskApi.tasks).find(g => g.id === openTask.maintenanceId) : undefined
  const [clearing, setClearing] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const deleteTask = tasks.find((t) => t.id === deleteId)
  const doneIds = clearableCompletedTasks(tasks).map((t) => t.id)
  const [deleteBriefingId, setDeleteBriefingId] = useState<string | null>(null)
  const deleteBriefing = briefings.briefings.find((b) => b.id === deleteBriefingId)
  // An order picked in search, for Orders to open; any other navigation forgets it. (A note goes through noteId.)
  const [orderFocus, setOrderFocus] = useState<{ id: string } | null>(null)
  const go = (page: Page) => {
    setOrderFocus(null)
    onTab(page)
  }
  const openBriefing = (id: string) => {
    onBriefing(id)
    go('briefings')
  }
  // Global search (sidebar button, ⌘K / Ctrl+K or /), and the event it opens.
  const [searching, setSearching] = useState(false)
  const [openEvent, setOpenEvent] = useState<CalendarEvent | null>(null)
  useSearchShortcut(() => setSearching(true))
  const pickSearch = (target: SearchTarget) => {
    if (target.kind === 'page') {
      if (target.page === 'settings') setSettingsOpen(true)
      else go(target.page)
    } else if (target.kind === 'task') setOpenId(target.id)
    else if (target.kind === 'event') setOpenEvent(target.event)
    else if (target.kind === 'briefing') openBriefing(target.id)
    else if (target.kind === 'note') {
      go('notes')
      onOpenNote(target.id)
    } else {
      go('orders')
      setOrderFocus({ id: target.id })
    }
  }

  return (
    <div className="dt-app">
      <aside className="dt-side">
        <div className="dt-brand">
          <Logo size={34} className="dt-logo" />
          <span className="dt-brand-name">Command Center</span>
        </div>
        <button type="button" className="dt-search" onClick={() => setSearching(true)}>
          <SearchIcon size={18} />
          Search
          <kbd aria-label={isApple() ? 'Command K' : 'Control K'}>{isApple() ? '⌘K' : 'Ctrl K'}</kbd>
        </button>
        <ThemeSelect className="dt-theme" />
        <button type="button" className="dt-settings" onClick={() => setSettingsOpen(true)}>
          <SettingsIcon size={18} />
          Settings
        </button>
        <nav className="dt-nav" aria-label="Main">
          {TABS.map(({ id, label, Icon }) => (
            <button key={id} type="button" aria-current={id === tab ? 'page' : undefined} onClick={() => go(id)}>
              <Icon size={20} strokeWidth={1.8} />
              {label}
              {id === 'briefings' && unreadBriefings && (
                <>
                  <span className="dt-nav-dot" aria-hidden="true" />
                  <span className="sr-only">, new</span>
                </>
              )}
            </button>
          ))}
          <button type="button" aria-current={tab === 'notes' ? 'page' : undefined} onClick={() => go('notes')}>
            <NotesIcon size={20} strokeWidth={1.8} />
            Notes
          </button>
          <button type="button" aria-current={tab === 'orders' ? 'page' : undefined} onClick={() => go('orders')}>
            <PackageIcon size={20} strokeWidth={1.8} />
            Orders
          </button>
          <button type="button" aria-current={tab === 'netWorth' ? 'page' : undefined} onClick={() => go('netWorth')}>
            <TrendIcon size={20} strokeWidth={1.8} />
            Net worth
          </button>
          <button type="button" aria-current={tab === 'aws' ? 'page' : undefined} onClick={() => go('aws')}>
            <ServerIcon size={20} strokeWidth={1.8} />
            AWS
          </button>
        </nav>
        <div className="dt-side-foot">
          <SyncStatus sync={sync} compact />
          <div className="dt-user">
            <span className="dt-avatar" aria-hidden="true">
              B
            </span>
            Brandon
          </div>
        </div>
      </aside>

      <main className="dt-main">
        {tab === 'today' && (
          <TodayDesktop
            research={research}
            onOpenResearch={() => {
              go('notes')
              if (research.length === 1) onOpenNote(research[0].note.id)
            }}
            tasks={tasks}
            events={events}
            onToggle={onToggle}
            onNavigate={go}
            onAdd={(due) => setAdding({ due })}
            onOpen={setOpenId}
            briefings={briefings.briefings}
            onOpenBriefing={openBriefing}
            brief={brief}
            onReschedule={onReschedule}
            onSetWaiting={onSetWaiting}
          />
        )}
        {tab === 'calendar' && <CalendarDesktop events={events} />}
        {tab === 'aws' && (
          <Suspense fallback={<div>Loading AWS…</div>}>
            <AwsScreen desktop />
          </Suspense>
        )}
        {tab === 'orders' && (
          <Suspense fallback={<div>Loading orders…</div>}>
            <Orders desktop open={orderFocus} />
          </Suspense>
        )}
        {tab === 'netWorth' && (
          <Suspense fallback={<div>Loading net worth…</div>}>
            <NetWorth tasks={taskApi.tasks} onAddTask={taskApi.add} desktop />
          </Suspense>
        )}
        {tab === 'notes' && (
          <Suspense fallback={<div>Loading notes…</div>}>
            <Notes api={notes} tasks={taskApi} categories={categories} desktop openNoteId={noteId} onOpened={onNoteOpened} />
          </Suspense>
        )}
        {tab === 'house' && <Suspense fallback={<div>Loading home care…</div>}><House api={taskApi} homeFacts={homeFacts} vendors={vendors} desktop openJobId={houseJobId} onOpened={onHouseOpened} /></Suspense>}
        {tab === 'tasks' && (
          <TasksDesktop
            tasks={tasks}
            onToggle={onToggle}
            onAdd={onAdd}
            onOpen={setOpenId}
            onDelete={setDeleteId}
            onClearCompleted={() => setClearing(true)}
            onReschedule={onReschedule}
            onSetWaiting={onSetWaiting}
            allCompleted={taskApi.allCompleted}
            onLoadCompleted={taskApi.loadCompleted}
          />
        )}
        {tab === 'briefings' && (
          <BriefingsDesktop api={briefings} selectedId={briefingId} onSelect={onBriefing} onDelete={setDeleteBriefingId} />
        )}
      </main>
      {/* The iPhone app has no service worker: TestFlight brings its new versions (vite.config.ts). The mode is
          checked here, not through a shared constant, so the bundler leaves the banner out of its build. */}
      {import.meta.env.MODE !== 'iphone' && <UpdateBanner />}
      <SaveErrorToast />
      {searching && (
        <Suspense fallback={null}>
          <SearchSheet
            tasks={taskApi.tasks}
            events={events}
            briefings={briefings.briefings}
            onPick={pickSearch}
            onClose={() => setSearching(false)}
          />
        </Suspense>
      )}
      {openEvent && <EventSheet event={openEvent} events={events} onClose={() => setOpenEvent(null)} />}
      {settingsOpen && <SettingsSheet onClose={() => setSettingsOpen(false)} />}

      {adding && (
        <AddTaskSheet due={adding.due} onAdd={onAdd} categories={categories} onClose={() => setAdding(null)} />
      )}
      {openTask && openMaintenance && <Suspense fallback={null}><MaintenanceSheet key={openTask.id} task={openTask} group={openMaintenance} api={taskApi} homeFacts={homeFacts.facts} vendors={vendors.vendors} onClose={() => setOpenId(null)} onCurrent={setOpenId} /></Suspense>}
      {openTask && !openMaintenance && (
        <TaskDetailSheet
          key={openTask.id}
          task={openTask}
          onSave={onUpdate}
          onSkip={onSkip}
          onToggle={onToggle}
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
          title={deleteTask.maintenanceId ? 'Archive this maintenance item?' : 'Delete this task?'}
          confirmLabel={deleteTask.maintenanceId ? 'Archive' : 'Delete'}
          message={deleteTask.maintenanceId ? `Tracking “${deleteTask.title}” will stop. Its service history is kept.` : deleteTaskMessage(deleteTask, new Date())}
          onConfirm={() => {
            onRemove(deleteTask.id)
            setDeleteId(null)
          }}
          onClose={() => setDeleteId(null)}
        />
      )}
      {deleteBriefing && (
        <ConfirmDeleteSheet
          title="Delete this briefing?"
          message={`“${deleteBriefing.title}” will be removed from every device. This can't be undone.`}
          onConfirm={() => {
            briefings.remove(deleteBriefing.id)
            setDeleteBriefingId(null)
            onBriefing(null)
          }}
          onClose={() => setDeleteBriefingId(null)}
        />
      )}
      {clearing && doneIds.length > 0 && (
        <ConfirmDeleteSheet
          title="Delete all completed tasks?"
          message={`${doneIds.length === 1 ? 'The 1 completed task' : `All ${doneIds.length} completed tasks`} will be permanently removed. This can't be undone.`}
          onConfirm={() => {
            onRemoveMany(doneIds)
            setClearing(false)
          }}
          onClose={() => setClearing(false)}
        />
      )}
    </div>
  )
}
