// Global search (the search button by the tab bar, ⌘K on desktop): one query over tasks, events, notes, orders, house
// jobs, briefings and the app's own pages. Pure, so it's tested without the UI.
import type { Briefing, CalendarEvent, Note, Order, Task } from '../data/types'
import { briefingMeta, categoryLabel, dayLabel } from './briefings'
import { addDays, fromISODate, monthDay, startOfDay, toISODate, weekdayShort } from './dates'
import { maintenanceDate, maintenanceGroups } from './maintenance'
import { seriesKey } from './mergeEvents'
import { researchState } from './notes'
import { isOpenStatus, orderTiming, statusLabel } from './orders'
import { isOverdue, searchText, taskMeta } from './tasks'

/** Where a page result goes. `settings` opens the Settings sheet. */
export type SearchPage = 'today' | 'calendar' | 'tasks' | 'briefings' | 'notes' | 'orders' | 'netWorth' | 'house' | 'aws' | 'settings'

/** What picking a result does. House jobs are tasks (the task sheet opens them as maintenance). */
export type SearchTarget =
  | { kind: 'page'; page: SearchPage }
  | { kind: 'task'; id: string }
  | { kind: 'event'; event: CalendarEvent }
  | { kind: 'note'; id: string }
  | { kind: 'order'; id: string }
  | { kind: 'briefing'; id: string }

export type SearchHit = {
  key: string
  title: string
  /** The grey line under the title: "Home · Due Mon, Nov 16". */
  meta: string
  /** Shown in red: an overdue task or house job, a late order. */
  late?: boolean
  /** Completed task, done order: shown quieter. */
  done?: boolean
  target: SearchTarget
}

export type SectionKind = 'pages' | 'tasks' | 'events' | 'notes' | 'orders' | 'house' | 'briefings'

export type SearchSection = { kind: SectionKind; label: string; hits: SearchHit[] }

export type SearchSources = {
  /** Every loaded task, house jobs included. */
  tasks: Task[]
  events: CalendarEvent[]
  notes: Note[]
  orders: Order[]
  briefings: Briefing[]
}

export const PAGES: readonly { page: SearchPage; title: string; meta: string; words: string }[] = [
  { page: 'today', title: 'Today', meta: 'Your brief, schedule and tasks', words: 'home brief' },
  { page: 'calendar', title: 'Calendar', meta: 'Google and Outlook events', words: 'events schedule agenda' },
  { page: 'tasks', title: 'Tasks', meta: 'Upcoming, waiting and completed', words: 'todo to-do' },
  { page: 'briefings', title: 'Briefings', meta: 'Pages your agents published', words: 'news reading' },
  { page: 'notes', title: 'Notes', meta: 'Yours and your agents’', words: 'research' },
  { page: 'orders', title: 'Orders', meta: 'What’s on the way', words: 'packages deliveries shipping tracking' },
  // The page only: Accounts and amounts are never searched, so typing in search can't show them.
  { page: 'netWorth', title: 'Net worth', meta: 'Accounts and balances', words: 'money accounts balances assets debts savings retirement' },
  { page: 'house', title: 'House', meta: 'Maintenance and service history', words: 'home maintenance' },
  { page: 'aws', title: 'AWS dashboard', meta: 'Instances, apps and costs', words: 'ec2 amplify costs servers' },
  { page: 'settings', title: 'Settings', meta: 'Notifications, agent keys, sign out', words: 'notifications keys mcp account' },
]

/** Lower-cased, accents dropped and curly quotes made straight, so "cafe" finds "Café" and "moms" style typing works. */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .toLowerCase()
}

/** The query's words; every one has to be found for a result to show. */
export function searchWords(query: string): string[] {
  return normalize(query).split(/\s+/).filter(Boolean)
}

const isWordChar = (c: string | undefined) => !!c && /[a-z0-9]/.test(c)

/** True when `word` starts a word somewhere in `text` ("filter" in "HVAC filter", not in "refilter"). */
function startsWord(text: string, word: string): boolean {
  for (let i = text.indexOf(word); i !== -1; i = text.indexOf(word, i + 1)) {
    if (!isWordChar(text[i - 1])) return true
  }
  return false
}

/**
 * How well a result matches, best first: 0 when every word starts a word of the title, 1 when every word is in the
 * title, 2 when some are only in its other text (notes, place, store...). `null` when a word isn't found at all (a
 * one-letter word has to start a word).
 */
export function matchRank(title: string, rest: string, words: string[]): 0 | 1 | 2 | null {
  const t = normalize(title)
  const all = `${t}\n${normalize(rest)}`
  // A single letter only matches the start of a word, or "a" would find nearly everything.
  if (!words.every((w) => (w.length > 1 ? all.includes(w) : startsWord(all, w)))) return null
  if (words.every((w) => startsWord(t, w))) return 0
  return words.every((w) => t.includes(w)) ? 1 : 2
}

type Ranked = SearchHit & { rank: number }

