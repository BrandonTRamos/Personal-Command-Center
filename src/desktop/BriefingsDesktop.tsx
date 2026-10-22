import { BriefingFrame } from '../components/BriefingFrame'
import { BriefingRow } from '../components/BriefingParts'
import { TrashIcon } from '../components/Icons'
import { briefingMeta, groupBriefings, KEEP_DAYS } from '../lib/briefings'
import { useNow } from '../lib/now'
import type { BriefingsApi } from '../lib/useBriefings'

type Props = {
  api: BriefingsApi
  /** The briefing to show; the newest when null or no longer there. */
  selectedId: string | null
  onSelect: (id: string) => void
  onDelete: (id: string) => void
}

/** List of the week's briefings on the left, the selected one on the right. */
export function BriefingsDesktop({ api, selectedId, onSelect, onDelete }: Props) {
  const now = useNow()
  const { briefings, ready } = api
  const unread = briefings.filter((b) => !b.readAt).length
  const selected = briefings.find((b) => b.id === selectedId) ?? briefings[0]

  return (
    <div className="dt-content">
      <header className="dt-head">
        <div className="stack-6">
          <div className="eyebrow-date">
            {unread ? `${unread} unread · ` : ''}Kept for {KEEP_DAYS} days
          </div>
          <h1 className="title">Briefings</h1>
        </div>
      </header>

      {briefings.length === 0 ? (
        <div className="empty">{ready ? 'No briefings yet. Agents publish them here.' : 'Loading…'}</div>
      ) : (
        <div className="dt-briefings">
          <nav className="card bf-side" aria-label="Briefings">
            {groupBriefings(briefings, now).map((g) => (
              <section key={g.label} aria-label={g.label}>
                <h2 className="tb-group">{g.label}</h2>
                {g.items.map((b) => (
                  <BriefingRow key={b.id} briefing={b} selected={b.id === selected?.id} onOpen={() => onSelect(b.id)} />
                ))}
              </section>
            ))}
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
