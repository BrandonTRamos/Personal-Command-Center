import type { CSSProperties } from 'react'
import { PlusIcon } from '../components/Icons'
import { Logo } from '../components/Logo'
import { ThemeSelect } from '../components/ThemeSelect'
import type { Tab } from '../components/TabBar'
import type { CalendarEvent, Task } from '../data/types'
import { CALENDAR_COLORS } from '../lib/calendars'
import { useNow } from '../lib/now'
import { greeting, headerDate, toISODate } from '../lib/dates'
import { BriefCheck, BriefUndo } from '../components/BriefParts'
import { PriorityTag } from '../components/PriorityTag'
import { groupOf, sortTasks } from '../lib/tasks'
import { useSummaries } from '../lib/useSummaries'

type Props = {
  tasks: Task[]
  events: CalendarEvent[]
  onToggle: (id: string) => void
  onNavigate: (tab: Tab) => void
  onAdd: () => void
  onOpen: (id: string) => void
}

export function Today({ tasks, events: allEvents, onToggle, onNavigate, onAdd, onOpen }: Props) {
  const now = useNow()
  const today = toISODate(now)
  const { brief, cleared, complete, undo } = useSummaries(now)
  const minutesNow = now.getHours() * 60 + now.getMinutes()
  // All-day events, then anything that hasn't ended yet (an event stays until its end time).
  const events = allEvents
    .filter((e) => e.date === today && (e.allDay || e.end > minutesNow))
    .sort((a, b) => a.start - b.start)
    .slice(0, 3)
  // Open tasks due today. Tasks done today stay (struck through) so ticking one doesn't make it vanish.
  const list = tasks.filter((t) => {
    const g = groupOf(t, now)
    if (g !== 'Today') return false
    return !t.done || t.doneAt === today
  })

  return (
    <div className="screen stack-22">
      <header className="stack-4">
        <div className="screen-top">
          <div className="eyebrow-date">{headerDate(now)}</div>
          <ThemeSelect />
        </div>
        <h1 className="title">
          {greeting(now)}, Brandon
        </h1>
      </header>

      <section className="brief" aria-label="Your brief">
        <div className="brief-head">
          <Logo size={32} className="brief-logo" />
          <h2>
            Your brief ·{' '}
            {brief.length === 0
              ? 'all clear'
              : `${brief.length} ${brief.length === 1 ? 'thing needs' : 'things need'} you`}
          </h2>
        </div>
        <ul className="brief-list">
          {brief.map((b) => (
            <li key={b.id}>
              <BriefCheck text={b.text} onDone={() => complete(b.id)} />
              <span>{b.text}</span>
            </li>
          ))}
        </ul>
        <BriefUndo cleared={cleared} onUndo={undo} />
      </section>

      <section className="stack-10">
        <div className="section-head">
          <h2>Today</h2>
          <button type="button" className="link" onClick={() => onNavigate('calendar')}>
            Calendar
          </button>
        </div>
        {events.length ? (
          <div className="event-chips">
            {events.map((e) => (
              <div
                key={e.id}
                className="card event-chip"
                style={{ '--c': CALENDAR_COLORS[e.calendar] } as CSSProperties}
              >
                <div className="event-chip-time">{e.time.split(' – ')[0]}</div>
                <div className="event-chip-title">{e.title}</div>
                <div className="tag">{e.calendar}</div>
              </div>
            ))}
          </div>
        ) : (
          <div className="empty">Nothing else scheduled today.</div>
        )}
      </section>

      <section className="stack-6">
        <div className="section-head">
          <h2>Tasks</h2>
          <div className="section-actions">
            <button type="button" className="link" onClick={() => onNavigate('tasks')}>
              Upcoming
            </button>
            <button type="button" className="icon-btn outline" aria-label="Add task" onClick={onAdd}>
              <PlusIcon />
            </button>
          </div>
        </div>
        {list.length ? (
          <div className="card list">
            {sortTasks(list).map((t) => (
              <div key={t.id} className="row row-compact">
                <label className="check">
                  <input
                    type="checkbox"
                    aria-label={`Complete ${t.title}`}
                    checked={t.done}
                    onChange={() => onToggle(t.id)}
                  />
                </label>
                <button type="button" className="row-open" onClick={() => onOpen(t.id)}>
                  <span className={t.done ? 'done-text' : undefined}>{t.title}</span>
                </button>
                <PriorityTag task={t} />
              </div>
            ))}
          </div>
        ) : (
          <div className="empty">All clear for today.</div>
        )}
      </section>
    </div>
  )
}
