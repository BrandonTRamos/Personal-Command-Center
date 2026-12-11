import { useEffect, useMemo, useState, type ComponentType, type ReactNode } from 'react'
import type { Note, NoteFollowUp, Task } from '../data/types'
import { ChevronRightIcon, NotesIcon, PackageIcon, RefreshIcon, ServerIcon, SettingsIcon, SparkIcon, TrendIcon, WrenchIcon } from '../components/Icons'
import { NavTitle } from '../components/NavTitle'
import { SearchButton } from '../components/SearchButton'
import { toISODate } from '../lib/dates'
import { syncRowLabel, type SyncState } from '../lib/events'
import { houseHubSummary, notesHubSummary, pushRowLabel, type AwsHubSummary, type HubBadge } from '../lib/moreHub'
import { followPushState, pushAvailable, type PushState } from '../lib/push'
import { setThemePref, useThemePref, type ThemePref } from '../lib/theme'
import { useSyncNow } from '../lib/useEvents'
import { useInView } from '../lib/useInView'
import { useMoreCache } from '../lib/useMoreCache'

type Destination = 'notes' | 'house' | 'orders' | 'netWorth' | 'aws'

type Props = {
  /** False while the AWS dashboard covers More: it stays mounted underneath, but checks nothing until shown again. */
  active: boolean
  onNavigate: (page: Destination) => void
  /** Live from App: notes and their follow-ups (already loaded for Today's research pill). */
  notes: Note[]
  followUps: NoteFollowUp[]
  /** Live from App: every task, House's Jobs included. */
  allTasks: Task[]
  onOpenSettings: () => void
  /** Live from App: the calendar sync state, and the minute clock for "Synced 2m ago". */
  sync: SyncState
  now: Date
}

const AWS_STATUS: Record<AwsHubSummary['tone'], string> = {
  ok: 'All good',
  busy: 'Something under way',
  danger: 'Needs attention',
  muted: 'Not checked on this device yet',
}

type TileProps = {
  hub: Exclude<Destination, 'aws'>
  title: string
  subtitle: string
  Icon: ComponentType<{ size?: number }>
  /** The top-right status: a badge, or the Orders tile's status dots. */
  status?: ReactNode
  onClick: () => void
}

function Tile({ hub, title, subtitle, Icon, status, onClick }: TileProps) {
  return (
    <button type="button" className="card more-link more-tile" onClick={onClick}>
      <span className="more-tile-top">
        <span className="more-tile-ico" data-hub={hub}><Icon size={23} /></span>
        {status || <ChevronRightIcon size={17} />}
      </span>
      <strong className="more-tile-title">{title}</strong>
      <span className="more-tile-sub">{subtitle}</span>
    </button>
  )
}

const statusBadge = (badge: HubBadge | null) =>
  badge ? <span className="more-badge" data-tone={badge.tone}>{badge.label}</span> : null

/** Shorter than Settings' System / Light / Dark, so the switch fits the row at 375px (see .scratch/more-and-tabbar-redesign/spec.md). */
const THEMES: { value: ThemePref; label: string; title: string }[] = [
  { value: 'system', label: 'Auto', title: 'Follow this device' },
  { value: 'light', label: 'Light', title: 'Light' },
  { value: 'dark', label: 'Dark', title: 'Dark' },
]

/**
 * This device's push state, checked each time More is shown and followed while it is (the Settings toggle, and
 * Settings' own checks, included). A check still out when the toggle changes is ignored.
 */
function usePushState(active: boolean): PushState | null {
  const [state, setState] = useState<PushState | null>(() => (pushAvailable() ? null : 'unavailable'))
  useEffect(() => {
    if (!active || !pushAvailable()) return
    return followPushState(setState)
  }, [active])
  return state
}

