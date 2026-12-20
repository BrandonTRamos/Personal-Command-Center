// What to notify about right now. Pure (no AWS or network) so it can be tested on its own.
import type { Order, Task } from '../../../src/data/types'
import { buildLabel, commitTitle } from '../../../src/lib/amplifyApps'
import type { AppRecord, DeployJob } from '../aws-monitor/amplify'
import { isBooked } from '../../../src/lib/booking'
import { noteLabel } from '../../../src/lib/notes'
import { arrivalTiming, isOpenStatus, orderLabel, statusLabel } from '../../../src/lib/orders'
import { reminderMoment, timeLabel, wallMinutes, type ReminderFields } from '../../../src/lib/taskTime'
import { isWaiting } from '../../../src/lib/waiting'

export type PlanEvent = {
  id: string
  title: string
  location?: string | null
  allDay: boolean
  startsAt: string
  calendar?: string
}
export type PlanBriefing = { id: string; title: string; source: string; publishedAt: string }
export type PlanTask = {
  id: string
  title: string
  due?: string | null
  dueTime?: string | null
  waitingSince?: string | null
  waitingOn?: string | null
  followUp?: string | null
  maintenanceId?: string | null
  done?: boolean | null
  bookingState?: Task['bookingState'] | null
  bookingVendorId?: string | null
  bookingBy?: string | null
  bookingAt?: string | null
} & ReminderFields

export type NotifySettings = {
  briefEnabled: boolean
  briefTime: string
  remindersEnabled: boolean
  reminderMinutes: number
  briefingsEnabled: boolean
  ordersEnabled: boolean
  researchEnabled: boolean
  bookingsEnabled: boolean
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

export const REMINDER_OPTIONS = [5, 10, 15, 30, 60]

export type PlanFindings = {
  id: string
  title?: string
  text: string
  taskId?: string
  findings: string
  researchSource?: string
  researchedAt: string
}
export type PlanAnswer = {
  id: string
  note: { id: string; title?: string; text: string; taskId?: string }
  answer: string
  answeredBy?: string
  answeredAt: string
}
export type Note = { key: string; title: string; body: string; url: string; tag: string }
export type BadgeItems = {
  brief: { createdAt: string }[]
  tasks: { createdAt: string; source?: string | null }[]
  briefings: { publishedAt: string; readAt?: string | null }[]
}

export type PlanInput = {
  now: Date
  timeZone: string
  settings: NotifySettings
  appUrl: string
  sent: Set<string>
  brief: { count: number; first?: string }
  tasksDueToday: number
  events: PlanEvent[]
  briefings: PlanBriefing[]
  tasks: PlanTask[]
  orders: Order[]
  research?: { findings: PlanFindings[]; answers: PlanAnswer[] }
  vendors?: { id: string; name: string }[]
  apps?: AppRecord[]
}

export function badgeCount(since: string, items: BadgeItems): number {
  return (
    items.brief.filter((s) => s.createdAt > since).length +
    items.tasks.filter((t) => t.source && t.createdAt > since).length +
    items.briefings.filter((b) => !b.readAt && b.publishedAt > since).length
  )
}

const BRIEF_CATCH_UP = 4 * 60
export const BRIEFING_WINDOW = 60
export const ORDER_WINDOW = 60
export const RESEARCH_WINDOW = 60
export const BOOKING_WINDOW = 60
export const BUILD_WINDOW = 12 * 60
export const TASK_REMINDER_EARLY = 2
export const TASK_REMINDER_LATE = 60

export function localNow(now: Date, timeZone: string): { date: string; minutes: number } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  )
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) }
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
const BIRTHDAYS_NAMED = 2

export function birthdayLine(events: PlanEvent[], date: string): string | null {
  const titles = [
    ...new Set(
      events
        .filter((e) => e.calendar === 'Birthdays' && e.allDay && e.startsAt.slice(0, 10) === date)
        .map((e) => e.title),
    ),
  ]
  if (!titles.length) return null
  const more = titles.length - BIRTHDAYS_NAMED
  return `🎂 ${titles.slice(0, BIRTHDAYS_NAMED).join(', ')}${more > 0 ? ` +${more} more` : ''}`
}

