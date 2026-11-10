import { getAmplifyDataClientConfig } from '@aws-amplify/backend/function/runtime'
import { Amplify } from 'aws-amplify'
import { generateClient } from 'aws-amplify/data'
import { env } from '$amplify/env/calendar-sync'
import type { Schema } from '../../data/resource'
import { PAGE_SIZE } from '../../../src/lib/pageSize'
import {
  alertDue,
  diffEvents,
  dropDuplicateBirthdays,
  isBirthdayCalendar,
  parseOverrides,
  pickCalendars,
  syncWindow,
  toStoredEvent,
  type CalendarName,
  type GoogleCalendar,
  type GoogleEvent,
  type StoredEvent,
} from './google'
import { feedUrl, isOutlookId, outlookEvents } from './outlook'

const { resourceConfig, libraryOptions } = await getAmplifyDataClientConfig(env)
Amplify.configure(resourceConfig, libraryOptions)
const client = generateClient<Schema>({ authMode: 'iam' })

const GOOGLE_API = 'https://www.googleapis.com/calendar/v3'

class GoogleError extends Error {}

async function accessToken(): Promise<string> {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID.trim(),
      client_secret: env.GOOGLE_CLIENT_SECRET.trim(),
      refresh_token: env.GOOGLE_REFRESH_TOKEN.trim(),
      grant_type: 'refresh_token',
    }),
  })
  const body = (await res.json()) as { access_token?: string; error?: string; error_description?: string }
  if (!res.ok || !body.access_token) {
    if (body.error === 'invalid_grant') {
      throw new GoogleError('Google access was revoked or expired. Re-run scripts/google-auth.mjs and update GOOGLE_REFRESH_TOKEN.')
    }
    throw new GoogleError(`Google token refresh failed: ${body.error ?? res.status} ${body.error_description ?? ''}`.trim())
  }
  return body.access_token
}

async function googleGet<T>(token: string, path: string, params: Record<string, string>): Promise<T> {
  const res = await fetch(`${GOOGLE_API}${path}?${new URLSearchParams(params)}`, { headers: { authorization: `Bearer ${token}` } })
  if (!res.ok) throw new GoogleError(`Google API ${path} failed with ${res.status}: ${(await res.text()).slice(0, 300)}`)
  return (await res.json()) as T
}

async function pages<T>(fetchPage: (pageToken?: string) => Promise<{ items?: T[]; nextPageToken?: string }>): Promise<T[]> {
  const all: T[] = []
  let pageToken: string | undefined
  do {
    const page = await fetchPage(pageToken)
    all.push(...(page.items ?? []))
    pageToken = page.nextPageToken
  } while (pageToken)
  return all
}

async function fetchGoogleEvents(now: Date): Promise<StoredEvent[]> {
  const token = await accessToken()
  const calendars = await pages((pageToken) =>
    googleGet<{ items?: GoogleCalendar[]; nextPageToken?: string }>(token, '/users/me/calendarList', {
      maxResults: '250',
      ...(pageToken && { pageToken }),
    }),
  )
  const chosen = pickCalendars(calendars, parseOverrides(process.env.CALENDAR_MAP))
  console.log('Syncing calendars', chosen.map((c) => `${c.summary} -> ${c.name}`))
  const { timeMin, timeMax } = syncWindow(now)

  // The primary calendar's birthday events come before the older Birthdays calendar's, so they win a duplicate.
  const ordered = [...chosen].sort((a, b) => Number(isBirthdayCalendar(a.id)) - Number(isBirthdayCalendar(b.id)))
  const perCalendar = await Promise.all(
    ordered.map(async (cal) => {
      const events = await pages((pageToken) =>
        googleGet<{ items?: GoogleEvent[]; nextPageToken?: string }>(token, `/calendars/${encodeURIComponent(cal.id)}/events`, {
          singleEvents: 'true',
          orderBy: 'startTime',
          timeMin,
          timeMax,
          maxResults: '250',
          fields:
            'nextPageToken,items(id,status,summary,location,description,htmlLink,hangoutLink,conferenceData(entryPoints(entryPointType,uri)),updated,start,end,attendees(self,responseStatus),eventType,birthdayProperties(type))',
          ...(pageToken && { pageToken }),
        }),
      )
      return events.map((e) => toStoredEvent(cal.id, cal.name, e)).filter((e): e is StoredEvent => e !== null)
    }),
  )
  return dropDuplicateBirthdays(perCalendar.flat())
}

const TIMEZONE = process.env.APP_TIMEZONE ?? 'America/New_York'

/** The work Outlook calendar, from its published .ics link (secret OUTLOOK_ICS_URL). Never log or show the link. */
async function fetchOutlookEvents(url: string, now: Date): Promise<StoredEvent[]> {
  let res: Response
  try {
    res = await fetch(url, { headers: { accept: 'text/calendar' }, signal: AbortSignal.timeout(30_000) })
  } catch (err) {
    throw new Error(`Couldn't reach the Outlook calendar feed (${err instanceof Error ? err.name : 'network error'}).`)
  }
  if (!res.ok) {
    throw new Error(
      res.status === 404 || res.status === 410
        ? 'The Outlook calendar link no longer works. Publish the calendar again and update OUTLOOK_ICS_URL.'
        : `The Outlook calendar feed returned ${res.status}.`,
    )
  }
  const ics = await res.text()
  if (!ics.includes('BEGIN:VCALENDAR')) throw new Error("The Outlook calendar link didn't return a calendar.")
  return outlookEvents(ics, { calendar: 'Work', ...syncWindow(now), fallbackZone: TIMEZONE })
}

