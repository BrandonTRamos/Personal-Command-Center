import type { CSSProperties } from 'react'
import type { Briefing } from '../data/types'
import {
  briefingMeta,
  briefingTime,
  categoryLabel,
  dayLabel,
  type BriefingPreview,
  type BriefingTab,
} from '../lib/briefings'
import { useNow } from '../lib/now'
import { ChevronRightIcon, NewspaperIcon, SparkIcon } from './Icons'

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

/**
 * Briefings screen: the briefing it leads with (`featuredBriefing`) on the brief's dark card, with its category, read
 * time and opening lines once its page has loaded.
 */
export function BriefingHero({
  briefing: b,
  preview,
  onOpen,
}: {
  briefing: Briefing
  preview?: BriefingPreview
  onOpen: () => void
}) {
  const now = useNow()
  const unread = !b.readAt
  const category = categoryLabel(b.category)
  const state = unread ? 'Unread' : 'Latest'
  return (
    <button type="button" className="bf-hero" data-unread={unread} onClick={onOpen}>
      <span className="bf-hero-top">
        <span className="bf-hero-state">
          {unread && <span className="bf-hero-dot" aria-hidden="true" />}
          {category ? `${state} · ${category}` : state}
        </span>
        {preview?.readMinutes != null && <span className="bf-hero-rt">{preview.readMinutes} min read</span>}
      </span>
      <span className="bf-hero-title">{b.title}</span>
      {preview?.deck && <span className="bf-hero-deck">{preview.deck}</span>}
      <span className="bf-hero-foot">
        <span className="bf-hero-meta">
          <SparkIcon size={12} />
          <span>
            {b.source} · {dayLabel(new Date(b.publishedAt), now)}, {briefingTime(b)}
          </span>
        </span>
        <span className="bf-hero-cta" aria-hidden="true">
          Read →
        </span>
      </span>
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
