// What to notify about right now. Pure (no AWS or network) so it can be tested on its own.
import type { Order, Task } from '../../../src/data/types'
import { buildLabel, commitTitle } from '../../../src/lib/amplifyApps'
import type { AppRecord, DeployJob } from '../aws-monitor/amplify'
import { isBooked } from '../../../src/lib/booking'
import { noteLabel } from '../../../src/lib/notes'
import { arrivalTiming, isOpenStatus, orderLabel, statusLabel } from '../../../src/lib/orders'
import { reminderMoment, timeLabel, wallMinutes, type ReminderFields } from '../../../src/lib/taskTime'
import { isWaiting } from '../../../src/lib/waiting'

export type PlanEvent = { id: string; title: string; location?: string | null; allDay: boolean; startsAt: string; calendar?: string }

export type PlanBriefing = { id: string; title: string; source: string; publishedAt: string }

/**
 * An open task: ones with a due time and a reminder get notified, and waiting ones (src/lib/waiting.ts) on their
 * follow-up day instead.
 */
export type PlanTask = {
  id: string
  title: string
  due?: string | null
  dueTime?: string | null
  waitingSince?: string | null
  waitingOn?: string | null
  followUp?: string | null
  /** House Jobs: the Job, and its booking (src/lib/booking.ts) for the booked push. */
  maintenanceId?: string | null
  done?: boolean | null
  bookingState?: Task['bookingState'] | null
  bookingVendorId?: string | null
  bookingBy?: string | null
  bookingAt?: string | null
} & ReminderFields

/** Chosen in the app (Settings > Notifications) and stored as the NotificationSettings row "default". */
export type NotifySettings = {
  briefEnabled: boolean
  /** "HH:MM", local time. */
  briefTime: string
  remindersEnabled: boolean
  /** How long before a timed event its reminder goes out. */
  reminderMinutes: number
  /** When an agent publishes a briefing. */
  briefingsEnabled: boolean
  /** When an agent adds an order or changes its status. */
  ordersEnabled: boolean
  /** When an agent posts research findings on a note or answers a follow-up question. */
  researchEnabled: boolean
  /** When an agent marks a House Job Booked. */
  bookingsEnabled: boolean
  /** When an Amplify build (deploy) fails. */
  buildsEnabled: boolean
}

export const DEFAULT_SETTINGS: NotifySettings = {
  briefEnabled: true,
  briefTime: '07:30',
  remindersEnabled: true,
  reminderMinutes: 15,
  briefingsEnabled: false,
  ordersEnabled: true,
  researchEnabled: true,
  bookingsEnabled: true,
  buildsEnabled: true,
}

/** Lead times offered in the app. The sender runs every 5 minutes, so reminders land within 5 minutes of the lead. */
export const REMINDER_OPTIONS = [5, 10, 15, 30, 60]

export type PlanInput = {
  now: Date
  timeZone: string
  settings: NotifySettings
  appUrl: string
  /** Keys of notifications already sent. */
  sent: Set<string>
  brief: { count: number; first?: string }
  tasksDueToday: number
  events: PlanEvent[]
  briefings: PlanBriefing[]
  /** Open tasks, for their reminders and follow-ups (set per task, so no setting turns them off). */
  tasks: PlanTask[]
  /** Orders whose status changed in the last `ORDER_WINDOW` minutes (older ones are ignored anyway). */
  orders: Order[]
  /** Notes whose findings were posted, and follow-up questions answered, in the last `RESEARCH_WINDOW` minutes. */
  research?: { findings: PlanFindings[]; answers: PlanAnswer[] }
  /** House's Vendor list, to name a booking's Vendor. */
  vendors?: { id: string; name: string }[]
  /** Amplify apps as the AWS page stores them (AmplifyApp rows), for failed builds. */
  apps?: AppRecord[]
}

/** A note with findings an agent posted (MCP post_research). */
export type PlanFindings = { id: string; title?: string; text: string; taskId?: string; findings: string; researchSource?: string; researchedAt: string }

/** An agent's answer to a follow-up question, with the note it's about. */
export type PlanAnswer = {
  id: string
  note: { id: string; title?: string; text: string; taskId?: string }
  answer: string
  answeredBy?: string
  answeredAt: string
}

export type Note = { key: string; title: string; body: string; url: string; tag: string }

export type BadgeItems = {
  /** Today's open brief items. */
  brief: { createdAt: string }[]
  /** Open tasks; only agent-added ones (with a source) count. */
  tasks: { createdAt: string; source?: string | null }[]
  briefings: { publishedAt: string; readAt?: string | null }[]
}