async function storedEvents(): Promise<StoredEvent[]> {
  const items: StoredEvent[] = []
  let nextToken: string | undefined
  do {
    const res = await client.models.Event.list({ limit: PAGE_SIZE, nextToken })
    if (res.errors) throw new Error(`Listing events failed: ${JSON.stringify(res.errors)}`)
    for (const e of res.data) {
      items.push({
        id: e.id,
        calendar: e.calendar as CalendarName,
        title: e.title,
        location: e.location ?? null,
        allDay: e.allDay,
        startsAt: e.startsAt,
        endsAt: e.endsAt,
        link: e.link ?? null,
        updated: e.updated ?? '',
        description: e.description ?? null,
        meetingUrl: e.meetingUrl ?? null,
      })
    }
    nextToken = res.nextToken ?? undefined
  } while (nextToken)
  return items
}

/** Runs `task` over `items` a few at a time and fails if any write fails. */
async function inBatches<T>(items: T[], task: (item: T) => Promise<{ errors?: unknown }>) {
  for (let i = 0; i < items.length; i += 10) {
    const results = await Promise.all(items.slice(i, i + 10).map(task))
    const failed = results.find((r) => r.errors)
    if (failed) throw new Error(`Write failed: ${JSON.stringify(failed.errors)}`)
  }
}

type Status = { error: string | null; eventCount: number; failingSince: string | null; alertedAt: string | null }

/** A calendar the sync copies from. Each has its own CalendarSync row and its own events (told apart by id). */
type Source = { id: 'google' | 'outlook'; label: string; owns: (eventId: string) => boolean; fetch: (now: Date) => Promise<StoredEvent[]> }

async function saveStatus(source: Source, status: Status, exists: boolean) {
  const row = { id: source.id, syncedAt: new Date().toISOString(), ...status }
  const res = exists ? await client.models.CalendarSync.update(row) : await client.models.CalendarSync.create(row)
  if (res.errors) console.error('Could not record sync status', res.errors)
}

async function recordSuccess(source: Source, eventCount: number) {
  const { data: previous } = await client.models.CalendarSync.get({ id: source.id })
  await saveStatus(source, { error: null, eventCount, failingSince: null, alertedAt: null }, Boolean(previous))
}

/** Records the failure, and once it has gone on for an hour posts one brief item so it doesn't go unnoticed. */
async function recordFailure(source: Source, message: string) {
  const now = new Date()
  const { data: previous } = await client.models.CalendarSync.get({ id: source.id })
  const failingSince = previous?.failingSince ?? now.toISOString()
  let alertedAt = previous?.alertedAt ?? null
  if (alertDue(failingSince, alertedAt, now)) {
    const res = await client.models.Summary.create({
      date: new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE }).format(now),
      source: 'Command Center',
      text: `${source.label} hasn't synced for over an hour, so the calendar may be out of date (${message.slice(0, 140)}).`,
    })
    if (res.errors) console.error('Could not post sync alert', res.errors)
    else alertedAt = now.toISOString()
  }
  await saveStatus(
    source,
    { error: message.slice(0, 500), eventCount: previous?.eventCount ?? 0, failingSince, alertedAt },
    Boolean(previous),
  )
}

/** Fetches one source and makes its stored events match. A failure leaves that source's stored events as they were. */
async function syncSource(source: Source, existing: StoredEvent[], now: Date) {
  try {
    const fetched = await source.fetch(now)
    const { create, update, remove } = diffEvents(
      existing.filter((e) => source.owns(e.id)),
      fetched,
    )
    await inBatches(create, (e) => client.models.Event.create(e))
    await inBatches(update, (e) => client.models.Event.update(e))
    await inBatches(remove, (e) => client.models.Event.delete({ id: e.id }))
    console.log(`${source.label}: ${fetched.length} events (+${create.length} ~${update.length} -${remove.length})`)
    await recordSuccess(source, fetched.length)
    return { ok: true, events: fetched.length }
  } catch (err) {
    // Recorded for the app to show; not rethrown so the scheduler doesn't retry in a loop.
    const message = err instanceof Error ? err.message : String(err)
    console.error(`${source.label} sync failed`, message)
    await recordFailure(source, message).catch((e) => console.error('Status write failed', e))
    return { ok: false, error: message }
  }
}

/** With no Outlook link set (or after it's removed), drop its events and status so nothing stale stays behind. */
async function clearOutlook(existing: StoredEvent[]) {
  await inBatches(existing.filter((e) => isOutlookId(e.id)), (e) => client.models.Event.delete({ id: e.id }))
  const { data: row } = await client.models.CalendarSync.get({ id: 'outlook' })
  if (row) await client.models.CalendarSync.delete({ id: 'outlook' })
}

export const handler = async () => {
  const now = new Date()
  const google: Source = { id: 'google', label: 'Google Calendar', owns: (id) => !isOutlookId(id), fetch: fetchGoogleEvents }
  const url = feedUrl(process.env.OUTLOOK_ICS_URL)
  try {
    const existing = await storedEvents()
    const results: Record<string, unknown> = { google: await syncSource(google, existing, now) }
    if (url) {
      const outlook: Source = { id: 'outlook', label: 'Outlook calendar', owns: isOutlookId, fetch: (n) => fetchOutlookEvents(url, n) }
      results.outlook = await syncSource(outlook, existing, now)
    } else {
      await clearOutlook(existing)
    }
    return results
  } catch (err) {
    // Reading stored events failed; record it on the Google row, which the app always shows.
    const message = err instanceof Error ? err.message : String(err)
    console.error('Calendar sync failed', err)
    await recordFailure(google, message).catch((e) => console.error('Status write failed', e))
    return { ok: false, error: message }
  }
}
