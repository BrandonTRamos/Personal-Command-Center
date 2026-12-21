// Global search (the search button by the tab bar, ⌘K on desktop): one query over tasks, events, notes, orders, house
// jobs, briefings and the app's own pages. Pure, so it's tested without the UI.
import type { Briefing, CalendarEvent, Note, Order, Task } from '../data/types'
import { briefingMeta, categoryLabel, dayLabel, newestFirst } from './briefings'
import { addDays, fromISODate, monthDay, startOfDay, toISODate, weekdayShort } from './dates'
import { maintenanceDate, maintenanceGroups, maintenanceOpenTask } from './maintenance'
import { seriesKey } from './mergeEvents'
import { researchState, shownNotes } from './notes'
import { byEta, isOpenStatus, orderTiming, statusLabel } from './orders'
import { isOverdue, lateLabel, searchText, taskMeta } from './tasks'

/** Where a page result goes. `settings` opens the Settings sheet. */
export type SearchPage =
  'today' | 'calendar' | 'tasks' | 'briefings' | 'notes' | 'orders' | 'netWorth' | 'house' | 'aws' | 'settings'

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
  /** The grey line under the title: "Home · 2 days late · Due Mon, Nov 16". */
  meta: string
  /** Shown in red: a late task, an overdue house job, a late order. */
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
  {
    page: 'netWorth',
    title: 'Net worth',
    meta: 'Accounts and balances',
    words: 'money accounts balances assets debts savings retirement',
  },
  { page: 'house', title: 'House', meta: 'Maintenance and service history', words: 'home maintenance' },
  { page: 'aws', title: 'AWS dashboard', meta: 'Instances, apps and costs', words: 'ec2 amplify costs servers' },
  {
    page: 'settings',
    title: 'Settings',
    meta: 'Notifications, agent keys, sign out',
    words: 'notifications keys mcp account',
  },
]

function hasNonAscii(s: string): boolean {
  for (let i = 0; i < s.length; i++) if (s.charCodeAt(i) > 127) return true
  return false
}

/** Lower-cased, accents dropped and curly quotes made straight, so "cafe" finds "Café" and "moms" style typing works. */
export function normalize(text: string): string {
  if (!hasNonAscii(text)) return text.toLowerCase()
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .toLowerCase()
}

export function searchWords(query: string): string[] {
  return normalize(query).split(/\s+/).filter(Boolean)
}

function isWordChar(code: number): boolean {
  return (code >= 97 && code <= 122) || (code >= 48 && code <= 57)
}

function startsWord(text: string, word: string): boolean {
  for (let i = text.indexOf(word); i !== -1; i = text.indexOf(word, i + 1)) {
    if (i === 0 || !isWordChar(text.charCodeAt(i - 1))) return true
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
  return rankOf(t, t + '\n' + normalize(rest), words)
}

function rankOf(t: string, all: string, words: string[]): 0 | 1 | 2 | null {
  // A single letter only matches the start of a word, or "a" would find nearly everything.
  if (!words.every((w) => (w.length > 1 ? all.includes(w) : startsWord(all, w)))) return null
  if (words.every((w) => startsWord(t, w))) return 0
  return words.every((w) => t.includes(w)) ? 1 : 2
}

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

/** The lists are sorted and normalized once per snapshot. Build display text only for rows that match. */
type Entry = { title: string; all: string; hit: () => SearchHit; series?: string }

function entry(title: string, rest: string, describe: () => Omit<SearchHit, 'title'>, series?: string): Entry {
  const t = normalize(title)
  let result: SearchHit | undefined
  return { title: t, all: t + '\n' + normalize(rest), hit: () => (result ??= { title, ...describe() }), series }
}

const join = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' · ')
const text = (...parts: (string | undefined)[]) => parts.filter(Boolean).join('\n')

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

function taskOrder(a: Task, b: Task) {
  if (a.done !== b.done) return a.done ? 1 : -1
  if (a.done) return cmp(b.doneAt ?? '', a.doneAt ?? '') || cmp(b.updatedAt ?? '', a.updatedAt ?? '')
  if (a.due !== b.due) return !a.due ? 1 : !b.due ? -1 : cmp(a.due, b.due)
  return cmp(a.dueTime ?? '99', b.dueTime ?? '99') || a.title.localeCompare(b.title)
}

function orderByArrival(a: Order, b: Order) {
  const open = isOpenStatus(a.status)
  if (open !== isOpenStatus(b.status)) return open ? -1 : 1
  return open ? byEta(a, b) : cmp(b.statusAt ?? b.updatedAt ?? '', a.statusAt ?? a.updatedAt ?? '')
}

const researchMeta = { none: '', requested: 'Research requested', done: 'Research ready' } as const
type Section = { kind: SectionKind; label: string; entries: Entry[] }