function nextDay(date: string): string {
  const d = new Date(`${date}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

export function plan(input: PlanInput): Note[] {
  const { now, timeZone, appUrl, sent, settings } = input
  const notes: Note[] = []
  const { date, minutes } = localNow(now, timeZone)
  const [h, m] = settings.briefTime.split(':').map(Number)
  const briefAt = h * 60 + m
  const inBriefWindow = minutes >= briefAt && minutes < briefAt + BRIEF_CATCH_UP
  const fresh = (iso: string, window: number) => {
    const age = (now.getTime() - new Date(iso).getTime()) / 60_000
    return !Number.isNaN(age) && age >= -5 && age <= window
  }

  const briefKey = `brief:${date}`
  if (settings.briefEnabled && inBriefWindow && !sent.has(briefKey)) {
    const parts = [
      birthdayLine(input.events, date),
      input.brief.count
        ? `${plural(input.brief.count, 'thing needs', 'things need')} you${input.brief.first ? `: ${input.brief.first}` : ''}`
        : null,
      input.tasksDueToday ? `${plural(input.tasksDueToday, 'task', 'tasks')} due today` : null,
    ].filter(Boolean)
    notes.push({
      key: briefKey,
      title: 'Your morning brief',
      url: appUrl,
      tag: 'brief',
      body: parts.length ? parts.join(' · ') : 'All clear: nothing in your brief and no tasks due today.',
    })
  }

  const time = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit' })
  for (const e of settings.remindersEnabled ? input.events : []) {
    if (e.allDay) continue
    const start = new Date(e.startsAt)
    const minutesAway = (start.getTime() - now.getTime()) / 60_000
    const key = `event:${e.id}:${e.startsAt}`
    if (Number.isNaN(minutesAway) || minutesAway <= 0 || minutesAway > settings.reminderMinutes || sent.has(key))
      continue
    notes.push({
      key,
      title: `${e.title} in ${Math.max(1, Math.round(minutesAway))} min`,
      body: [time.format(start), e.location].filter(Boolean).join(' · '),
      url: `${appUrl}/`,
      tag: `event:${e.id}`,
    })
  }

  const nowWall = wallMinutes(date, minutes)
  const tomorrow = nextDay(date)
  for (const t of input.tasks) {
    if (isWaiting(t)) continue
    const due = reminderMoment(t)
    const key = `task:${t.id}:${t.due}T${t.dueTime}:${t.remindAt ?? t.remindBefore}`
    if (
      due === null ||
      !t.due ||
      !t.dueTime ||
      nowWall < due - TASK_REMINDER_EARLY ||
      nowWall > due + TASK_REMINDER_LATE ||
      sent.has(key)
    )
      continue
    const day = t.due === date ? 'today' : t.due === tomorrow ? 'tomorrow' : `on ${t.due}`
    notes.push({
      key,
      title: t.title,
      body: `Due ${day} at ${timeLabel(t.dueTime)}`,
      url: `${appUrl}/`,
      tag: `task:${t.id}`,
    })
  }

  // Waiting follow-ups go out at the morning brief time regardless of briefEnabled.
  for (const t of inBriefWindow ? input.tasks : []) {
    const key = `followup:${t.id}:${t.followUp}`
    if (!isWaiting(t) || t.followUp !== date || !t.waitingSince || sent.has(key)) continue
    const days = Math.round(
      (wallMinutes(date, 0) - wallMinutes(localNow(new Date(t.waitingSince), timeZone).date, 0)) / 1440,
    )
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
    const key = `briefing:${b.id}`
    if (!fresh(b.publishedAt, BRIEFING_WINDOW) || sent.has(key)) continue
    notes.push({
      key,
      title: b.title,
      body: `New briefing from ${b.source}`,
      url: `${appUrl}/?briefing=${encodeURIComponent(b.id)}`,
      tag: key,
    })
  }

  for (const o of settings.ordersEnabled ? input.orders : []) {
    if (!o.statusBy || !o.statusAt) continue
    const key = `order:${o.id}:${o.status}:${o.statusAt}`
    if (!fresh(o.statusAt, ORDER_WINDOW) || sent.has(key)) continue
    notes.push({ key, ...orderNote(o, date), url: `${appUrl}/?page=orders`, tag: `order:${o.id}` })
  }

  for (const t of settings.bookingsEnabled ? input.tasks : []) {
    if (
      !t.maintenanceId ||
      !isBooked({ done: !!t.done, bookingState: t.bookingState ?? undefined }) ||
      !t.bookingBy ||
      !t.bookingAt ||
      !t.due
    )
      continue
    const key = `booked:${t.id}:${t.bookingAt}`
    if (!fresh(t.bookingAt, BOOKING_WINDOW) || sent.has(key)) continue
    const vendor = t.bookingVendorId ? input.vendors?.find((v) => v.id === t.bookingVendorId)?.name : undefined
    notes.push({
      key,
      ...bookingNote({ title: t.title, due: t.due, dueTime: t.dueTime, vendor }, date),
      url: `${appUrl}/?house=${encodeURIComponent(t.maintenanceId)}`,
      tag: `booked:${t.maintenanceId}`,
    })
  }

  for (const app of settings.buildsEnabled ? (input.apps ?? []) : []) {
    for (const { branch, job } of failedBuilds(app)) {
      const when = job.endedAt ?? job.startedAt
      const key = `build:${app.id}:${branch}:${job.id}`
      if (!when || !fresh(when, BUILD_WINDOW) || sent.has(key)) continue
      notes.push({
        key,
        ...buildNote(app.name, branch, job),
        url: `${appUrl}/?page=aws`,
        tag: `build:${app.id}:${branch}`,
      })
    }
  }

  const research = settings.researchEnabled ? input.research : undefined
  for (const n of research?.findings ?? []) {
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

function firstLine(text: string): string {
  const line =
    text
      .split('\n')
      .find((l) => l.trim())
      ?.trim() ?? ''
  return line.length > 120 ? `${line.slice(0, 119)}…` : line
}

const NEW_ORDER_SECONDS = 60

export function orderNote(o: Order, today: string): { title: string; body: string } {
  const added =
    o.createdAt && o.statusAt && Math.abs(Date.parse(o.statusAt) - Date.parse(o.createdAt)) < NEW_ORDER_SECONDS * 1000
  const parts = [
    added && statusLabel(o.status),
    o.store,
    isOpenStatus(o.status) && arrivalTiming(o, today).text,
  ].filter(Boolean)
  return {
    title: `${added ? 'New order' : statusLabel(o.status)}: ${orderLabel(o)}`,
    body: parts.length ? parts.join(' · ') : `Updated by ${o.statusBy}`,
  }
}

export function bookingNote(
  b: { title: string; due: string; dueTime?: string | null; vendor?: string },
  today: string,
): { title: string; body: string } {
  const sameYear = b.due.slice(0, 4) === today.slice(0, 4)
  const day = new Date(`${b.due}T12:00:00Z`).toLocaleDateString('en-US', {
    timeZone: 'UTC',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  })
  // By hand: newer ICU puts a narrow no-break space before AM/PM.
  const [h, m] = (b.dueTime ?? '').split(':').map(Number)
  const time = b.dueTime ? `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}` : ''
  return {
    title: `Booked: ${b.title}`,
    body: [b.vendor, [day, time].filter(Boolean).join(', ')].filter(Boolean).join(' · '),
  }
}

export function failedBuilds(app: AppRecord): { branch: string; job: DeployJob }[] {
  const out: { branch: string; job: DeployJob }[] = []
  for (const job of app.jobs) {
    if (job.status === 'SUCCEED') break
    if (job.status === 'FAILED') out.push({ branch: app.productionBranch ?? '', job })
  }
  for (const b of app.branches) if (b.latest?.status === 'FAILED') out.push({ branch: b.name, job: b.latest })
  return out
}

export const buildNote = (appName: string, branch: string, job: DeployJob): { title: string; body: string } => ({
  title: `Build failed: ${appName}`,
  body: [branch, commitTitle(job), buildLabel(job)].filter(Boolean).join(' · '),
})
