// What to notify about right now. Pure (no AWS or network) so it can be tested on its own.

export type PlanEvent = { id: string; title: string; location?: string | null; allDay: boolean; startsAt: string }

export type PlanInput = {
  now: Date
  timeZone: string
  /** "HH:MM", local time. */
  briefTime: string
  appUrl: string
  /** Keys of notifications already sent. */
  sent: Set<string>
  brief: { count: number; first?: string }
  tasksDueToday: number
  events: PlanEvent[]
}

export type Note = { key: string; title: string; body: string; url: string; tag: string }

/** Event reminders go out when an event is this many minutes away or less. */
export const REMIND_MINUTES = 15

/** The latest local time the morning brief is still sent, if the function was down at the usual time. */
const BRIEF_LATEST = 12 * 60

/** Local date (`YYYY-MM-DD`) and minutes since local midnight. */
export function localNow(now: Date, timeZone: string): { date: string; minutes: number } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  )
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) }
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export function plan(input: PlanInput): Note[] {
  const { now, timeZone, appUrl, sent } = input
  const notes: Note[] = []
  const { date, minutes } = localNow(now, timeZone)

  const [h, m] = input.briefTime.split(':').map(Number)
  const briefKey = `brief:${date}`
  if (minutes >= h * 60 + m && minutes < BRIEF_LATEST && !sent.has(briefKey)) {
    const parts: string[] = []
    if (input.brief.count) {
      parts.push(`${plural(input.brief.count, 'thing needs', 'things need')} you${input.brief.first ? `: ${input.brief.first}` : ''}`)
    }
    if (input.tasksDueToday) parts.push(`${plural(input.tasksDueToday, 'task', 'tasks')} due today`)
    notes.push({
      key: briefKey,
      title: 'Your morning brief',
      body: parts.length ? parts.join(' · ') : 'All clear: nothing in your brief and no tasks due today.',
      url: appUrl,
      tag: 'brief',
    })
  }

  const time = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit' })
  for (const e of input.events) {
    if (e.allDay) continue
    const start = new Date(e.startsAt)
    const minutesAway = (start.getTime() - now.getTime()) / 60_000
    if (Number.isNaN(minutesAway) || minutesAway <= 0 || minutesAway > REMIND_MINUTES) continue
    // Includes the start time, so an event moved to a new time gets a fresh reminder.
    const key = `event:${e.id}:${e.startsAt}`
    if (sent.has(key)) continue
    notes.push({
      key,
      title: `${e.title} in ${Math.max(1, Math.round(minutesAway))} min`,
      body: [time.format(start), e.location].filter(Boolean).join(' · '),
      url: `${appUrl}/`,
      tag: `event:${e.id}`,
    })
  }
  return notes
}
