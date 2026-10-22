import type { Briefing } from '../data/types'
import { briefingMeta, briefingTime } from '../lib/briefings'
import { useNow } from '../lib/now'
import { ChevronRightIcon, NewspaperIcon } from './Icons'

/** One briefing in a list: unread dot, title, agent and time. */
export function BriefingRow({ briefing: b, selected, onOpen }: { briefing: Briefing; selected?: boolean; onOpen: () => void }) {
  return (
    <button
      type="button"
      className="bf-row"
      data-unread={!b.readAt}
      aria-current={selected ? 'true' : undefined}
      onClick={onOpen}
    >
      <span className="bf-dot" aria-hidden="true" />
      <span className="bf-text">
        <span className="bf-title">{b.title}</span>
        <span className="bf-meta">
          {b.source} · {briefingTime(b)}
        </span>
      </span>
      {!b.readAt && <span className="sr-only">Unread</span>}
    </button>
  )
}

/** Today screen: the newest unread briefing, if there is one. */
export function LatestBriefing({ briefings, onOpen }: { briefings: Briefing[]; onOpen: (id: string) => void }) {
  const now = useNow()
  const unread = briefings.filter((b) => !b.readAt)
  if (unread.length === 0) return null
  const b = unread[0]
  return (
    <button type="button" className="card bf-latest" onClick={() => onOpen(b.id)}>
      <span className="bf-latest-icon" aria-hidden="true">
        <NewspaperIcon size={20} />
      </span>
      <span className="bf-text">
        <span className="bf-latest-label">{unread.length === 1 ? 'New briefing' : `${unread.length} new briefings`}</span>
        <span className="bf-title">{b.title}</span>
        <span className="bf-meta">{briefingMeta(b, now)}</span>
      </span>
      <ChevronRightIcon size={20} className="bf-chevron" />
    </button>
  )
}
