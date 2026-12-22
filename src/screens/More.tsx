import { ViewSwitch } from '../components/ViewSwitch'
import { useEffect, useMemo, useState, type ComponentType } from 'react'
import type { Note, NoteFollowUp, Task } from '../data/types'
import {
  ChevronRightIcon,
  NotesIcon,
  PackageIcon,
  RefreshIcon,
  ServerIcon,
  SettingsIcon,
  SparkIcon,
  TrendIcon,
  WrenchIcon,
} from '../components/Icons'
import { PhoneHeader } from '../components/PhoneHeader'
import { SearchButton } from '../components/SearchButton'
import { toISODate } from '../lib/dates'
import { syncRowLabel, type SyncState } from '../lib/events'
import { houseHubSummary, notesHubSummary, pushRowLabel, type HubSummary } from '../lib/moreHub'
import { followPushState, pushAvailable, type PushState } from '../lib/push'
import { setThemePref, useThemePref, type ThemePref } from '../lib/theme'
import { useSyncNow } from '../lib/useEvents'
import { useMoreCache } from '../lib/useMoreCache'

type Destination = 'notes' | 'house' | 'orders' | 'netWorth' | 'aws'
type Props = {
  active: boolean
  onNavigate: (page: Destination) => void
  notes: Note[]
  followUps: NoteFollowUp[]
  allTasks: Task[]
  onOpenSettings: () => void
  sync: SyncState
  now: Date
}

type RowProps = {
  title: string
  summary: HubSummary
  Icon: ComponentType<{ size?: number }>
  onClick: () => void
}

function Row({ title, summary: { description, status }, Icon, onClick }: RowProps) {
  return (
    <button type="button" className="more-link" onClick={onClick}>
      <Icon size={24} />
      <span className="more-link-text">
        <strong>{title}</strong>
        <span>{description}</span>
      </span>
      {status && (
        <span className="more-status" data-tone={status.tone}>
          {status.words}
        </span>
      )}
      <ChevronRightIcon size={18} />
    </button>
  )
}

// Shorter than Settings' System / Light / Dark so the switch fits the row at 375px.
const THEMES: { value: ThemePref; label: string; title: string }[] = [
  { value: 'system', label: 'Auto', title: 'Follow this device' },
  { value: 'light', label: 'Light', title: 'Light' },
  { value: 'dark', label: 'Dark', title: 'Dark' },
]

function usePushState(active: boolean): PushState | null {
  const [state, setState] = useState<PushState | null>(() => (pushAvailable() ? null : 'unavailable'))
  useEffect(() => {
    if (!active || !pushAvailable()) return
    return followPushState(setState)
  }, [active])
  return state
}

function UtilityCard({ active, onOpenSettings, sync, now }: Pick<Props, 'active' | 'onOpenSettings' | 'sync' | 'now'>) {
  const push = usePushState(active)
  const theme = useThemePref()
  const { syncing, failed, syncNow } = useSyncNow(sync)
  const status = syncRowLabel(sync, now, { syncing, failed })
  return (
    <section className="card more-util" aria-label="Settings">
      <button type="button" className="more-util-row" onClick={onOpenSettings}>
        <span className="more-util-label">
          <SettingsIcon size={22} />
          Notifications &amp; Settings
        </span>
        <span className="more-util-value">
          {pushRowLabel(push)}
          <ChevronRightIcon size={16} />
        </span>
      </button>
      <div className="more-util-row">
        <span className="more-util-label" id="more-appearance">
          <SparkIcon size={22} />
          Appearance
        </span>
        <ViewSwitch
          labelledBy="more-appearance"
          className="more-theme"
          options={THEMES}
          value={theme}
          onChange={setThemePref}
        />
      </div>
      <button
        type="button"
        className="more-util-row"
        disabled={syncing}
        onClick={() => void syncNow()}
        aria-label={syncing ? `Calendar sync: ${status.label}` : `Calendar sync: ${status.label}. Sync now`}
      >
        <span className="more-util-label">
          <RefreshIcon size={22} />
          Calendar sync
        </span>
        <span className="more-sync-status" data-tone={status.tone}>
          <span className="sync-dot" data-tone={status.tone} aria-hidden="true" />
          {status.text}
        </span>
      </button>
    </section>
  )
}

export function More({ active, onNavigate, notes, followUps, allTasks, onOpenSettings, sync, now }: Props) {
  const today = toISODate(now)
  const notesHub = useMemo(() => notesHubSummary(notes, followUps), [notes, followUps])
  const house = useMemo(() => houseHubSummary(allTasks, today), [allTasks, today])
  const saved = useMoreCache(active, today)

  return (
    <>
      <div className="screen stack-20">
        <PhoneHeader title="More" summary="Everything else at a glance">
          <SearchButton />
        </PhoneHeader>
        <div className="more-body">
          <nav className="card more-hub" aria-label="More">
            <Row title="Notes" summary={notesHub} Icon={NotesIcon} onClick={() => onNavigate('notes')} />
            <Row title="House" summary={house} Icon={WrenchIcon} onClick={() => onNavigate('house')} />
            <Row title="Orders" summary={saved.orders} Icon={PackageIcon} onClick={() => onNavigate('orders')} />
            <Row title="Net worth" summary={saved.netWorth} Icon={TrendIcon} onClick={() => onNavigate('netWorth')} />
            <Row title="AWS" summary={saved.aws} Icon={ServerIcon} onClick={() => onNavigate('aws')} />
          </nav>
          <UtilityCard active={active} onOpenSettings={onOpenSettings} sync={sync} now={now} />
        </div>
      </div>
    </>
  )
}
