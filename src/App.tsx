import { useState } from 'react'
import { AddTaskSheet } from './components/AddTaskSheet'
import { ConfirmDeleteSheet } from './components/ConfirmDeleteSheet'
import { TaskDetailSheet } from './components/TaskDetailSheet'
import { TabBar, type Tab } from './components/TabBar'
import { DesktopApp } from './desktop/DesktopApp'
import { useCalendarSync, useEvents } from './lib/useEvents'
import { useIsDesktop } from './lib/useIsDesktop'
import { useTasks } from './lib/useTasks'
import { Calendar } from './screens/Calendar'
import { Tasks } from './screens/Tasks'
import { Today } from './screens/Today'

function App() {
  const [tab, setTab] = useState<Tab>('today')
  const [adding, setAdding] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const { tasks, toggle, add, update, remove } = useTasks()
  const events = useEvents()
  const sync = useCalendarSync()
  const desktop = useIsDesktop()
  const openAdd = () => setAdding(true)
  const openTask = tasks.find((t) => t.id === openId)
  const deleteTask = tasks.find((t) => t.id === deleteId)

  if (desktop)
    return (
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
      />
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
          />
        )}
        {tab === 'calendar' && <Calendar events={events} sync={sync} />}
        {tab === 'tasks' && (
          <Tasks tasks={tasks} onToggle={toggle} onAdd={openAdd} onOpen={setOpenId} onDelete={setDeleteId} />
        )}
      </main>
      <TabBar active={tab} onChange={setTab} />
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
          task={deleteTask}
          onConfirm={() => {
            remove(deleteTask.id)
            setDeleteId(null)
          }}
          onClose={() => setDeleteId(null)}
        />
      )}
    </div>
  )
}

export default App