/** Notifications & Settings, Appearance and Calendar sync, under the hub. */
function UtilityCard({ active, onOpenSettings, sync, now }: Pick<Props, 'active' | 'onOpenSettings' | 'sync' | 'now'>) {
  const push = usePushState(active)
  const theme = useThemePref()
  const { syncing, failed, syncNow } = useSyncNow(sync)
  const status = syncRowLabel(sync, now, { syncing, failed })
  return (
    <section className="card more-util" aria-label="Settings">
      <button type="button" className="more-util-row" onClick={onOpenSettings}>
        <span className="more-util-label"><SettingsIcon size={20} />Notifications &amp; Settings</span>
        <span className="more-util-value">
          {pushRowLabel(push)}
          <ChevronRightIcon size={16} />
        </span>
      </button>
      <div className="more-util-row">
        <span className="more-util-label" id="more-appearance"><SparkIcon size={20} />Appearance</span>
        <div className="segmented three more-theme-seg" role="group" aria-labelledby="more-appearance">
          {THEMES.map((o) => (
            <button key={o.value} type="button" title={o.title} aria-pressed={theme === o.value} onClick={() => setThemePref(o.value)}>
              {o.label}
            </button>
          ))}
        </div>
      </div>
      <button type="button" className="more-util-row" disabled={syncing} onClick={() => void syncNow()} aria-label={syncing ? `Calendar sync: ${status.label}` : `Calendar sync: ${status.label}. Sync now`}>
        <span className="more-util-label"><RefreshIcon size={20} />Calendar sync</span>
        <span className="more-sync-status" data-tone={status.tone}>
          <span className="sync-dot" data-tone={status.tone} aria-hidden="true" />
          {status.text}
        </span>
      </button>
    </section>
  )
}

export function More({ active, onNavigate, notes, followUps, allTasks, onOpenSettings, sync, now }: Props) {
  const [titleRef, titleInView] = useInView<HTMLHeadingElement>()
  // Follows the minute clock, so the House tile moves on at midnight.
  const today = toISODate(now)
  const notesHub = useMemo(() => notesHubSummary(notes, followUps), [notes, followUps])
  const house = useMemo(() => houseHubSummary(allTasks, today), [allTasks, today])
  const saved = useMoreCache(active, today)

  return (
    <>
      <NavTitle title="More" shown={!titleInView} />
      <div className="screen stack-20">
        <header className="screen-head">
          <div className="stack-4">
            <h1 ref={titleRef} className="title">More</h1>
            <p className="muted-13">Everything else at a glance</p>
          </div>
          <SearchButton />
        </header>
        <div className="more-body">
          <nav className="more-hub" aria-label="More">
            <div className="more-grid">
              <Tile hub="notes" title="Notes" subtitle={notesHub.subtitle} Icon={NotesIcon} status={statusBadge(notesHub.badge)} onClick={() => onNavigate('notes')} />
              <Tile hub="house" title="House" subtitle={house.subtitle} Icon={WrenchIcon} status={statusBadge(house.badge)} onClick={() => onNavigate('house')} />
              <Tile
                hub="orders"
                title="Orders"
                subtitle={saved.orders.subtitle}
                Icon={PackageIcon}
                status={
                  saved.orders.dots.length > 0 && (
                    <span className="more-order-dots" aria-hidden="true">
                      {saved.orders.dots.map((s) => <span key={s} data-order-status={s} />)}
                    </span>
                  )
                }
                onClick={() => onNavigate('orders')}
              />
              <Tile hub="netWorth" title="Net worth" subtitle={saved.netWorth.subtitle} Icon={TrendIcon} status={statusBadge(saved.netWorth.badge)} onClick={() => onNavigate('netWorth')} />
            </div>
            <button type="button" className="card more-link more-aws" onClick={() => onNavigate('aws')}>
              <span className="more-tile-ico" data-hub="aws"><ServerIcon size={23} /></span>
              <span className="more-aws-text">
                <strong className="more-tile-title">AWS dashboard</strong>
                <span className="more-tile-sub">{saved.aws.subtitle}</span>
              </span>
              <span className="more-aws-dot" data-tone={saved.aws.tone} aria-hidden="true" />
              <span className="sr-only">{AWS_STATUS[saved.aws.tone]}</span>
            </button>
          </nav>
          <UtilityCard active={active} onOpenSettings={onOpenSettings} sync={sync} now={now} />
        </div>
      </div>
    </>
  )
}
