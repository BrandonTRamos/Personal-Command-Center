import { BriefingFrame } from '../components/BriefingFrame'
import { BriefingRow, BriefingTabs } from '../components/BriefingParts'
import { TrashIcon } from '../components/Icons'
import { briefingMeta, groupBriefings, KEEP_DAYS, previewKey, splitBriefings } from '../lib/briefings'
import { useNow } from '../lib/now'
import { useBriefingPreviews } from '../lib/useBriefingPreviews'
import { useBriefingTab } from '../lib/useBriefingTab'
import type { BriefingsApi } from '../lib/useBriefings'

type Props = {
  api: BriefingsApi
  /** The briefing to show; the newest when null or no longer there. */
  selectedId: string | null
  onSelect: (id: string) => void
  onDelete: (id: string) => void
}

/** The kept briefings on the left (newest few, then the rest by category), the selected one on the right. */
export function BriefingsDesktop({ api, selectedId, onSelect, onDelete }: Props) {
  const now = useNow()
  const { briefings, emptyText } = api
  const unread = briefings.filter((b) => !b.readAt).length
  const previews = useBriefingPreviews(briefings, api.load)
  const selected = briefings.find((b) => b.id === selectedId) ?? briefings[0]
  const { latest, tabs } = splitBriefings(briefings)
  const [tab, setTab] = useBriefingTab(tabs)
  const older = tabs.some((t) => t.items.length > 0)

  return (
    <div className="dt-content">
      <header className="dt-head">
        <div className="stack-6">
          <div className="eyebrow-date">
            {unread ? `${unread} unread · ` : ''}Kept for {KEEP_DAYS} days
          </div>
          <h1 className="title">Briefings</h1>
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
          <nav className="card bf-side" aria-label="Briefings">
            <section aria-label="Latest">
              <h2 className="tb-group">Latest</h2>
              {latest.map((b) => (
                <BriefingRow
                  key={b.id}
                  briefing={b}
                  showCategory
                  preview={previews.get(previewKey(b))}
                  selected={b.id === selected?.id}
                  onOpen={() => onSelect(b.id)}
                />
              ))}
            </section>
            {older && (
              <section className="bf-side-tabs" aria-label="By category">
                <BriefingTabs tabs={tabs} active={tab} onChange={setTab} />
                {groupBriefings(tab.items, now).map((g) => (
                  <section key={g.label} aria-label={g.label}>
                    <h2 className="tb-group">{g.label}</h2>
                    {g.items.map((b) => (
                      <BriefingRow
                        key={b.id}
                        briefing={b}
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

          {selected && (
            <section className="card bf-view" aria-label={selected.title}>
              <header className="bf-view-head">
                <div className="reader-title">
                  <div className="reader-name">{selected.title}</div>
                  <div className="reader-meta">{briefingMeta(selected, now)}</div>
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
        </div>
      )}
    </div>
  )
}
