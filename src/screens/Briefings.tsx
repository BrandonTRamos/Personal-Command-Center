import { BriefingHero, BriefingRow, BriefingTabs } from '../components/BriefingParts'
import { NavTitle } from '../components/NavTitle'
import { featuredBriefing, groupBriefings, KEEP_DAYS, previewKey, splitBriefings } from '../lib/briefings'
import { useBriefingPreviews } from '../lib/useBriefingPreviews'
import { useNow } from '../lib/now'
import { useBriefingTab } from '../lib/useBriefingTab'
import { useInView } from '../lib/useInView'
import type { BriefingsApi } from '../lib/useBriefings'
import { SearchButton } from '../components/SearchButton'

type Props = {
  api: BriefingsApi
  onOpen: (id: string) => void
}

/** The briefing to read first on a card of its own, then the next few, then the older ones under a tab per category, by day. */
export function Briefings({ api, onOpen }: Props) {
  const now = useNow()
  const [titleRef, titleInView] = useInView<HTMLHeadingElement>()
  const { briefings, emptyText } = api
  const unread = briefings.filter((b) => !b.readAt).length
  const previews = useBriefingPreviews(briefings, api.load)
  const hero = featuredBriefing(briefings)
  const { latest, tabs } = splitBriefings(briefings.filter((b) => b.id !== hero?.id))
  const [tab, setTab] = useBriefingTab(tabs)
  const older = tabs.some((t) => t.items.length > 0)

  return (
    <div className="screen stack-20">
      <NavTitle title="Briefings" shown={!titleInView} />
      <header className="screen-head">
        <div className="stack-4">
          <h1 ref={titleRef} className="title">
            Briefings
          </h1>
          <div className="muted-13">
            {unread ? `${unread} unread · ` : ''}Kept for {KEEP_DAYS} days
          </div>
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

      {latest.length > 0 && (
        <section className="stack-6" aria-label="Latest">
          <h2 className="group-head">Latest</h2>
          <div className="card bf-list">
            {latest.map((b) => (
              <BriefingRow key={b.id} briefing={b} showCategory onOpen={() => onOpen(b.id)} />
            ))}
          </div>
        </section>
      )}

      {older && (
        <section className="stack-16" aria-label="By category">
          <BriefingTabs tabs={tabs} active={tab} onChange={setTab} />
          {groupBriefings(tab.items, now).map((g) => (
            <section key={g.label} className="stack-6" aria-label={g.label}>
              <h2 className="group-head">{g.label}</h2>
              <div className="card bf-list">
                {g.items.map((b) => (
                  <BriefingRow key={b.id} briefing={b} onOpen={() => onOpen(b.id)} />
                ))}
              </div>
            </section>
          ))}
          {tab.items.length === 0 && <div className="empty">No other {tab.label.toLowerCase()} briefings.</div>}
        </section>
      )}

      {briefings.length === 0 && (
        <div className="empty">{emptyText}</div>
      )}
    </div>
  )
}
