import { describe, expect, it } from 'vitest'
import type { Briefing, CalendarEvent, Note, Order, Task } from '../data/types'
import { eventDay, matchRank, normalize, prepareSearch, searchAll, type SearchSources } from './search'

// Fri, Nov 20, 2026, 10:00 AM (tests run in America/New_York).
const now = new Date(2026, 10, 20, 10, 0)

const task = (t: Partial<Task> & { id: string; title: string }): Task => ({ due: null, done: false, ...t })
const event = (e: Partial<CalendarEvent> & { id: string; title: string; date: string }): CalendarEvent => ({
  time: '2:00 – 2:45 PM',
  allDay: false,
  start: 840,
  end: 885,
  where: '',
  calendar: 'Work',
  ...e,
})

const empty: SearchSources = { tasks: [], events: [], notes: [], orders: [], briefings: [] }
const search = (sources: Partial<SearchSources>, query: string) => searchAll({ ...empty, ...sources }, query, now)
const titles = (sources: Partial<SearchSources>, query: string, kind: string) =>
  search(sources, query)
    .find((s) => s.kind === kind)
    ?.hits.map((h) => h.title)

describe('normalize and matchRank', () => {
  it('ignores case, accents and curly quotes', () => {
    expect(normalize('Café “Mom’s”')).toBe('cafe "mom\'s"')
  })

  it('ranks word starts in the title first, then anywhere in the title, then other text', () => {
    expect(matchRank('Replace HVAC filter', '', ['filt'])).toBe(0)
    expect(matchRank('Prefilter swap', '', ['filt'])).toBe(1)
    expect(matchRank('Swap', 'the filter is in the attic', ['filt'])).toBe(2)
    expect(matchRank('Swap', 'nothing', ['filt'])).toBeNull()
  })

  it('matches a single letter only at the start of a word', () => {
    expect(matchRank('Take vitamins', '', ['v'])).toBe(0)
    expect(matchRank('Take vitamins', '', ['a'])).toBeNull()
  })

  it('needs every word, in any order', () => {
    expect(matchRank('Follow up with Mike', 'Q4 plan', ['plan', 'mike'])).toBe(2)
    expect(matchRank('Follow up with Mike', '', ['mike', 'q4'])).toBeNull()
  })
})

