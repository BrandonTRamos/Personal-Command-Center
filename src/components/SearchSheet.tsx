import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import type { Briefing, CalendarEvent, Task } from '../data/types'
import { useNow } from '../lib/now'
import { PAGES, SECTION_LIMIT, searchAll, type SearchHit, type SearchPage, type SearchTarget, type SectionKind } from '../lib/search'
import { useNotes } from '../lib/useNotes'
import { useOrders } from '../lib/useOrders'
import { useSheet } from '../lib/useSheet'
import {
  CalendarIcon,
  CheckSquareIcon,
  CloseIcon,
  HomeIcon,
  NewspaperIcon,
  NotesIcon,
  PackageIcon,
  TrendIcon,
  SearchIcon,
  ServerIcon,
  SettingsIcon,
  WrenchIcon,
} from './Icons'

type Props = {
  /** Every loaded task, house jobs included. */
  tasks: Task[]
  events: CalendarEvent[]
  briefings: Briefing[]
  onPick: (target: SearchTarget) => void
  onClose: () => void
}

type IconType = (p: { size?: number }) => ReactNode

const PAGE_ICONS: Record<SearchPage, IconType> = {
  today: HomeIcon,
  calendar: CalendarIcon,
  tasks: CheckSquareIcon,
  briefings: NewspaperIcon,
  notes: NotesIcon,
  orders: PackageIcon,
  netWorth: TrendIcon,
  house: WrenchIcon,
  aws: ServerIcon,
  settings: SettingsIcon,
}

const KIND_ICONS: Record<Exclude<SectionKind, 'pages'>, IconType> = {
  tasks: CheckSquareIcon,
  events: CalendarIcon,
  notes: NotesIcon,
  orders: PackageIcon,
  house: WrenchIcon,
  briefings: NewspaperIcon,
}

const iconFor = (kind: SectionKind, target: SearchTarget): IconType =>
  target.kind === 'page' ? PAGE_ICONS[target.page] : KIND_ICONS[kind as Exclude<SectionKind, 'pages'>]

/** With nothing typed: every page, to jump straight there. */
const GO_TO: SearchHit[] = PAGES.map((p) => ({ key: `page:${p.page}`, title: p.title, meta: p.meta, target: { kind: 'page', page: p.page } }))

/**
 * Global search, opened from the search button beside the tab bar (phone) or Search / ⌘K (desktop): one box over
 * tasks, events, notes, orders, house jobs, briefings and the app's pages. Results come in sections, a few each
 * with "Show all"; arrow keys and Enter work on desktop. Picking one closes the sheet and opens it (`onPick`).
 */
