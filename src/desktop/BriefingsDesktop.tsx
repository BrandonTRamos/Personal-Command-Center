import { useLayoutEffect, useRef } from 'react'
import { BriefingCover } from '../components/BriefingCover'
import { BriefingFrame } from '../components/BriefingFrame'
import { BriefingRow, BriefingTabs } from '../components/BriefingParts'
import { TrashIcon } from '../components/Icons'
import { ALL, briefingSummary, briefingMeta, groupBriefings, splitBriefings } from '../lib/briefings'
import { previewKey } from '../lib/briefingPreview'
import { useNow } from '../lib/now'
import { useBriefingTab } from '../lib/useBriefingTab'
import type { BriefingsApi } from '../lib/useBriefings'

type Props = {
  api: BriefingsApi
  /** The briefing to show; the newest when null or no longer there. */
  selectedId: string | null
  onSelect: (id: string) => void
  onDelete: (id: string) => void
}

/** The newest opens as the feature. When reading another edition, keep its place in the list and restore the newest row. */
export function BriefingsDesktop({ api, selectedId, onSelect, onDelete }: Props) {
  const now = useNow()
  const { briefings, emptyText, previews } = api
  const { unread, text } = briefingSummary(briefings)
  const { latest, tabs } = splitBriefings(briefings)
  const selected = briefings.find((b) => b.id === selectedId) ?? latest[0]
  const earlier = tabs[0].items
  const [tab, setTab] = useBriefingTab(tabs)
  const featured = selected === latest[0]
  const heading = useRef<HTMLHeadingElement>(null)
  const focusFeature = useRef(false)
  useLayoutEffect(() => {
    // Only the newest row disappears on activation. Leave other rows and outside focus alone.
    if (featured && focusFeature.current && document.activeElement === document.body) heading.current?.focus()
    focusFeature.current = false
  }, [featured])
  const recent = featured ? latest.slice(1) : latest
  const minutes = selected && previews.get(previewKey(selected))?.readMinutes

  return (
    <div className="dt-content bf-desktop">
      <header className="dt-head">
        <div className="bf-intro">
          <h1 className="title">Briefings</h1>
          <div className="muted-13">{text}</div>
        </div>
        {unread > 0 && (
          <div className="dt-actions">
            <button type="button" className="pill" onClick={api.markAllRead}>
              Mark all read
            </button>
          </div>
        )}
      </header>

      {briefings.length === 0 ? (
        <div className="empty">{emptyText}</div>
      ) : (
        <div className="dt-briefings">
          {selected && (
            <section className="card bf-view" data-featured={featured} aria-label={selected.title}>
              <BriefingCover category={selected.category} />
              <header className="bf-view-head">
                <div className="reader-title">
                  <div className="reader-meta">
                    {briefingMeta(selected, now)}
                    {minutes != null && ` · ${minutes} min read`}
                  </div>
                  <h2 ref={heading} tabIndex={-1} className="reader-name">{selected.title}</h2>
                </div>
                <button
                  type="button"
                  className="icon-ghost"
                  aria-label="Delete briefing"
                  title="Delete briefing"
                  onClick={() => onDelete(selected.id)}
                >
                  <TrashIcon size={18} />
                </button>
              </header>
              <BriefingFrame briefing={selected} api={api} />
            </section>
          )}
          <nav className="card bf-side" aria-label="Briefings">
            <h2 className="bf-heading">
              {featured ? 'Earlier briefings' : 'Briefings'} <span>{recent.length + earlier.length}</span>
            </h2>
            {recent.length > 0 && (
              <section aria-label="Latest">
                <h3 className="bf-day">Latest</h3>
                {recent.map((b) => (
                  <BriefingRow
                    key={b.id}
                    briefing={b}
                    showCategory
                    preview={previews.get(previewKey(b))}
                    selected={b.id === selected?.id}
                    onOpen={(event) => {
                      focusFeature.current = b === latest[0] && event.currentTarget.matches(':focus-visible')
                      onSelect(b.id)
                    }}
                  />
                ))}
              </section>
            )}
            {earlier.length > 0 && (
              <section className="bf-side-tabs" aria-label="By category">
                <BriefingTabs tabs={tabs} active={tab} onChange={setTab} />
                {groupBriefings(tab.items, now).map((g) => (
                  <section key={g.label} aria-label={g.label}>
                    <h3 className="bf-day">{g.label}</h3>
                    {g.items.map((b) => (
                      <BriefingRow
                        key={b.id}
                        briefing={b}
                        showCategory={tab.id === ALL.id}
                        preview={previews.get(previewKey(b))}
                        selected={b.id === selected?.id}
                        onOpen={() => onSelect(b.id)}
                      />
                    ))}
                  </section>
                ))}
                {tab.items.length === 0 && (
                  <div className="bf-side-empty">No other {tab.label.toLowerCase()} briefings.</div>
                )}
              </section>
            )}
          </nav>
        </div>
      )}
    </div>
  )
}