/** Best match first, then the section's own order (the order `hits` came in). */
const byRank = (hits: Ranked[]): SearchHit[] =>
  hits
    .map((hit, i) => ({ hit, i }))
    .sort((a, b) => a.hit.rank - b.hit.rank || a.i - b.i)
    .map(({ hit: { rank: _rank, ...hit } }) => hit)

const join = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' · ')

/** "Today", "Tomorrow", "Yesterday", "Mon, Nov 23", "Mon, Jan 4, 2027" for an event's day. */
export function eventDay(date: string, now: Date): string {
  const today = startOfDay(now)
  if (date === toISODate(today)) return 'Today'
  if (date === toISODate(addDays(today, 1))) return 'Tomorrow'
  if (date === toISODate(addDays(today, -1))) return 'Yesterday'
  const d = fromISODate(date)
  const label = `${weekdayShort(d)}, ${monthDay(d)}`
  return d.getFullYear() === now.getFullYear() ? label : `${label}, ${d.getFullYear()}`
}

function pageHits(words: string[]): SearchHit[] {
  const hits: Ranked[] = []
  for (const p of PAGES) {
    const rank = matchRank(p.title, p.words, words)
    if (rank !== null) hits.push({ key: `page:${p.page}`, title: p.title, meta: p.meta, rank, target: { kind: 'page', page: p.page } })
  }
  return byRank(hits)
}

/** Ordinary tasks: open ones by due date (undated last), then completed ones, most recent first. */
function taskHits(tasks: Task[], words: string[], now: Date): SearchHit[] {
  const order = (a: Task, b: Task) => {
    if (a.done !== b.done) return a.done ? 1 : -1
    if (a.done) return (b.doneAt ?? '').localeCompare(a.doneAt ?? '') || (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '')
    if (a.due !== b.due) return !a.due ? 1 : !b.due ? -1 : a.due.localeCompare(b.due)
    return (a.dueTime ?? '99').localeCompare(b.dueTime ?? '99') || a.title.localeCompare(b.title)
  }
  const hits: Ranked[] = []
  for (const task of tasks.filter((t) => !t.maintenanceId).sort(order)) {
    const rank = matchRank(task.title, searchText(task, now), words)
    if (rank === null) continue
    hits.push({
      key: `task:${task.id}`,
      title: task.title,
      meta: join(task.category, taskMeta(task, now)),
      late: isOverdue(task, now),
      done: task.done,
      rank,
      target: { kind: 'task', id: task.id },
    })
  }
  return byRank(hits)
}

/**
 * Events: one per series (a weekly meeting shows once), its next occurrence from today, else its latest one. Upcoming
 * soonest first, then past ones, most recent first.
 */
function eventHits(events: CalendarEvent[], words: string[], now: Date): SearchHit[] {
  const today = toISODate(now)
  const order = (a: CalendarEvent, b: CalendarEvent) => {
    const aPast = a.date < today
    const bPast = b.date < today
    if (aPast !== bPast) return aPast ? 1 : -1
    const day = aPast ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)
    return day || (a.allDay === b.allDay ? a.start - b.start : a.allDay ? -1 : 1)
  }
  const seen = new Set<string>()
  const hits: Ranked[] = []
  for (const event of [...events].sort(order)) {
    const series = seriesKey(event)
    if (seen.has(series)) continue
    const copies = event.copies ?? [event]
    const calendars = copies.map((c) => c.calendar).join(' + ')
    const rest = [event.where, event.description, calendars, ...copies.map((c) => c.title)].filter(Boolean).join('\n')
    const rank = matchRank(event.title, rest, words)
    if (rank === null) continue
    seen.add(series)
    hits.push({
      key: `event:${series}`,
      title: event.title,
      meta: join(eventDay(event.date, now), event.time, calendars),
      done: event.date < today,
      rank,
      target: { kind: 'event', event },
    })
  }
  return byRank(hits)
}

const researchMeta = { none: '', requested: 'Research requested', done: 'Research ready' } as const

/** Notes, newest first. */
function noteHits(notes: Note[], words: string[], now: Date): SearchHit[] {
  const hits: Ranked[] = []
  const sorted = notes.filter((n) => !n.taskId).sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
  for (const note of sorted) {
    const firstLine = note.text.trim().split('\n')[0]
    const title = note.title?.trim() || firstLine
    const rest = [note.text, note.findings, note.source || 'You'].filter(Boolean).join('\n')
    const rank = matchRank(title, rest, words)
    if (rank === null) continue
    hits.push({
      key: `note:${note.id}`,
      title,
      meta: join(note.source || 'You', note.createdAt && dayLabel(new Date(note.createdAt), now), researchMeta[researchState(note)]),
      rank,
      target: { kind: 'note', id: note.id },
    })
  }
  return byRank(hits)
}

