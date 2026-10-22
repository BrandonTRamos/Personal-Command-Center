import { lazy, Suspense, useState } from 'react'
import { AddTaskSheet } from './components/AddTaskSheet'
import { ConfirmDeleteSheet } from './components/ConfirmDeleteSheet'
import { TaskDetailSheet } from './components/TaskDetailSheet'
import { TabBar, type Tab } from './components/TabBar'
import { UpdateBanner } from './components/UpdateBanner'
import { useCalendarSync, useEvents } from './lib/useEvents'
import { useIsDesktop } from './lib/useIsDesktop'
import { useTasks } from './lib/useTasks'
import { Calendar } from './screens/Calendar'
import { Tasks } from './screens/Tasks'
import { Today } from './screens/Today'

const DesktopApp = lazy(() => import('./desktop/DesktopApp').then((m) => ({ default: m.DesktopApp })))

function App() {
  const [tab, setTab] = useState<Tab>('today')
  const [adding, setAdding] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [clearing, setClearing] = useState(false)
  const { tasks, toggle, add, update, remove, removeMany, reschedule } = useTasks()
  const events = useEvents()
  const sync = useCalendarSync()
  const desktop = useIsDesktop()
  const openAdd = () => setAdding(true)
  const openTask = tasks.find((t) => t.id === openId)
  const deleteTask = tasks.find((t) => t.id === deleteId)
  const doneIds = tasks.filter((t) => t.done).map((t) => t.id)

  if (desktop)
    return (
      <Suspense fallback={null}>
        <DesktopApp
          tab={tab}
          onTab={setTab}
          tasks={tasks}
          events={events}
          sync={sync}
          onToggle={toggle}
          onAdd={add}
          onUpdate={update}
          onRemove={remove}
          onRemoveMany={removeMany}
        />
      </Suspense>
    )

  return (
    <div className="app">
      <main className="main">
        {tab === 'today' && (
          <Today
            tasks={tasks}
            events={events}
            onToggle={toggle}
            onNavigate={setTab}
            onAdd={openAdd}
            onOpen={setOpenId}
            onReschedule={reschedule}
          />
        )}
        {tab === 'calendar' && <Calendar events={events} sync={sync} />}
        {tab === 'tasks' && (
          <Tasks
            tasks={tasks}
            onToggle={toggle}
            onAdd={openAdd}
            onOpen={setOpenId}
            onDelete={setDeleteId}
            onClearCompleted={() => setClearing(true)}
            onReschedule={reschedule}
          />
        )}
      </main>
      <TabBar active={tab} onChange={setTab} />
      <UpdateBanner />
      {adding && <AddTaskSheet onAdd={add} onClose={() => setAdding(false)} />}
      {openTask && (
        <TaskDetailSheet
          key={openTask.id}
          task={openTask}
          onSave={update}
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
          message={`“${deleteTask.title}” will be permanently removed. This can't be undone.`}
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
  )
}

export default App
