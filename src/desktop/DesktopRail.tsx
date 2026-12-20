import { SearchIcon, SettingsIcon } from '../components/Icons'
import { SyncStatus } from '../components/SyncStatus'
import { ThemeSelect } from '../components/ThemeSelect'
import { TABS, type Page } from '../components/tabs'
import type { SyncState } from '../lib/events'
import { isApple } from '../lib/platform'
import './rail.css'

function RadarMark() {
  return (
    <svg className="rail-mark" width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
      <rect width="40" height="40" rx="12" fill="#103e33" />
      <g stroke="#84e7b9" fill="none" strokeWidth="1.4">
        <circle cx="20" cy="20" r="13" />
        <circle cx="20" cy="20" r="8" opacity=".65" />
        <circle cx="15" cy="26" r="1.8" fill="currentColor" />
      </g>
      <g className="rail-beam">
        <path d="M20 20L29 10.5" stroke="#84e7b9" strokeWidth="1.4" />
        <path d="M20 20L29 10.5A13 13 0 0 0 17 7Z" fill="#fff" opacity=".28" />
      </g>
      <circle cx="20" cy="20" r="2" fill="#fff" />
    </svg>
  )
}

type Props = {
  onClickCapture: React.MouseEventHandler<HTMLElement>
  tab: Page
  go: (page: Page) => void
  unreadBriefings: boolean
  newResearch: boolean
  sync: SyncState
  onSearch: () => void
  onSettings: () => void
}

export function DesktopRail({
  onClickCapture,
  tab,
  go,
  unreadBriefings,
  newResearch,
  sync,
  onSearch,
  onSettings,
}: Props) {
  return (
    <aside className="dt-side" aria-label="Command Center">
      <RadarMark />
      <button
        type="button"
        className="rail-search"
        onClick={onSearch}
        aria-label="Search"
        aria-keyshortcuts="Meta+k Control+k /"
      >
        <SearchIcon size={18} strokeWidth={1.8} />
        <span className="rail-label">Search · {isApple() ? '⌘K' : 'Ctrl K'}</span>
      </button>
      <nav onClickCapture={onClickCapture} aria-label="Main">
        {TABS.map(({ id, label, Icon }) => {
          const dot = (id === 'briefings' && unreadBriefings) || (id === 'notes' && newResearch)
          return (
            <button
              key={id}
              type="button"
              aria-label={dot ? label + ', new' : label}
              aria-current={id === tab ? 'page' : undefined}
              onClick={() => go(id)}
            >
              <Icon size={21} strokeWidth={id === tab ? 2.2 : 1.75} />
              <span className="rail-label">{label}</span>
              {dot && <span className="rail-dot" />}
            </button>
          )
        })}
      </nav>
      <div className="rail-tools">
        <ThemeSelect />
        <SyncStatus sync={sync} compact />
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