export function SearchSheet({ tasks, events, briefings, onPick, onClose }: Props) {
  const sheetRef = useSheet(onClose)
  const inputRef = useRef<HTMLInputElement>(null)
  const notes = useNotes()
  const orders = useOrders()
  const now = useNow()
  const [query, setQuery] = useState('')
  const [expanded, setExpanded] = useState<SectionKind[]>([])
  const [active, setActive] = useState(0)

  const sections = useMemo(
    () => searchAll({ tasks, events, briefings, notes: notes.notes, orders: orders.orders }, query, now),
    [tasks, events, briefings, notes.notes, orders.orders, query, now],
  )
  const shown = query.trim()
    ? sections.map((s) => ({ ...s, total: s.hits.length, hits: expanded.includes(s.kind) ? s.hits : s.hits.slice(0, SECTION_LIMIT) }))
    : [{ kind: 'pages' as const, label: 'Go to', hits: GO_TO, total: GO_TO.length }]
  const flat = shown.flatMap((s) => s.hits)
  // Where each section starts in `flat`, for the arrow keys' highlight.
  const starts = shown.map((_, i) => shown.slice(0, i).reduce((n, s) => n + s.hits.length, 0))
  const loading = !notes.ready || !orders.ready

  // On the phone the keyboard covers the bottom of the sheet; leave room so the last results can scroll above it.
  useEffect(() => {
    const vv = window.visualViewport
    const sheet = inputRef.current?.closest<HTMLElement>('.sheet')
    if (!vv || !sheet) return
    const fit = () => sheet.style.setProperty('--keyboard', `${Math.max(0, window.innerHeight - vv.height)}px`)
    fit()
    vv.addEventListener('resize', fit)
    return () => vv.removeEventListener('resize', fit)
  }, [])

  // Keep the highlighted result in view while moving through them with the arrow keys.
  useEffect(() => {
    document.getElementById(`search-hit-${active}`)?.scrollIntoView({ block: 'nearest' })
  }, [active])

  // A new query starts from the top result with every section folded again.
  const type = (value: string) => {
    setQuery(value)
    setActive(0)
    setExpanded([])
  }

  const pick = (hit: SearchHit) => {
    onClose()
    onPick(hit.target)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape' && query) {
      e.stopPropagation()
      type('')
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (flat.length) setActive((i) => (i + (e.key === 'ArrowDown' ? 1 : flat.length - 1)) % flat.length)
    } else if (e.key === 'Enter' && flat[active] && !e.nativeEvent.isComposing) {
      e.preventDefault()
      pick(flat[active])
    }
  }

  return (
    <div className="sheet-backdrop search-backdrop" onClick={onClose}>
      <div
        ref={sheetRef}
        className="sheet search-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="Search"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="search-head">
          <div className="task-search search-box" role="search">
            <SearchIcon size={18} />
            <input
              ref={inputRef}
              type="text"
              inputMode="search"
              enterKeyHint="go"
              placeholder="Search"
              aria-label="Search everything"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              autoFocus
              role="combobox"
              aria-expanded={flat.length > 0}
              aria-controls="search-results"
              aria-activedescendant={flat.length ? `search-hit-${active}` : undefined}
              value={query}
              onChange={(e) => type(e.target.value)}
              onKeyDown={onKeyDown}
            />
            {query && (
              <button
                type="button"
                className="task-search-clear"
                aria-label="Clear search"
                onClick={() => {
                  type('')
                  inputRef.current?.focus()
                }}
              >
                <CloseIcon size={16} />
              </button>
            )}
          </div>
          <button type="button" className="link-btn search-cancel" onClick={onClose}>
            Cancel
          </button>
        </div>

        <div
          id="search-results"
          className="search-results"
          role="listbox"
          aria-label="Results"
          // Scrolling the results puts the keyboard away, as iOS search does.
          onTouchMove={() => document.activeElement === inputRef.current && inputRef.current?.blur()}
        >
          {shown.map((section, s) => (
            <section key={section.kind} className="search-section" role="group" aria-label={section.label}>
              <h3 className="search-section-title">{section.label}</h3>
              <div className="card search-list">
                {section.hits.map((hit, n) => {
                  const i = starts[s] + n
                  const Icon = iconFor(section.kind, hit.target)
                  return (
                    <button
                      key={hit.key}
                      id={`search-hit-${i}`}
                      type="button"
                      role="option"
                      aria-selected={i === active}
                      className="search-row"
                      data-active={i === active}
                      data-done={hit.done || undefined}
                      tabIndex={-1}
                      onMouseMove={() => i !== active && setActive(i)}
                      onClick={() => pick(hit)}
                    >
                      <span className="search-icon">
                        <Icon size={18} />
                      </span>
                      <span className="search-row-text">
                        <strong>{hit.title}</strong>
                        <span data-late={hit.late || undefined}>{hit.meta}</span>
                      </span>
                    </button>
                  )
                })}
              </div>
              {query.trim() && section.total > SECTION_LIMIT && (
                <button
                  type="button"
                  className="link-btn search-more"
                  onClick={() =>
                    setExpanded((prev) => (prev.includes(section.kind) ? prev.filter((k) => k !== section.kind) : [...prev, section.kind]))
                  }
                >
                  {expanded.includes(section.kind) ? 'Show fewer' : `Show all ${section.total}`}
                </button>
              )}
            </section>
          ))}
          {query.trim() && sections.length === 0 && (
            <p className="search-empty">{loading ? 'Searching…' : `Nothing matches “${query.trim()}”.`}</p>
          )}
          {!query.trim() && <p className="search-hint">Search tasks, events, notes, orders, house jobs and briefings.</p>}
        </div>
      </div>
    </div>
  )
}
