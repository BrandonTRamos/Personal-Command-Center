import { BriefingCategoryPills, BriefingHero, BriefingRow } from '../components/BriefingParts'
import { NavTitle } from '../components/NavTitle'
import { ALL, briefingCategoryTabs, featuredBriefing, groupBriefings, KEEP_DAYS } from '../lib/briefings'
import { previewKey } from '../lib/briefingPreview'
import { useBriefingTab } from '../lib/useBriefingTab'
import { useNow } from '../lib/now'
import { useInView } from '../lib/useInView'
import type { BriefingsApi } from '../lib/useBriefings'
import { SearchButton } from '../components/SearchButton'

type Props = {
  api: BriefingsApi
  onOpen: (id: string) => void
}

/** The briefing to read first on a card of its own, then the rest under All / category pills, by day. */
export function Briefings({ api, onOpen }: Props) {
  const now = useNow()
  const [titleRef, titleInView] = useInView<HTMLHeadingElement>()
  const { briefings, emptyText, previews } = api
  const unread = briefings.filter((b) => !b.readAt).length
  const hero = featuredBriefing(briefings)
  const tabs = briefingCategoryTabs(briefings, hero?.id)
  const [tab, setPicked] = useBriefingTab(tabs)
  const groups = groupBriefings(tab.items, now)

  return (
    <div className="screen bf-library">
      <NavTitle title="Briefings" shown={!titleInView} />
      <header className="screen-head">
        <h1 ref={titleRef} className="title">
          Briefings
        </h1>
        <div className="muted-13">
          {briefings.length} {briefings.length === 1 ? 'edition' : 'editions'} · {unread ? `${unread} unread · ` : ''}
          Kept for {KEEP_DAYS} days
        </div>
        <div className="screen-top-actions">
          {unread > 0 && (
            <button type="button" className="bf-mark-all" onClick={api.markAllRead}>
              Mark all read
            </button>
          )}
          <SearchButton />
        </div>
      </header>

      {hero && <BriefingHero briefing={hero} preview={previews.get(previewKey(hero))} onOpen={() => onOpen(hero.id)} />}

      {/* With only one briefing the hero shows it all. */}
      {briefings.length > 1 && (
        <section className="bf-feed" aria-label="By category">
          <BriefingCategoryPills tabs={tabs} active={tab} onChange={setPicked} />
          <div className="card bf-list">
            <div className="bf-list-head">
              <h2 className="bf-heading">
                {tab.id === ALL.id ? 'Earlier briefings' : tab.label} <span>{tab.items.length}</span>
              </h2>
              {groups.length > 0 && <h3 className="bf-day">{groups[0].label}</h3>}
            </div>
            {groups.map((g, index) => (
              <section key={g.label} aria-label={g.label}>
                {index > 0 && <h3 className="bf-day">{g.label}</h3>}
                {g.items.map((b) => (
                  <BriefingRow
                    key={b.id}
                    briefing={b}
                    showCategory={tab.id === ALL.id}
                    preview={previews.get(previewKey(b))}
                    onOpen={() => onOpen(b.id)}
                  />
                ))}
              </section>
            ))}
            {tab.items.length === 0 && <div className="bf-side-empty">No {tab.label.toLowerCase()} briefings yet.</div>}
          </div>
        </section>
      )}

      {briefings.length === 0 && <div className="empty">{emptyText}</div>}
    </div>
  )
}