function sections({ tasks, events, notes, orders, briefings }: SearchSources, now: Date): Section[] {
  const todayDate = startOfDay(now)
  const today = toISODate(todayDate)
  const tomorrow = toISODate(addDays(todayDate, 1))
  const yesterday = toISODate(addDays(todayDate, -1))
  const nowYear = now.getFullYear()
  const dueDays = new Map<string, string>()
  const eventDays = new Map<string, string>()
  function dayFor(date: string) {
    let label = eventDays.get(date)
    if (label === undefined) {
      if (date === today) label = 'Today'
      else if (date === tomorrow) label = 'Tomorrow'
      else if (date === yesterday) label = 'Yesterday'
      else {
        const d = fromISODate(date)
        label = `${weekdayShort(d)}, ${monthDay(d)}`
        if (d.getFullYear() !== nowYear) label += `, ${d.getFullYear()}`
      }
      eventDays.set(date, label)
    }
    return label
  }
  const eventOrder = (a: CalendarEvent, b: CalendarEvent) => {
    const aPast = a.date < today
    if (aPast !== b.date < today) return aPast ? 1 : -1
    const day = aPast ? cmp(b.date, a.date) : cmp(a.date, b.date)
    return day || (a.allDay === b.allDay ? a.start - b.start : a.allDay ? -1 : 1)
  }
  return [
    {
      kind: 'pages',
      label: 'Go to',
      entries: PAGES.map((p) =>
        entry(p.title, p.words, () => ({
          key: `page:${p.page}`,
          meta: p.meta,
          target: { kind: 'page', page: p.page },
        })),
      ),
    },
    {
      kind: 'tasks',
      label: 'Tasks',
      entries: tasks
        .filter((t) => !t.maintenanceId)
        .sort(taskOrder)
        .map((t) =>
          entry(t.title, searchText(t, now, dueDays), () => ({
            key: `task:${t.id}`,
            meta: join(t.category, lateLabel(t, now), taskMeta(t, now)),
            late: isOverdue(t, now),
            done: t.done,
            target: { kind: 'task', id: t.id },
          })),
        ),
    },
    {
      kind: 'events',
      label: 'Events',
      entries: [...events].sort(eventOrder).map((event) => {
        const series = seriesKey(event)
        const copies = event.copies ?? [event]
        const calendars = copies.map((c) => c.calendar).join(' + ')
        return entry(
          event.title,
          text(event.where, event.description, calendars, ...copies.map((c) => c.title)),
          () => ({
            key: `event:${series}`,
            meta: join(dayFor(event.date), event.time, calendars),
            done: event.date < today,
            target: { kind: 'event', event },
          }),
          series,
        )
      }),
    },
    {
      kind: 'notes',
      label: 'Notes',
      entries: shownNotes(notes).map((note) => {
        const title = note.title?.trim() || note.text.trim().split('\n', 1)[0]
        const who = note.source || 'You'
        return entry(title, text(note.text, note.findings, who), () => ({
          key: `note:${note.id}`,
          meta: join(who, note.createdAt && dayLabel(new Date(note.createdAt), now), researchMeta[researchState(note)]),
          target: { kind: 'note', id: note.id },
        }))
      }),
    },
    {
      kind: 'orders',
      label: 'Orders',
      entries: [...orders].sort(orderByArrival).map((o) => {
        const status = statusLabel(o.status)
        const rest = text(o.store, status, o.carrier, o.tracking, o.orderNumber, o.notes, o.source || 'You')
        return entry(o.item, rest, () => {
          const timing = orderTiming(o, now)
          return {
            key: `order:${o.id}`,
            meta: join(o.store, !timing.text.startsWith(status) && status, timing.text),
            late: timing.late,
            done: !isOpenStatus(o.status),
            target: { kind: 'order', id: o.id },
          }
        })
      }),
    },
    {
      kind: 'house',
      label: 'House',
      entries: maintenanceGroups(tasks).map((group) => {
        const t = maintenanceOpenTask(group)
        const rest = text(t.description, t.notes, t.maintenanceArea, t.maintenanceWho, t.maintenanceFrequency)
        return entry(t.title, rest, () => {
          const due = group.current?.due
          const when = group.archived
            ? 'Archived'
            : !group.current
              ? `Done ${maintenanceDate(t.doneAt)}`
              : due
                ? `Due ${maintenanceDate(due)}`
                : 'Needs scheduling'
          return {
            key: `house:${group.id}`,
            meta: join(t.maintenanceArea, when),
            late: !group.archived && !!due && due < today,
            done: group.archived,
            target: { kind: 'task', id: t.id },
          }
        })
      }),
    },
    {
      kind: 'briefings',
      label: 'Briefings',
      entries: [...briefings].sort(newestFirst).map((b) =>
        entry(b.title, text(b.source, categoryLabel(b.category)), () => ({
          key: `briefing:${b.id}`,
          meta: briefingMeta(b, now),
          target: { kind: 'briefing', id: b.id },
        })),
      ),
    },
  ]
}

/** Scoped to one open sheet. A blank search never builds the index. */
export function prepareSearch(sources: SearchSources, now: Date) {
  let index: Section[] | undefined
  return (query: string): SearchSection[] => {
    const words = searchWords(query)
    if (!words.length) return []
    index ??= sections(sources, now)
    const titled: SearchSection[] = [],
      other: SearchSection[] = []
    const seen = new Set<string>()
    for (const { kind, label, entries } of index) {
      const matches: SearchHit[][] = [[], [], []]
      for (const row of entries) {
        // Deduplicate only matching occurrences, before ranking, so the nearest matching one wins.
        if (row.series !== undefined && seen.has(row.series)) continue
        const rank = rankOf(row.title, row.all, words)
        if (rank === null) continue
        if (row.series !== undefined) seen.add(row.series)
        matches[rank].push(row.hit())
      }
      const hits = matches.flat()
      if (hits.length) (matches[0].length || matches[1].length ? titled : other).push({ kind, label, hits })
    }
    return titled.concat(other)
  }
}

export function searchAll(sources: SearchSources, query: string, now: Date): SearchSection[] {
  return prepareSearch(sources, now)(query)
}

/** How many results a section shows before "Show all". */
export const SECTION_LIMIT = 5
