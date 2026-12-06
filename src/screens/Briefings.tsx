import { useState } from 'react'
import { BriefingCategoryPills, BriefingHero, BriefingRow } from '../components/BriefingParts'
import { NavTitle } from '../components/NavTitle'
import {
  briefingCategoryTabs,
  featuredBriefing,
  groupBriefings,
  KEEP_DAYS,
  previewKey,
  type BriefingCategoryFilter,
} from '../lib/briefings'
import { useBriefingPreviews } from '../lib/useBriefingPreviews'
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
  const { briefings, emptyText } = api
  const unread = briefings.filter((b) => !b.readAt).length
  const previews = useBriefingPreviews(briefings, api.load)
  const hero = featuredBriefing(briefings)
  const tabs = briefingCategoryTabs(briefings, hero?.id)
  const [picked, setPicked] = useState<BriefingCategoryFilter>('all')
  // All when nothing else is picked, or the picked one has gone (Other, once its last briefing expires).
  const tab = tabs.find((t) => t.id === picked) ?? tabs[0]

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

      {/* With only one briefing the hero shows it all. */}
      {briefings.length > 1 && (
        <section className="stack-16" aria-label="By category">
          <BriefingCategoryPills tabs={tabs} active={tab.id} onChange={setPicked} />
          {groupBriefings(tab.items, now).map((g) => (
            <section key={g.label} className="stack-6" aria-label={g.label}>
              <h2 className="group-head">{g.label}</h2>
              <div className="card bf-list">
                {g.items.map((b) => (
                  <BriefingRow
                    key={b.id}
                    briefing={b}
                    showCategory={tab.id === 'all'}
                    preview={previews.get(previewKey(b))}
                    onOpen={() => onOpen(b.id)}
                  />
                ))}
              </div>
            </section>
          ))}
          {tab.items.length === 0 && <div className="empty">No {tab.label.toLowerCase()} briefings yet.</div>}
        </section>
      )}

      {briefings.length === 0 && <div className="empty">{emptyText}</div>}
    </div>
  )
}