/** Orders: outstanding ones soonest first, then done ones, most recent first. */
function orderHits(orders: Order[], words: string[], now: Date): SearchHit[] {
  const last = (o: Order) => o.etaLatest ?? o.eta
  const order = (a: Order, b: Order) => {
    const aOpen = isOpenStatus(a.status)
    if (aOpen !== isOpenStatus(b.status)) return aOpen ? -1 : 1
    if (!aOpen) return (b.statusAt ?? b.updatedAt ?? '').localeCompare(a.statusAt ?? a.updatedAt ?? '')
    const ae = last(a)
    const be = last(b)
    if (ae !== be) return !ae ? 1 : !be ? -1 : ae.localeCompare(be)
    return (a.createdAt ?? '').localeCompare(b.createdAt ?? '')
  }
  const hits: Ranked[] = []
  for (const o of [...orders].sort(order)) {
    const rest = [o.store, statusLabel(o.status), o.carrier, o.tracking, o.orderNumber, o.notes, o.source || 'You']
      .filter(Boolean)
      .join('\n')
    const rank = matchRank(o.item, rest, words)
    if (rank === null) continue
    const timing = orderTiming(o, now)
    hits.push({
      key: `order:${o.id}`,
      title: o.item,
      // Done orders' timing already starts with the status ("Arrived Tue, Nov 10, …").
      meta: join(o.store, !timing.text.startsWith(statusLabel(o.status)) && statusLabel(o.status), timing.text),
      late: timing.late,
      done: !isOpenStatus(o.status),
      rank,
      target: { kind: 'order', id: o.id },
    })
  }
  return byRank(hits)
}

/** House jobs, one per job (its open occurrence, else its latest record), by title. */
function houseHits(tasks: Task[], words: string[], now: Date): SearchHit[] {
  const today = toISODate(now)
  const hits: Ranked[] = []
  for (const group of maintenanceGroups(tasks)) {
    const task = group.current ?? group.history[0] ?? group.root
    const rest = [task.description, task.notes, task.maintenanceArea, task.maintenanceWho, task.maintenanceFrequency]
      .filter(Boolean)
      .join('\n')
    const rank = matchRank(task.title, rest, words)
    if (rank === null) continue
    const due = group.current?.due
    const late = !group.archived && !!due && due < today
    const when = group.archived
      ? 'Archived'
      : !group.current
        ? `Done ${maintenanceDate(task.doneAt)}`
        : due
          ? `Due ${maintenanceDate(due)}`
          : 'Needs scheduling'
    hits.push({
      key: `house:${group.id}`,
      title: task.title,
      meta: join(task.maintenanceArea, when),
      late,
      done: group.archived,
      rank,
      target: { kind: 'task', id: task.id },
    })
  }
  return byRank(hits)
}

/** Briefings, newest first. */
function briefingHits(briefings: Briefing[], words: string[], now: Date): SearchHit[] {
  const hits: Ranked[] = []
  for (const b of [...briefings].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))) {
    const rank = matchRank(b.title, [b.source, categoryLabel(b.category)].filter(Boolean).join('\n'), words)
    if (rank === null) continue
    hits.push({ key: `briefing:${b.id}`, title: b.title, meta: briefingMeta(b, now), rank, target: { kind: 'briefing', id: b.id } })
  }
  return byRank(hits)
}

const SECTION_ORDER: readonly { kind: SectionKind; label: string }[] = [
  { kind: 'pages', label: 'Go to' },
  { kind: 'tasks', label: 'Tasks' },
  { kind: 'events', label: 'Events' },
  { kind: 'notes', label: 'Notes' },
  { kind: 'orders', label: 'Orders' },
  { kind: 'house', label: 'House' },
  { kind: 'briefings', label: 'Briefings' },
]

/**
 * Everything matching `query`, in sections with at least one result. Every word of the query has to appear somewhere
 * in a result (any order, any case). Sections whose best result matches by title come before ones that only match in
 * other text; otherwise they keep the order above. Each section lists all its results, best first; the sheet shows
 * the first few.
 */
export function searchAll(sources: SearchSources, query: string, now: Date): SearchSection[] {
  const words = searchWords(query)
  if (words.length === 0) return []
  const found: Record<SectionKind, SearchHit[]> = {
    pages: pageHits(words),
    tasks: taskHits(sources.tasks, words, now),
    events: eventHits(sources.events, words, now),
    notes: noteHits(sources.notes, words, now),
    orders: orderHits(sources.orders, words, now),
    house: houseHits(sources.tasks, words, now),
    briefings: briefingHits(sources.briefings, words, now),
  }
  // Whether the section's best result matched in its title.
  const titled = (kind: SectionKind) => {
    const first = found[kind][0]
    return !!first && words.every((w) => normalize(first.title).includes(w))
  }
  return SECTION_ORDER.filter((s) => found[s.kind].length > 0)
    .map((s, i) => ({ s, i, titled: titled(s.kind) }))
    .sort((a, b) => Number(b.titled) - Number(a.titled) || a.i - b.i)
    .map(({ s }) => ({ kind: s.kind, label: s.label, hits: found[s.kind] }))
}

/** How many results a section shows before "Show all". */
export const SECTION_LIMIT = 5
