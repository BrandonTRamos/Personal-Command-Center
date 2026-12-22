import type { Decision, Summary } from '../data/types'
import { clockTime, monthDay } from './dates'

// On the phone Your brief opens one item at a time. `keys` is the order last shown, so that when the
// open item leaves (done, snoozed, answered, expired) the one after it can take its place.
export type BriefFold = { open?: string; keys: string[] }

/** The same object comes back when nothing changed. */
export function foldBrief(last: BriefFold, keys: string[]): BriefFold {
  if (keys.length === last.keys.length && keys.every((key, i) => key === last.keys[i])) return last
  if (last.open && keys.includes(last.open)) return { open: last.open, keys }
  const after = last.open ? last.keys.slice(last.keys.indexOf(last.open) + 1) : []
  return { open: after.find((key) => keys.includes(key)) ?? keys[0], keys }
}

export function foldedNote(item: Summary | Decision, now: Date): string {
  if ('choices' in item) {
    const deadline = new Date(item.expiresAt)
    return 'by ' + (deadline.toDateString() === now.toDateString() ? clockTime(deadline) : monthDay(deadline))
  }
  const links = item.links?.length ?? 0
  return links ? `${links} ${links === 1 ? 'link' : 'links'}` : ''
}

export const updateCount = (updates: number) => `${updates} ${updates === 1 ? 'update' : 'updates'}`

/** The line under Your brief. With nothing left that needs Brandon, updates are only in their own row. */
export function briefCount(needs: number, updates: number): string {
  if (needs === 0) return 'All clear'
  const need = `${needs} ${needs === 1 ? 'needs' : 'need'} you`
  return updates ? `${need} · ${updateCount(updates)}` : need
}
