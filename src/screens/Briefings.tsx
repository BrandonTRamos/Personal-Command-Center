import { BriefingRow } from '../components/BriefingParts'
import { groupBriefings, KEEP_DAYS } from '../lib/briefings'
import { useNow } from '../lib/now'
import type { BriefingsApi } from '../lib/useBriefings'

type Props = {
  api: BriefingsApi
  onOpen: (id: string) => void
}

export function Briefings({ api, onOpen }: Props) {
  const now = useNow()
  const { briefings, ready } = api
  const unread = briefings.filter((b) => !b.readAt).length

  return (
    <div className="screen stack-20">
      <header className="stack-4">
        <h1 className="title">Briefings</h1>
        <div className="muted-13">
          {unread ? `${unread} unread · ` : ''}Kept for {KEEP_DAYS} days
        </div>
      </header>

      {groupBriefings(briefings, now).map((g) => (
        <section key={g.label} className="stack-6" aria-label={g.label}>
          <h2 className="group-head">{g.label}</h2>
          <div className="card bf-list">
            {g.items.map((b) => (
              <BriefingRow key={b.id} briefing={b} onOpen={() => onOpen(b.id)} />
            ))}
          </div>
        </section>
      ))}

      {briefings.length === 0 && (
        <div className="empty">{ready ? 'No briefings yet. Agents publish them here.' : 'Loading…'}</div>
      )}
    </div>
  )
}
