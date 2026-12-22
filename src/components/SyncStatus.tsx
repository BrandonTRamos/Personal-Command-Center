import { syncRowLabel, type SyncState } from '../lib/events'
import { useNow } from '../lib/now'
import { useSyncNow } from '../lib/useEvents'
import { RefreshIcon } from './Icons'

/** The desktop rail's calendar sync button: a short status in the wide rail, and the full one on hover or focus. */
export function SyncStatus({ sync }: { sync: SyncState }) {
  const now = useNow()
  const { syncing, failed, syncNow } = useSyncNow(sync)
  const status = syncRowLabel(sync, now, { syncing, failed })
  return (
    <div className="sync-row">
      <div className="sync" role="status">
        <span className="sync-dot" data-tone={status.tone} aria-hidden="true" />
        <span id="calendar-sync-status" className="rail-label">
          {'Sync calendars now · '}
          {status.label}
        </span>
      </div>
      <button
        type="button"
        className="sync-now"
        data-syncing={syncing || undefined}
        disabled={syncing}
        onClick={() => void syncNow()}
        aria-label="Sync calendars now"
        aria-describedby="calendar-sync-status"
      >
        <RefreshIcon size={20} strokeWidth={2.2} />
        <span className="rail-wide" data-tone={status.tone} aria-hidden="true">
          {status.text}
        </span>
      </button>
    </div>
  )
}