/**
 * The number on a device's app icon: what agents added since the app was last open there (`since`, ISO). Opening the
 * app clears it (src/lib/badge.ts).
 */
export function badgeCount(since: string, items: BadgeItems): number {
  const isNew = (iso: string) => iso > since
  return (
    items.brief.filter((s) => isNew(s.createdAt)).length +
    items.tasks.filter((t) => t.source && isNew(t.createdAt)).length +
    items.briefings.filter((b) => !b.readAt && isNew(b.publishedAt)).length
  )
}

/** If the sender was down at brief time, the brief still goes out within this many minutes of it. */
const BRIEF_CATCH_UP = 4 * 60

/** Only briefings published this recently are announced, so turning the setting on doesn't replay the week. */
export const BRIEFING_WINDOW = 60

/** Only order changes this recent are pushed, so turning the setting on (or a sender outage) doesn't replay old ones. */
export const ORDER_WINDOW = 60

/** Likewise for research findings and follow-up answers. */
export const RESEARCH_WINDOW = 60

/** And for House bookings an agent made. */
export const BOOKING_WINDOW = 60

/**
 * Failed builds this recent are pushed. Longer than the others: us-east-1 apps update within seconds (EventBridge), but
 * other regions' apps only on the AWS page's live check or the daily sweep, so their failures can be noticed late.
 */
export const BUILD_WINDOW = 12 * 60

/**
 * The sender runs every 5 minutes, so a task reminder goes out on the run nearest its time: up to this many minutes
 * early (and so at most 3 late) rather than up to 5 late.
 */
export const TASK_REMINDER_EARLY = 2

/** A task reminder missed by more than this (the sender was down, or it was set for a time already past) is skipped. */
export const TASK_REMINDER_LATE = 60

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

/** How many birthdays the morning brief names before "+N more". */
const BIRTHDAYS_NAMED = 2

/** "🎂 Mom’s birthday", "🎂 Mom’s birthday, Jake’s birthday +1 more": today's birthdays, for the morning brief. */
export function birthdayLine(events: PlanEvent[], date: string): string | null {
  const titles = [
    ...new Set(events.filter((e) => e.calendar === 'Birthdays' && e.allDay && e.startsAt.slice(0, 10) === date).map((e) => e.title)),
  ]
  if (!titles.length) return null
  const more = titles.length - BIRTHDAYS_NAMED
  return `🎂 ${titles.slice(0, BIRTHDAYS_NAMED).join(', ')}${more > 0 ? ` +${more} more` : ''}`
}

