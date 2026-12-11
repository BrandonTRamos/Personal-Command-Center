import type { CSSProperties, MouseEventHandler } from 'react'
import type { Briefing } from '../data/types'
import { briefingMeta, briefingTime, categoryLabel, heroLabels, type BriefingTab } from '../lib/briefings'
import type { BriefingPreview } from '../lib/briefingPreview'
import { useNow } from '../lib/now'
import { BriefingCover } from './BriefingCover'
import { ChevronRightIcon, NewspaperIcon } from './Icons'

type RowProps = {
  briefing: Briefing
  selected?: boolean
  /** Put the category before the agent (where briefings of every kind are mixed). */
  showCategory?: boolean
  /** Opening lines and read time, once its page has loaded; left out until then. */
  preview?: BriefingPreview
  onOpen: MouseEventHandler<HTMLButtonElement>
}

/** One illustrated row, with category, agent, time, read time, unread dot, title and opening lines. */
export function BriefingRow({ briefing: b, selected, showCategory, preview, onOpen }: RowProps) {
  const category = showCategory ? categoryLabel(b.category) : undefined
  return (
    <button
      type="button"
      className="bf-row"
      aria-current={selected ? 'true' : undefined}
      onClick={onOpen}
    >
      <BriefingCover category={b.category} />
      <span className="bf-text">
        <span className="bf-meta">
          {category && `${category} · `}
          {b.source} · {briefingTime(b)}
          {preview?.readMinutes != null && ` · ${preview.readMinutes} min`}
          {!b.readAt && <span className="bf-dot" aria-hidden="true" />}
        </span>
        <span className="bf-title">{b.title}</span>
        {preview?.deck && <span className="bf-snippet">{preview.deck}</span>}
      </span>
      <ChevronRightIcon size={16} className="bf-chevron" />
      {!b.readAt && <span className="sr-only">Unread</span>}
    </button>
  )
}

/**
 * Briefings screen: the briefing it leads with (`featuredBriefing`) on its illustrated cover, with its category, read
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
  const { status, byline } = heroLabels(b, now)
  return (
    <button type="button" className="card bf-hero" onClick={onOpen}>
      <BriefingCover category={b.category} />
      <span className="bf-hero-info">
        <span className="bf-meta">
          <span className="sr-only">{status}</span>
          {category && <span aria-hidden="true">{category} · </span>}
          {byline}
          {preview?.readMinutes != null && ` · ${preview.readMinutes} min read`}
          {unread && <span className="bf-dot" aria-hidden="true" />}
        </span>
        <span className="bf-hero-title">{b.title}</span>
        {preview?.deck && <span className="bf-hero-deck">{preview.deck}</span>}
        <span className="bf-hero-cta">
          Read briefing <span aria-hidden="true">→</span>
        </span>
      </span>
    </button>
  )
}

/** Desktop: All / News / Film / Social / Personal switch for the briefings under Latest, with a dot on tabs holding unread ones. */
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
        {categoryLabel(b.category) ? (
          <BriefingCover category={b.category} />
        ) : (
          <span className="bf-latest-icon" aria-hidden="true">
            <NewspaperIcon size={20} />
          </span>
        )}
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
