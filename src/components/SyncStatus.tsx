import { syncNowLabel, type SyncState } from '../lib/events'
import { useNow } from '../lib/now'
import { useSyncNow } from '../lib/useEvents'
import { RefreshIcon } from './Icons'

type Props = {
  sync: SyncState
  /** Icon-only button (desktop sidebar). */
  compact?: boolean
}

/** The calendar sync status line ("Synced with Google and Outlook · 2 min ago") with a Sync now button. */
export function SyncStatus({ sync, compact = false }: Props) {
  const now = useNow()
  const { syncing, failed, syncNow } = useSyncNow(sync)
  const status = syncNowLabel(sync, now, { syncing, failed })
  return (
    <div className="sync-row">
      <div className="sync" role="status">
        <span className="sync-dot" data-tone={status.tone} aria-hidden="true" />
        <span id="calendar-sync-status" className={compact ? 'rail-label' : undefined}>
          {compact && 'Sync calendars now · '}
          {status.text}
        </span>
      </div>
      <button
        type="button"
        className="sync-now"
        data-compact={compact || undefined}
        data-syncing={syncing || undefined}
        disabled={syncing}
        onClick={() => void syncNow()}
        aria-label="Sync calendars now"
        aria-describedby="calendar-sync-status"
        title={compact ? undefined : 'Sync calendars now'}
      >
        <span className="sync-now-pill">
          <RefreshIcon size={compact ? 20 : 14} strokeWidth={2.2} />
          {!compact && <span>{syncing ? 'Syncing' : 'Sync now'}</span>}
        </span>
      </button>
    </div>
  )
}
