import { useMemo } from 'react'
import { SearchIcon, SettingsIcon } from '../components/Icons'
import { SyncStatus } from '../components/SyncStatus'
import { TABS, type Page } from '../components/tabs'
import type { Briefing, Task } from '../data/types'
import type { SyncState } from '../lib/events'
import type { NewResearch } from '../lib/notes'
import { isApple } from '../lib/platform'
import { railCounts, type RailCounts } from '../lib/railCounts'
import { useSavedCopies } from './useSavedCopies'
import './rail.css'

// The beam is its own <svg>, so the browser turns a finished picture instead of redrawing the mark every frame.
function RadarMark() {
  return (
    <span className="rail-mark" aria-hidden="true">
      <svg width="40" height="40" viewBox="0 0 40 40">
        <rect width="40" height="40" rx="12" fill="var(--mark-tile)" />
        <g stroke="var(--mark-line)" fill="none" strokeWidth="1.4">
          <circle cx="20" cy="20" r="13" />
          <circle cx="20" cy="20" r="8" opacity=".65" />
          <circle cx="15" cy="26" r="1.8" fill="currentColor" />
        </g>
      </svg>
      <svg className="rail-beam" width="40" height="40" viewBox="0 0 40 40">
        <path d="M20 20L29 10.5" stroke="var(--mark-line)" strokeWidth="1.4" />
        <path d="M20 20L29 10.5A13 13 0 0 0 17 7Z" fill="var(--mark-beam)" opacity=".28" />
      </svg>
      <svg width="40" height="40" viewBox="0 0 40 40">
        <circle cx="20" cy="20" r="2" fill="var(--mark-beam)" />
      </svg>
    </span>
  )
}

type Props = {
  onClickCapture: React.MouseEventHandler<HTMLElement>
  tab: Page
  go: (page: Page) => void
  tasks: Task[]
  briefings: Briefing[]
  research: NewResearch[]
  now: Date
  sync: SyncState
  onSearch: () => void
  onSettings: () => void
}

export function DesktopRail({
  onClickCapture,
  tab,
  go,
  tasks,
  briefings,
  research,
  now,
  sync,
  onSearch,
  onSettings,
}: Props) {
  const saved = useSavedCopies(now)
  const counts: Partial<Record<Page, RailCounts[keyof RailCounts]>> = useMemo(
    () => railCounts({ tasks, briefings, research, ...saved }, now),
    [tasks, briefings, research, saved, now],
  )
  return (
    <aside className="dt-side" aria-label="Command Center">
      <div className="rail-brand">
        <RadarMark />
        <span className="rail-wide" aria-hidden="true">
          Command
        </span>
      </div>
      <button
        type="button"
        className="rail-search"
        onClick={onSearch}
        aria-label="Search"
        aria-keyshortcuts="Meta+k Control+k /"
      >
        <SearchIcon size={18} strokeWidth={1.8} />
        <span className="rail-label">
          Search<span className="rail-narrow"> · {isApple() ? '⌘K' : 'Ctrl K'}</span>
        </span>
        <kbd className="rail-wide">/</kbd>
      </button>
      <nav onClickCapture={onClickCapture} aria-label="Main">
        {TABS.map(({ id, label, Icon }) => {
          const count = counts[id]
          return (
            <button
              key={id}
              type="button"
              aria-label={count ? `${label}, ${count.spoken}` : label}
              aria-current={id === tab ? 'page' : undefined}
              onClick={() => go(id)}
            >
              <Icon size={21} strokeWidth={id === tab ? 2.2 : 1.75} />
              <span className="rail-label">{label}</span>
              {count && (
                <span className="rail-count" data-tone={count.tone}>
                  {count.text}
                </span>
              )}
            </button>
          )
        })}
      </nav>
      <div className="rail-tools">
        <SyncStatus sync={sync} />
        <button type="button" onClick={onSettings} aria-label="Settings">
          <SettingsIcon size={19} strokeWidth={1.8} />
          <span className="rail-label">Settings</span>
        </button>
      </div>
      <div className="rail-profile">
        <span aria-hidden="true">BR</span>
        <span className="sr-only">Brandon</span>
      </div>
    </aside>
  )
}
