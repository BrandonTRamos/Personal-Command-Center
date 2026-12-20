import { useLayoutEffect, useRef, useState } from 'react'
import { BriefingCover } from '../components/BriefingCover'
import { BriefingFrame } from '../components/BriefingFrame'
import { TrashIcon } from '../components/Icons'
import {
  ALL,
  briefingCategoryTabs,
  briefingMeta,
  briefingSummary,
  briefingTime,
  categoryLabel,
  groupBriefings,
} from '../lib/briefings'
import { previewKey } from '../lib/briefingPreview'
import { useNow } from '../lib/now'
import type { BriefingsApi } from '../lib/useBriefings'

type Props = {
  api: BriefingsApi
  selectedId: string | null
  onSelect: (id: string) => void
  deleting: boolean
  onDelete: (id: string) => void
}

export function BriefingsDesktop({ api, selectedId, onSelect, deleting, onDelete }: Props) {
  const now = useNow()
  const { briefings, emptyText, previews } = api
  const { unread, text } = briefingSummary(briefings)
  const tabs = briefingCategoryTabs(briefings)
  const selected = briefings.find((b) => b.id === selectedId) ?? tabs[0].items[0]
  const minutes = selected && previews.get(previewKey(selected))?.readMinutes
  const [category, setCategory] = useState<string>(ALL.id)
  const tab = tabs.find((t) => t.id === category) ?? tabs[0]
  const [previous, setPrevious] = useState(selected?.id)
  if (selected?.id !== previous) {
    setPrevious(selected?.id)
    // Filtering alone never changes the reader. Reveal a new direct target outside the filter.
    if (!briefings.some((b) => b.id === previous) || !tab.items.includes(selected)) setCategory(ALL.id)
  }

  const title = useRef<HTMLHeadingElement>(null)
  const filter = useRef<HTMLSelectElement>(null)
  const current = useRef<HTMLButtonElement>(null)
  const trash = useRef<HTMLButtonElement>(null)
  const confirming = useRef<string | null>(null)
  useLayoutEffect(() => {
    current.current?.scrollIntoView({ block: 'nearest' })
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- to review: scroll the selected briefing into view
  }, [selected?.id])
  useLayoutEffect(() => {
    if (deleting) confirming.current = selected?.id ?? null
    else if (confirming.current) {
      const target = (confirming.current === selected?.id ? trash.current : current.current) ?? title.current
      target?.focus()
      confirming.current = null
    }
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- to review: preserve focus restoration after deletion confirmation
  }, [deleting, selected?.id])

  return (
    <div className="dt-content bf-desktop">
      <header className="dt-head">
        <div className="bf-intro">
          <h1 ref={title} tabIndex={-1} className="title">
            Briefings
          </h1>
          <div className="muted-13" role="status">
            {text}
          </div>
        </div>
        {unread > 0 && (
          <button
            type="button"
            className="pill"
            onClick={() => {
              api.markAllRead()
              title.current?.focus()
            }}
          >
            Mark all read
          </button>
        )}
      </header>

      {!selected ? (
        <div className="empty">{emptyText}</div>
      ) : (
        <div className="dt-briefings">
          <nav className="card bf-side" aria-label="Briefings">
            <header className="bf-filter">
              <select
                ref={filter}
                aria-label="Filter editions by category"
                value={tab.id}
                onChange={(e) => setCategory(e.target.value)}
              >
                {tabs.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.id === ALL.id ? 'All categories' : t.label}
                  </option>
                ))}
              </select>
              <span className="muted-13" role="status">
                {tab.items.length} of {briefings.length}
              </span>
            </header>
            <div key={tab.id} className="bf-headlines">
              {groupBriefings(tab.items, now).map((group) => (
                <section key={group.label} aria-label={group.label}>
                  <h2 className="bf-day">{group.label}</h2>
                  {group.items.map((b) => {
                    const active = b.id === selected.id
                    const label = categoryLabel(b.category)
                    return (
                      <button
                        key={b.id}
                        type="button"
                        className="bf-headline"
                        ref={active ? current : null}
                        aria-current={active || undefined}
                        onClick={() => onSelect(b.id)}
                      >
                        <span className="bf-title">
                          {!b.readAt && <span className="bf-dot" aria-hidden="true" />}
                          {b.title}
                        </span>
                        <span className="bf-meta">
                          {label && `${label} · `}
                          {briefingTime(b)}
                        </span>
                        {!b.readAt && <span className="sr-only">Unread</span>}
                      </button>
                    )
                  })}
                </section>
              ))}
              {!tab.items.length && (
                <div className="bf-side-empty">
                  No {tab.label.toLowerCase()} editions.
                  <button
                    type="button"
                    className="link"
                    onClick={() => {
                      setCategory(ALL.id)
                      filter.current?.focus()
                    }}
                  >
                    Show all
                  </button>
                </div>
              )}
            </div>
          </nav>
          <section className="card bf-view" aria-label={selected.title}>
            <header className="bf-view-head">
              <BriefingCover category={selected.category} />
              <div className="reader-meta">
                {briefingMeta(selected, now)}
                {minutes != null && ` · ${minutes} min read`}
              </div>
              <button
                ref={trash}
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
        </div>
      )}
    </div>
  )
}
