import type { CSSProperties } from 'react'
import type { Briefing } from '../data/types'
import { briefingMeta, briefingTime, categoryLabel, type BriefingTab } from '../lib/briefings'
import { useNow } from '../lib/now'
import { ChevronRightIcon, NewspaperIcon } from './Icons'

type RowProps = {
  briefing: Briefing
  selected?: boolean
  /** Put the category before the agent (in Latest, where briefings of every kind are mixed). */
  showCategory?: boolean
  onOpen: () => void
}

/** One briefing in a list: unread dot, title, agent and time. */
export function BriefingRow({ briefing: b, selected, showCategory, onOpen }: RowProps) {
  const category = showCategory ? categoryLabel(b.category) : undefined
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
          {category && `${category} · `}
          {b.source} · {briefingTime(b)}
        </span>
      </span>
      {!b.readAt && <span className="sr-only">Unread</span>}
    </button>
  )
}

/** News / Film / Social / Personal switch for the briefings under Latest, with a dot on tabs holding unread ones. */
export function BriefingTabs({
  tabs,
  active,
  onChange,
}: {
  tabs: BriefingTab[]
  active: BriefingTab
  onChange: (id: string) => void
}) {
  return (
    <div
      className="segmented bf-tabs"
      role="group"
      aria-label="Category"
      style={{ '--tabs': tabs.length } as CSSProperties}
    >
      {tabs.map((t) => (
        <button key={t.id} type="button" aria-pressed={t.id === active.id} onClick={() => onChange(t.id)}>
          {t.label}
          {t.unread > 0 && (
            <>
              <span className="bf-tab-dot" aria-hidden="true" />
              <span className="sr-only">, {t.unread} unread</span>
            </>
          )}
        </button>
      ))}
    </div>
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
        <span className="bf-latest-label">
          {unread.length === 1 ? 'New briefing' : `${unread.length} new briefings`}
        </span>
        <span className="bf-title">{b.title}</span>
        <span className="bf-meta">{briefingMeta(b, now)}</span>
      </span>
      <ChevronRightIcon size={20} className="bf-chevron" />
    </button>
  )
}
