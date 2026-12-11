import type { CSSProperties } from 'react'
import type { Briefing } from '../data/types'
import { briefingMeta, briefingTime, categoryLabel, heroLabels, type BriefingTab } from '../lib/briefings'
import type { BriefingPreview } from '../lib/briefingPreview'
import { useNow } from '../lib/now'
import { ChevronRightIcon, NewspaperIcon, SparkIcon } from './Icons'

type RowProps = {
  briefing: Briefing
  selected?: boolean
  /** Put the category before the agent (where briefings of every kind are mixed). */
  showCategory?: boolean
  /** Opening lines and read time, once its page has loaded; left out until then. */
  preview?: BriefingPreview
  onOpen: () => void
}

/** One briefing in a list: unread dot, title, its opening lines, then category, agent, time and read time. */
export function BriefingRow({ briefing: b, selected, showCategory, preview, onOpen }: RowProps) {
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
        {preview?.deck && <span className="bf-snippet">{preview.deck}</span>}
        <span className="bf-meta">
          {category && `${category} · `}
          <SparkIcon size={11} />
          {b.source} · {briefingTime(b)}
          {preview?.readMinutes != null && ` · ${preview.readMinutes} min`}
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
  const { status, byline } = heroLabels(b, now)
  return (
    <button type="button" className="bf-hero" data-unread={unread} onClick={onOpen}>
      <span className="bf-hero-top">
        <span className="bf-hero-state">
          {unread && <span className="bf-hero-dot" aria-hidden="true" />}
          {status}
        </span>
        {preview?.readMinutes != null && <span className="bf-hero-rt">{preview.readMinutes} min read</span>}
      </span>
      <span className="bf-hero-title">{b.title}</span>
      {preview?.deck && <span className="bf-hero-deck">{preview.deck}</span>}
      <span className="bf-hero-foot">
        <span className="bf-hero-meta">
          <SparkIcon size={12} />
          <span>{byline}</span>
        </span>
        <span className="bf-hero-cta" aria-hidden="true">
          Read →
        </span>
      </span>
    </button>
  )
}

/** Desktop: News / Film / Social / Personal switch for the briefings under Latest, with a dot on tabs holding unread ones. */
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
          <TabLabel tab={t} dot={t.unread > 0} />
        </button>
      ))}
    </div>
  )
}

/**
 * Briefings screen, under the hero card: All / News / Film / Social / Personal pills that scroll sideways, one picked
 * at a time; a dot on the others while they hold unread briefings.
 */
export function BriefingCategoryPills({
  tabs,
  active,
  onChange,
}: {
  tabs: BriefingTab[]
  active: BriefingTab
  onChange: (id: string) => void
}) {
  return (
    <div className="bf-cats" role="group" aria-label="Category">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          className="bf-cat"
          aria-pressed={t.id === active.id}
          onClick={() => onChange(t.id)}
        >
          <TabLabel tab={t} dot={t.id !== active.id && t.unread > 0} />
        </button>
      ))}
    </div>
  )
}

/** A tab's or pill's name, with a dot (and its unread count for screen readers) when `dot`. */
function TabLabel({ tab, dot }: { tab: BriefingTab; dot: boolean }) {
  return (
    <>
      {tab.label}
      {dot && (
        <>
          <span className="bf-tab-dot" aria-hidden="true" />
          <span className="sr-only">, {tab.unread} unread</span>
        </>
      )}
    </>
  )
}

/** Today screen: the newest unread briefing, if there is one. */
export function LatestBriefing({ briefings, onOpen }: { briefings: Briefing[]; onOpen: (id: string) => void }) {
  const now = useNow()
  const unread = briefings.filter((b) => !b.readAt)
  if (unread.length === 0) return null
  const b = unread[0]
  return (
    <section className="card today-edition" aria-label="Briefings">
      <h2>Briefings</h2>
      <button type="button" className="bf-latest" onClick={() => onOpen(b.id)}>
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
    </section>
  )
}