describe('searchAll', () => {
  it('chooses the nearest matching occurrence afresh as the search changes', () => {
    const first = event({ id: 'e_20261120', title: 'Book club', date: '2026-11-20', where: 'Cafe' })
    const second = event({ id: 'e_20261127', title: 'Book club', date: '2026-11-27', where: 'Library' })
    const find = prepareSearch({ ...empty, events: [second, first] }, now)
    for (const [word, wanted] of [
      ['club', first],
      ['library', second],
      ['cafe', first],
    ] as const) {
      expect(
        find(word)
          .find((s) => s.kind === 'events')
          ?.hits.map((h) => h.target),
      ).toEqual([{ kind: 'event', event: wanted }])
    }
  })

  it('returns nothing for an empty query', () => {
    expect(search({ tasks: [task({ id: '1', title: 'Anything' })] }, '   ')).toEqual([])
  })

  it('finds pages by name and by what they hold', () => {
    expect(titles({}, 'aws', 'pages')).toEqual(['AWS dashboard'])
    expect(titles({}, 'packages', 'pages')).toEqual(['Orders'])
  })

  it('offers the Net worth page, and only the page', () => {
    expect(titles({}, 'net worth', 'pages')).toEqual(['Net worth'])
    expect(titles({}, 'balances', 'pages')).toEqual(['Net worth'])
    expect(search({}, 'net worth').map((s) => s.kind)).toEqual(['pages'])
  })

  it('lists open tasks by due date, completed ones after, title matches first', () => {
    const tasks = [
      task({ id: 'a', title: 'Old filter', done: true, doneAt: '2026-11-01' }),
      task({ id: 'b', title: 'Buy filter', due: '2026-11-25' }),
      task({ id: 'c', title: 'Call plumber', due: '2026-11-21', description: 'ask about the filter' }),
      task({ id: 'd', title: 'Replace filter', due: '2026-11-18', category: 'Home' }),
    ]
    expect(titles({ tasks }, 'filter', 'tasks')).toEqual(['Replace filter', 'Buy filter', 'Old filter', 'Call plumber'])
    const overdue = search({ tasks }, 'replace')[0].hits[0]
    expect(overdue).toMatchObject({
      meta: 'Home · 2 days late · Due Wed, Nov 18',
      late: true,
      target: { kind: 'task', id: 'd' },
    })
  })

  it('keeps house jobs out of Tasks and lists each job once', () => {
    const tasks = [
      task({
        id: 'm1',
        maintenanceId: 'm1',
        title: 'Replace HVAC filter',
        done: true,
        doneAt: '2026-08-01',
        maintenanceArea: 'HVAC',
      }),
      task({
        id: 'm2',
        maintenanceId: 'm1',
        repeatOf: 'm1',
        title: 'Replace HVAC filter',
        due: '2026-11-01',
        maintenanceArea: 'HVAC',
        createdAt: '2026-08-01T12:00:00Z',
      }),
    ]
    const sections = search({ tasks }, 'hvac')
    expect(sections.map((s) => s.kind)).toEqual(['house'])
    expect(sections[0].hits).toEqual([
      expect.objectContaining({ meta: 'HVAC · Due Nov 1, 2026', late: true, target: { kind: 'task', id: 'm2' } }),
    ])
  })

  it('shows a repeating event once, at its next occurrence', () => {
    const events = [
      event({ id: 'abc_20261113T190000Z', title: 'Architecture sync', date: '2026-11-13' }),
      event({ id: 'abc_20261127T190000Z', title: 'Architecture sync', date: '2026-11-27' }),
      event({ id: 'abc_20261120T190000Z', title: 'Architecture sync', date: '2026-11-20' }),
      event({ id: 'past', title: 'Architecture review', date: '2026-11-02', calendar: 'Personal' }),
    ]
    const hits = search({ events }, 'architecture')[0].hits
    expect(hits.map((h) => h.meta)).toEqual(['Today · 2:00 – 2:45 PM · Work', 'Mon, Nov 2 · 2:00 – 2:45 PM · Personal'])
    expect(hits[1].done).toBe(true)
  })

  it('lists each holiday on a holiday calendar separately', () => {
    const cal = 'en.usa#holiday@group.v.calendar.google.com'
    const holiday = (id: string, title: string, date: string) =>
      event({
        id: `${cal}:${id}#${date}`,
        title,
        date,
        calendar: 'Holidays',
        allDay: true,
        start: 0,
        end: 0,
        time: 'All day',
      })
    const events = [
      holiday('20261126_thx', 'Thanksgiving', '2026-11-26'),
      holiday('20261224_eve', 'Christmas Eve', '2026-12-24'),
      holiday('20261225_day', 'Christmas Day', '2026-12-25'),
    ]
    expect(titles({ events }, 'christmas', 'events')).toEqual(['Christmas Eve', 'Christmas Day'])
  })

  it('finds events by place and by a merged copy’s title', () => {
    const events = [
      event({
        id: 'g1',
        title: 'Dinner',
        date: '2026-11-21',
        where: 'Rosa’s Cantina',
        copies: [
          { id: 'g1', calendar: 'Personal', title: 'Dinner', time: '7:00 PM' },
          { id: 'g2', calendar: 'Family', title: 'Dinner with Ana', time: '7:00 PM' },
        ],
      }),
    ]
    expect(titles({ events }, "rosa's", 'events')).toEqual(['Dinner'])
    expect(search({ events }, 'ana')[0].hits[0].meta).toBe('Tomorrow · 2:00 – 2:45 PM · Personal + Family')
  })

  it('finds notes by text and findings, titled by their first line when untitled', () => {
    const notes: Note[] = [
      {
        id: 'n1',
        text: 'Whole-house humidifier options\nAprilaire vs Honeywell',
        research: true,
        findings: 'Aprilaire 600 is quieter',
        createdAt: '2026-11-19T15:00:00Z',
      },
      { id: 'n2', title: 'Moved', text: 'humidifier', taskId: 't1' },
    ]
    const hit = search({ notes }, 'quieter')[0].hits[0]
    expect(hit).toMatchObject({
      title: 'Whole-house humidifier options',
      meta: 'You · Yesterday · Research ready',
      target: { kind: 'note', id: 'n1' },
    })
    expect(titles({ notes }, 'humidifier', 'notes')).toEqual(['Whole-house humidifier options'])
  })

  it('lists outstanding orders before done ones, with when they arrive', () => {
    const orders: Order[] = [
      { id: 'o1', item: 'AirPods case', store: 'Amazon', status: 'arrived', statusAt: '2026-11-10T15:00:00Z' },
      { id: 'o2', item: 'AirPods Pro', store: 'Amazon', status: 'out_for_delivery' },
      { id: 'o3', item: 'Cable', store: 'Apple', status: 'shipped', eta: '2026-11-18', notes: 'for the airpods' },
    ]
    const hits = search({ orders }, 'airpods')[0].hits
    expect(hits.map((h) => h.meta)).toEqual([
      'Amazon · Out for delivery · Arriving today',
      'Amazon · Arrived Tue, Nov 10, 10:00 AM',
      'Apple · Shipped · Expected Nov 18 · 2 days late',
    ])
    expect(hits[2].late).toBe(true)
  })

  it('finds briefings by title, agent and category', () => {
    const briefings: Briefing[] = [
      {
        id: 'b1',
        title: 'Morning headlines',
        source: 'Newsbot',
        publishedAt: '2026-11-20T12:00:00Z',
        category: 'news',
      },
      { id: 'b2', title: 'Weekend films', source: 'Film agent', publishedAt: '2026-11-19T12:00:00Z', category: 'film' },
    ]
    expect(titles({ briefings }, 'newsbot', 'briefings')).toEqual(['Morning headlines'])
    expect(titles({ briefings }, 'film', 'briefings')).toEqual(['Weekend films'])
  })

  it('puts sections whose best result matches by title first', () => {
    const tasks = [task({ id: 't', title: 'Return package', description: 'the airpods box' })]
    const orders: Order[] = [{ id: 'o', item: 'AirPods Pro', status: 'shipped' }]
    expect(search({ tasks, orders }, 'airpods').map((s) => s.kind)).toEqual(['orders', 'tasks'])
  })
})

describe('eventDay', () => {
  it('names nearby days and adds the year when it isn’t this year', () => {
    expect(eventDay('2026-11-20', now)).toBe('Today')
    expect(eventDay('2026-11-21', now)).toBe('Tomorrow')
    expect(eventDay('2026-11-19', now)).toBe('Yesterday')
    expect(eventDay('2026-11-24', now)).toBe('Tue, Nov 24')
    expect(eventDay('2027-01-04', now)).toBe('Mon, Jan 4, 2027')
  })

  it('normalizes ASCII, accents, and curly quotes identically while enforcing single-letter word starts', () => {
    expect(normalize('Café “Mom’s” Plan 123')).toBe('cafe "mom\'s" plan 123')
    expect(normalize('Plain ASCII Title 42')).toBe('plain ascii title 42')
    expect(matchRank('HVAC Filter', 'garage', ['f'])).toBe(0)
    expect(matchRank('Refilter', 'garage', ['f'])).toBeNull()
  })
})
