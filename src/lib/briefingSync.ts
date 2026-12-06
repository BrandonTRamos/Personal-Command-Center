// What the Briefings list shows while reads and deletes are on their way to the server (useBriefings).
// Pure (no React or AWS imports) so it can be tested.
//
// Reads are kept until the server has them: one made offline stays read, is saved on the device (readsToSave) and is
// sent again when the next server list arrives (after coming back online). Deletes are hidden while they're sent and
// come back if the server refuses them.
import type { Briefing } from '../data/types'
import { newestFirst } from './briefings'

/** A read the server hasn't recorded yet. `publishedAt` is the version read: a republished briefing keeps its id. */
export type PendingRead = { readAt: string; publishedAt: string }

type Read = PendingRead & {
  /**
   * held: wait for the next server list (after a failed send, or saved from an earlier start, when the briefing may
   * have been republished since); waiting: send now (the caller skips ones already in flight); sent: wait for the
   * server list to show it.
   */
  status: 'held' | 'waiting' | 'sent'
}

export type BriefingSync = {
  /** The latest list from the server, or the copy saved on the device until it answers. */
  base: Briefing[]
  reads: Record<string, Read>
  /** Deletes the server hasn't reflected yet: hidden meanwhile. */
  deleting: string[]
}

/** `reads`: ones saved on the device that hadn't reached the server when the app last closed. */
export const briefingSync = (base: Briefing[], reads: Record<string, PendingRead> = {}): BriefingSync => ({
  base,
  reads: Object.fromEntries(
    Object.entries(reads).map(([id, r]) => [id, { readAt: r.readAt, publishedAt: r.publishedAt, status: 'held' as const }]),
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

/** The list to show, newest first: deletes hidden, pending reads applied. */
export const shownBriefings = (s: BriefingSync): Briefing[] => withReads(s).filter((b) => !s.deleting.includes(b.id))

/**
 * The list (and pages) to keep on the device: like the shown list, but a briefing stays until the server has deleted
 * it, so one whose delete fails (or is cut off by the app closing) still opens offline.
 */
export const briefingsToSave = withReads

/** The user opened `b`. */
export function readLocally(s: BriefingSync, b: Briefing, readAt: string): BriefingSync {
  if (b.readAt || pendingRead(s, b)) return s
  return { ...s, reads: { ...s.reads, [b.id]: { readAt, publishedAt: b.publishedAt, status: 'waiting' } } }
}

/** Mark all read: every unread briefing still shown, sent and kept on the device like reading each one. */
export function readAllLocally(s: BriefingSync, readAt: string): BriefingSync {
  const unread = s.base.filter((b) => !b.readAt && !pendingRead(s, b) && !s.deleting.includes(b.id))
  if (!unread.length) return s
  const reads = { ...s.reads }
  for (const b of unread) reads[b.id] = { readAt, publishedAt: b.publishedAt, status: 'waiting' }
  return { ...s, reads }
}

/** Reads to send now. */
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

/** The server recorded read `id`. */
export const readRecorded = (s: BriefingSync, id: string) => setStatus(s, [id], 'sent')
/** Not sent again until the next server list, so being offline doesn't start a retry loop. */
export const readFailed = (s: BriefingSync, id: string) => setStatus(s, [id], 'held', 'waiting')

/** Pending reads to keep on the device. */
export const readsToSave = (s: BriefingSync): Record<string, PendingRead> =>
  Object.fromEntries(Object.entries(s.reads).map(([id, r]) => [id, { readAt: r.readAt, publishedAt: r.publishedAt }]))

/** A complete list from the server. */
export function received(s: BriefingSync, server: Briefing[]): BriefingSync {
  const byId = new Map(server.map((b) => [b.id, b]))
  const reads: Record<string, Read> = {}
  for (const [id, r] of Object.entries(s.reads)) {
    const b = byId.get(id)
    // Gone, republished since, or recorded: nothing left to do.
    if (!b || b.publishedAt !== r.publishedAt || b.readAt) continue
    reads[id] = r.status === 'held' ? { ...r, status: 'waiting' } : r
  }
  // A delete stays hidden until the server's list no longer has it.
  return { base: server, reads, deleting: s.deleting.filter((id) => byId.has(id)) }
}

export const deleteStarted = (s: BriefingSync, id: string): BriefingSync =>
  s.deleting.includes(id) ? s : { ...s, deleting: [...s.deleting, id] }

/** The server deleted it; the live list may still carry it for a while. */
export function deleteSaved(s: BriefingSync, id: string): BriefingSync {
  const reads = { ...s.reads }
  delete reads[id]
  return { ...s, base: s.base.filter((b) => b.id !== id), reads }
}

/** The server refused: show it again. */
export const deleteFailed = (s: BriefingSync, id: string): BriefingSync => ({ ...s, deleting: s.deleting.filter((d) => d !== id) })

/** What the empty Briefings screen says. */
export function emptyBriefingsText({ ready, failed, online }: { ready: boolean; failed: boolean; online: boolean }): string {
  if (ready) return 'No briefings yet. Agents publish them here.'
  if (!online) return "You're offline. Briefings load when you're back online."
  if (failed) return "Couldn't load briefings. They'll try again when you come back to the app."
  return 'Loading…'
}
