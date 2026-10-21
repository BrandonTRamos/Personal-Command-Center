import { useState } from 'react'
import './desktop.css'
import { AddTaskSheet } from '../components/AddTaskSheet'
import { TaskDetailSheet } from '../components/TaskDetailSheet'
import { SparkIcon } from '../components/Icons'
import { TABS, type Tab } from '../components/tabs'
import type { CalendarEvent, NewTask, Task, TaskPatch } from '../data/types'
import { syncLabel, type SyncState } from '../lib/events'
import { useNow } from '../lib/now'
import { CalendarDesktop } from './CalendarDesktop'
import { TasksDesktop } from './TasksDesktop'
import { TodayDesktop } from './TodayDesktop'

type Props = {
  tab: Tab
  onTab: (tab: Tab) => void
  tasks: Task[]
  events: CalendarEvent[]
  sync: SyncState
  onToggle: (id: string) => void
  onAdd: (task: NewTask) => void
  onUpdate: (id: string, patch: TaskPatch) => void
}

export function DesktopApp({ tab, onTab, tasks, events, sync, onToggle, onAdd, onUpdate }: Props) {
  const now = useNow()
  const status = syncLabel(sync, now)
  const [adding, setAdding] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const openTask = tasks.find((t) => t.id === openId)

  return (
    <div className="dt-app">
      <aside className="dt-side">
        <div className="dt-brand">
          <span className="dt-logo">
            <SparkIcon size={16} />
          </span>
          <span className="dt-brand-name">Command Center</span>
        </div>
        <nav className="dt-nav" aria-label="Main">
          {TABS.map(({ id, label, Icon }) => (
            <button key={id} type="button" aria-current={id === tab ? 'page' : undefined} onClick={() => onTab(id)}>
              <Icon size={20} strokeWidth={1.8} />
              {label}
            </button>
          ))}
        </nav>
        <div className="dt-side-foot">
          <div className="sync">
            <span className="sync-dot" data-tone={status.tone} aria-hidden="true" />
            <span>{status.text}</span>
          </div>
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
            tasks={tasks}
            events={events}
            onToggle={onToggle}
            onNavigate={onTab}
            onAdd={() => setAdding(true)}
            onOpen={setOpenId}
          />
        )}
        {tab === 'calendar' && <CalendarDesktop events={events} />}
        {tab === 'tasks' && <TasksDesktop tasks={tasks} onToggle={onToggle} onAdd={onAdd} onOpen={setOpenId} />}
      </main>

      {adding && <AddTaskSheet onAdd={onAdd} onClose={() => setAdding(false)} />}
      {openTask && (
        <TaskDetailSheet key={openTask.id} task={openTask} onSave={onUpdate} onClose={() => setOpenId(null)} />
      )}
    </div>
  )
}
