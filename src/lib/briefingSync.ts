import type { Briefing } from '../data/types'
import { newestFirst } from './briefings'

export type PendingRead = { readAt: string; publishedAt: string }
type Read = PendingRead & { status: 'held' | 'waiting' | 'sent' }
export type BriefingSync = { base: Briefing[]; reads: Record<string, Read>; deleting: string[] }

export const briefingSync = (base: Briefing[], reads: Record<string, PendingRead> = {}): BriefingSync => ({
  base,
  reads: Object.fromEntries(
    Object.entries(reads).map(([id, r]) => [
      id,
      { readAt: r.readAt, publishedAt: r.publishedAt, status: 'held' as const },
    ]),
  ),
  deleting: [],
})

const pendingRead = (s: BriefingSync, b: Briefing) => {
  const r = s.reads[b.id]
  return r && r.publishedAt === b.publishedAt ? r : undefined
}

const withReads = (s: BriefingSync): Briefing[] =>
  s.base
    .map((b) => {
      const r = b.readAt ? undefined : pendingRead(s, b)
      return r ? { ...b, readAt: r.readAt } : b
    })
    .sort(newestFirst)

export const shownBriefings = (s: BriefingSync): Briefing[] => withReads(s).filter((b) => !s.deleting.includes(b.id))
export const briefingsToSave = withReads

export function readLocally(s: BriefingSync, b: Briefing, readAt: string): BriefingSync {
  return b.readAt || pendingRead(s, b)
    ? s
    : { ...s, reads: { ...s.reads, [b.id]: { readAt, publishedAt: b.publishedAt, status: 'waiting' } } }
}

export const readAllLocally = (s: BriefingSync, readAt: string): BriefingSync =>
  s.base.filter((b) => !s.deleting.includes(b.id)).reduce((acc, b) => readLocally(acc, b, readAt), s)

export const readsToSend = (s: BriefingSync): { id: string; readAt: string }[] =>
  Object.entries(s.reads)
    .filter(([id, r]) => r.status === 'waiting' && !s.deleting.includes(id))
    .map(([id, r]) => ({ id, readAt: r.readAt }))

const setStatus = (s: BriefingSync, ids: string[], status: Read['status'], from?: Read['status']): BriefingSync => {
  const reads = { ...s.reads }
  for (const id of ids) {
    const r = reads[id]
    if (r && (!from || r.status === from)) reads[id] = { ...r, status }
  }
  return { ...s, reads }
}

export const readRecorded = (s: BriefingSync, id: string) => setStatus(s, [id], 'sent')
export const readFailed = (s: BriefingSync, id: string) => setStatus(s, [id], 'held', 'waiting')
export const readsToSave = (s: BriefingSync): Record<string, PendingRead> =>
  Object.fromEntries(Object.entries(s.reads).map(([id, r]) => [id, { readAt: r.readAt, publishedAt: r.publishedAt }]))

export function received(s: BriefingSync, server: Briefing[]): BriefingSync {
  const byId = new Map(server.map((b) => [b.id, b]))
  const reads: Record<string, Read> = {}
  for (const [id, r] of Object.entries(s.reads)) {
    const b = byId.get(id)
    if (!b || b.publishedAt !== r.publishedAt || b.readAt) continue
    reads[id] = r.status === 'held' ? { ...r, status: 'waiting' } : r
  }
  const deleting = s.deleting.filter((id) => byId.has(id))
  // The list is read again every minute; one that says nothing new keeps the state (and so the screen) as it is.
  const unchanged =
    deleting.length === s.deleting.length &&
    Object.keys(reads).length === Object.keys(s.reads).length &&
    Object.entries(reads).every(([id, r]) => s.reads[id] === r) &&
    JSON.stringify(server) === JSON.stringify(s.base)
  return unchanged ? s : { base: server, reads, deleting }
}

export const deleteStarted = (s: BriefingSync, id: string): BriefingSync =>
  s.deleting.includes(id) ? s : { ...s, deleting: [...s.deleting, id] }

export function deleteSaved(s: BriefingSync, id: string): BriefingSync {
  const reads = { ...s.reads }
  delete reads[id]
  return { ...s, base: s.base.filter((b) => b.id !== id), reads }
}

export const deleteFailed = (s: BriefingSync, id: string): BriefingSync => ({
  ...s,
  deleting: s.deleting.filter((d) => d !== id),
})

export function emptyBriefingsText({
  ready,
  failed,
  online,
}: {
  ready: boolean
  failed: boolean
  online: boolean
}): string {
  if (ready) return 'No briefings yet. Agents publish them here.'
  if (!online) return "You're offline. Briefings load when you're back online."
  return failed ? "Couldn't load briefings. Trying again…" : 'Loading…'
}