/** The `YYYY-MM-DD` after this one. */
function nextDay(date: string): string {
  const d = new Date(`${date}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

export function plan(input: PlanInput): Note[] {
  const { now, timeZone, appUrl, sent } = input
  const notes: Note[] = []
  const { date, minutes } = localNow(now, timeZone)

  const { settings } = input
  const [h, m] = settings.briefTime.split(':').map(Number)
  const briefAt = h * 60 + m
  const briefKey = `brief:${date}`
  if (settings.briefEnabled && minutes >= briefAt && minutes < briefAt + BRIEF_CATCH_UP && !sent.has(briefKey)) {
    const parts: string[] = []
    const birthdays = birthdayLine(input.events, date)
    if (birthdays) parts.push(birthdays)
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
  for (const e of settings.remindersEnabled ? input.events : []) {
    if (e.allDay) continue
    const start = new Date(e.startsAt)
    const minutesAway = (start.getTime() - now.getTime()) / 60_000
    if (Number.isNaN(minutesAway) || minutesAway <= 0 || minutesAway > settings.reminderMinutes) continue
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

  const nowWall = wallMinutes(date, minutes)
  for (const t of input.tasks) {
    // Paused while waiting on someone: the follow-up below takes over.
    if (isWaiting(t)) continue
    const due = reminderMoment(t)
    if (due === null || !t.due || !t.dueTime) continue
    if (nowWall < due - TASK_REMINDER_EARLY || nowWall > due + TASK_REMINDER_LATE) continue
    // Includes the due date, time and reminder, so changing any of them sets a fresh reminder.
    const key = `task:${t.id}:${t.due}T${t.dueTime}:${t.remindAt ?? t.remindBefore}`
    if (sent.has(key)) continue
    const day = t.due === date ? 'today' : t.due === nextDay(date) ? 'tomorrow' : `on ${t.due}`
    notes.push({
      key,
      title: t.title,
      body: `Due ${day} at ${timeLabel(t.dueTime)}`,
      url: `${appUrl}/`,
      tag: `task:${t.id}`,
    })
  }

  // Waiting tasks to follow up today, at the morning brief time (whether or not the brief itself is on).
  const followUpNow = minutes >= briefAt && minutes < briefAt + BRIEF_CATCH_UP
  for (const t of followUpNow ? input.tasks : []) {
    if (!isWaiting(t) || t.followUp !== date || !t.waitingSince) continue
    const key = `followup:${t.id}:${t.followUp}`
    if (sent.has(key)) continue
    const days = Math.round((wallMinutes(date, 0) - wallMinutes(localNow(new Date(t.waitingSince), timeZone).date, 0)) / 1440)
    const since = days <= 0 ? 'since today' : days === 1 ? 'since yesterday' : `for ${days} days`
    notes.push({
      key,
      title: `Follow up: ${t.title}`,
      body: `${t.waitingOn ? `Waiting on ${t.waitingOn}` : 'Waiting'} ${since}`,
      url: `${appUrl}/`,
      tag: `followup:${t.id}`,
    })
  }

  for (const b of settings.briefingsEnabled ? input.briefings : []) {
    const age = (now.getTime() - new Date(b.publishedAt).getTime()) / 60_000
    // A replaced briefing keeps its id, so it isn't announced twice.
    const key = `briefing:${b.id}`
    if (Number.isNaN(age) || age < -5 || age > BRIEFING_WINDOW || sent.has(key)) continue
    notes.push({
      key,
      title: b.title,
      body: `New briefing from ${b.source}`,
      url: `${appUrl}/?briefing=${encodeURIComponent(b.id)}`,
      tag: key,
    })
  }

  // Whether something an agent did at `iso` is recent enough to push: within `window` minutes (a little clock skew allowed).
  const fresh = (iso: string, window: number) => {
    const age = (now.getTime() - new Date(iso).getTime()) / 60_000
    return !Number.isNaN(age) && age >= -5 && age <= window
  }

  // Orders an agent added or moved to a new status. The user's own changes in the app have no `statusBy`, so they
  // aren't pushed back to them.
  for (const o of settings.ordersEnabled ? input.orders : []) {
    if (!o.statusBy || !o.statusAt) continue
    // Keyed by the status and its time, so going back and forth (shipped, delayed, shipped) is pushed each time.
    const key = `order:${o.id}:${o.status}:${o.statusAt}`
    if (!fresh(o.statusAt, ORDER_WINDOW) || sent.has(key)) continue
    notes.push({ key, ...orderNote(o, date), url: `${appUrl}/?page=orders`, tag: `order:${o.id}` })
  }

  // House Jobs an agent marked Booked. Brandon's own bookings in the app have no `bookingBy`, so they aren't pushed back
  // to him; To book, waiting and Postpone (which clears the booking) aren't Booked.
  for (const t of settings.bookingsEnabled ? input.tasks : []) {
    if (!t.maintenanceId || !isBooked({ done: !!t.done, bookingState: t.bookingState ?? undefined }) || !t.bookingBy || !t.bookingAt || !t.due) continue
    // Every booking change stamps `bookingAt`, so a rebooking is pushed again.
    const key = `booked:${t.id}:${t.bookingAt}`
    if (!fresh(t.bookingAt, BOOKING_WINDOW) || sent.has(key)) continue
    const vendor = t.bookingVendorId ? input.vendors?.find((v) => v.id === t.bookingVendorId)?.name : undefined
    notes.push({
      key,
      ...bookingNote({ title: t.title, due: t.due, dueTime: t.dueTime, vendor }, date),
      url: `${appUrl}/?house=${encodeURIComponent(t.maintenanceId)}`,
      // Per Job, so a newer booking replaces the earlier notification.
      tag: `booked:${t.maintenanceId}`,
    })
  }

  // Failed Amplify builds, once each. Tagged per app and branch, so a newer failure replaces the earlier notification.
  for (const app of settings.buildsEnabled ? input.apps ?? [] : []) {
    for (const { branch, job } of failedBuilds(app)) {
      const when = job.endedAt ?? job.startedAt
      const key = `build:${app.id}:${branch}:${job.id}`
      if (!when || !fresh(when, BUILD_WINDOW) || sent.has(key)) continue
      notes.push({ key, ...buildNote(app.name, branch, job), url: `${appUrl}/?page=aws`, tag: `build:${app.id}:${branch}` })
    }
  }

  // Research findings and follow-up answers. Only agents post them, and a note made into a task has left the screen.
  const research = settings.researchEnabled ? input.research : undefined
  for (const n of research?.findings ?? []) {
    // Keyed by when they were posted, so findings posted again (after the user removed them) are pushed again.
    const key = `research:${n.id}:${n.researchedAt}`
    if (n.taskId || !fresh(n.researchedAt, RESEARCH_WINDOW) || sent.has(key)) continue
    notes.push({
      key,
      title: `Research ready: ${noteLabel(n)}`,
      body: `${n.researchSource || 'An agent'}: ${firstLine(n.findings)}`,
      url: `${appUrl}/?note=${encodeURIComponent(n.id)}`,
      tag: `note:${n.id}`,
    })
  }
  for (const a of research?.answers ?? []) {
    const key = `answer:${a.id}:${a.answeredAt}`
    if (a.note.taskId || !fresh(a.answeredAt, RESEARCH_WINDOW) || sent.has(key)) continue
    notes.push({
      key,
      title: `Answer ready: ${noteLabel(a.note)}`,
      body: `${a.answeredBy || 'An agent'}: ${firstLine(a.answer)}`,
      url: `${appUrl}/?note=${encodeURIComponent(a.note.id)}`,
      tag: `note:${a.note.id}`,
    })
  }
  return notes
}

/** The first non-empty line of an agent's text, shortened for a notification. */
function firstLine(text: string): string {
  const line = text.split('\n').find((l) => l.trim())?.trim() ?? ''
  return line.length > 120 ? `${line.slice(0, 119)}…` : line
}

/** Within this many seconds of being added, a status is the order's first: "New order", not a change. */
const NEW_ORDER_SECONDS = 60

/**
 * The words for an order's push: "Out for delivery: Running shoes" / "Nike · Arriving today", or for one an agent just
 * added "New order: Desk lamp" / "Shipped · Amazon · Arrives tomorrow". `today` is the app's day, `YYYY-MM-DD`.
 */
export function orderNote(o: Order, today: string): { title: string; body: string } {
  const added = o.createdAt && o.statusAt && Math.abs(Date.parse(o.statusAt) - Date.parse(o.createdAt)) < NEW_ORDER_SECONDS * 1000
  const open = isOpenStatus(o.status)
  const parts = [added && statusLabel(o.status), o.store, open && arrivalTiming(o, today).text].filter(Boolean)
  return {
    title: `${added ? 'New order' : statusLabel(o.status)}: ${orderLabel(o)}`,
    body: parts.length ? parts.join(' · ') : `Updated by ${o.statusBy}`,
  }
}

/**
 * The words for a booked push: "Booked: Clean the gutters" / "Lawn Doctor · Tue, Nov 24, 9:00 AM", or the appointment
 * alone with no Vendor. The appointment is a wall-clock date and time in the app's timezone; the year shows only when it
 * isn't `today`'s (the app's day, `YYYY-MM-DD`; Lambda runs in UTC).
 */
export function bookingNote(b: { title: string; due: string; dueTime?: string | null; vendor?: string }, today: string): { title: string; body: string } {
  const sameYear = b.due.slice(0, 4) === today.slice(0, 4)
  const day = new Date(`${b.due}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) })
  // By hand: newer ICU puts a narrow no-break space before AM/PM.
  const [h, m] = (b.dueTime ?? '').split(':').map(Number)
  const time = b.dueTime ? `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}` : ''
  return { title: `Booked: ${b.title}`, body: [b.vendor, [day, time].filter(Boolean).join(', ')].filter(Boolean).join(' · ') }
}

/**
 * An app's failed builds that are still news: on the production branch, failures newer than its latest successful
 * deploy (its last few are stored, newest first); on other branches, the latest deploy when it failed (only that one is
 * stored). A failure already followed by a successful deploy is left out.
 */
export function failedBuilds(app: AppRecord): { branch: string; job: DeployJob }[] {
  const out: { branch: string; job: DeployJob }[] = []
  for (const job of app.jobs) {
    if (job.status === 'SUCCEED') break
    if (job.status === 'FAILED') out.push({ branch: app.productionBranch ?? '', job })
  }
  for (const b of app.branches) if (b.latest?.status === 'FAILED') out.push({ branch: b.name, job: b.latest })
  return out
}

/** The words for a failed build: "Build failed: Command Center" / "main · PR #62 · t3/fix-event-merge · Build #58". */
export function buildNote(appName: string, branch: string, job: DeployJob): { title: string; body: string } {
  return { title: `Build failed: ${appName}`, body: [branch, commitTitle(job), buildLabel(job)].filter(Boolean).join(' · ') }
}
