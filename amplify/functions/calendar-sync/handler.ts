import { getAmplifyDataClientConfig } from '@aws-amplify/backend/function/runtime'
import { Amplify } from 'aws-amplify'
import { generateClient } from 'aws-amplify/data'
import { env } from '$amplify/env/calendar-sync'
import type { Schema } from '../../data/resource'
import {
  alertDue,
  diffEvents,
  parseOverrides,
  pickCalendars,
  syncWindow,
  toStoredEvent,
  type CalendarName,
  type GoogleCalendar,
  type GoogleEvent,
  type StoredEvent,
} from './google'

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

async function fetchEvents(now: Date): Promise<StoredEvent[]> {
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

  const perCalendar = await Promise.all(
    chosen.map(async (cal) => {
      const events = await pages((pageToken) =>
        googleGet<{ items?: GoogleEvent[]; nextPageToken?: string }>(token, `/calendars/${encodeURIComponent(cal.id)}/events`, {
          singleEvents: 'true',
          orderBy: 'startTime',
          timeMin,
          timeMax,
          maxResults: '250',
          fields:
            'nextPageToken,items(id,status,summary,location,description,htmlLink,hangoutLink,conferenceData(entryPoints(entryPointType,uri)),updated,start,end,attendees(self,responseStatus))',
          ...(pageToken && { pageToken }),
        }),
      )
      return events.map((e) => toStoredEvent(cal.id, cal.name, e)).filter((e): e is StoredEvent => e !== null)
    }),
  )
  return perCalendar.flat()
}

async function storedEvents(): Promise<StoredEvent[]> {
  const items: StoredEvent[] = []
  let nextToken: string | undefined
  do {
    const res = await client.models.Event.list({ limit: 1000, nextToken })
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

const TIMEZONE = process.env.APP_TIMEZONE ?? 'America/New_York'

type Status = { error: string | null; eventCount: number; failingSince: string | null; alertedAt: string | null }

async function saveStatus(status: Status, exists: boolean) {
  const row = { id: 'google', syncedAt: new Date().toISOString(), ...status }
  const res = exists ? await client.models.CalendarSync.update(row) : await client.models.CalendarSync.create(row)
  if (res.errors) console.error('Could not record sync status', res.errors)
}

async function recordSuccess(eventCount: number) {
  const { data: previous } = await client.models.CalendarSync.get({ id: 'google' })
  await saveStatus({ error: null, eventCount, failingSince: null, alertedAt: null }, Boolean(previous))
}

/** Records the failure, and once it has gone on for an hour posts one brief item so it doesn't go unnoticed. */
async function recordFailure(message: string) {
  const now = new Date()
  const { data: previous } = await client.models.CalendarSync.get({ id: 'google' })
  const failingSince = previous?.failingSince ?? now.toISOString()
  let alertedAt = previous?.alertedAt ?? null
  if (alertDue(failingSince, alertedAt, now)) {
    const res = await client.models.Summary.create({
      date: new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE }).format(now),
      source: 'Command Center',
      text: `Google Calendar hasn't synced for over an hour, so the calendar may be out of date (${message.slice(0, 140)}).`,
    })
    if (res.errors) console.error('Could not post sync alert', res.errors)
    else alertedAt = now.toISOString()
  }
  await saveStatus(
    { error: message.slice(0, 500), eventCount: previous?.eventCount ?? 0, failingSince, alertedAt },
    Boolean(previous),
  )
}

export const handler = async () => {
  try {
    const fetched = await fetchEvents(new Date())
    const existing = await storedEvents()
    const { create, update, remove } = diffEvents(existing, fetched)

    await inBatches(create, (e) => client.models.Event.create(e))
    await inBatches(update, (e) => client.models.Event.update(e))
    await inBatches(remove, (e) => client.models.Event.delete({ id: e.id }))

    console.log(`Sync done: ${fetched.length} events (+${create.length} ~${update.length} -${remove.length})`)
    await recordSuccess(fetched.length)
    return { ok: true, events: fetched.length }
  } catch (err) {
    // Recorded for the app to show; not rethrown so the scheduler doesn't retry in a loop.
    const message = err instanceof Error ? err.message : String(err)
    console.error('Calendar sync failed', err)
    await recordFailure(message).catch((e) => console.error('Status write failed', e))
    return { ok: false, error: message }
  }
}
