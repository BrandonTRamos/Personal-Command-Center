// What can be done with a brief item besides checking it off: turn it into a task, or snooze it.
import { clockTime } from './dates'
import type { NewTask, Summary } from '../data/types'

/** What was just taken off the brief, kept for a few seconds so it can be undone. */
export type Cleared =
  | { kind: 'done'; item: Summary }
  | { kind: 'task'; item: Summary; taskId: string }
  | { kind: 'snooze'; item: Summary; until: string }

/**
 * The fields Undo writes back to the server. `null` clears a field (undefined would leave it untouched). Undoing a
 * snooze restores the item's earlier snooze time, if it had one: an item from an earlier day is only on today's brief
 * because that snooze ended today.
 */
export function undoFields(cleared: Cleared): { snoozedUntil: string | null } | { completedAt: null; taskId: null } {
  return cleared.kind === 'snooze'
    ? { snoozedUntil: cleared.item.snoozedUntil ?? null }
    : { completedAt: null, taskId: null }
}

/** The item as it shows once Undo is applied (the optimistic copy, and demo mode): as it was before it was cleared. */
export function undoneItem(cleared: Cleared): Summary {
  const { item } = cleared
  // Every field the clear changed is set explicitly, even to undefined, so merging this over the cleared item (demo
  // mode) puts it back: an item that had no snooze loses the one just set.
  return cleared.kind === 'snooze'
    ? { ...item, snoozedUntil: item.snoozedUntil ?? undefined }
    : { ...item, completedAt: undefined, taskId: undefined }
}

/** A snooze choice: `label` in full (the desktop sheet, screen readers), `shortLabel` for the phone's inline chips. */
export type SnoozeOption = { label: string; shortLabel: string; until: Date }

export function snoozeOptions(now: Date, deadline?: Date): SnoozeOption[] {
  const options = [{ label: 'For an hour', shortLabel: '1h', until: new Date(now.getTime() + 60 * 60_000) }]
  const evening = new Date(now)
  evening.setHours(18, 0, 0, 0)
  // Only while "this evening" is still a while off.
  if (now.getTime() < evening.getTime() - 60 * 60_000)
    options.push({ label: 'Until this evening (6 PM)', shortLabel: '6 PM', until: evening })
  const morning = new Date(now)
  morning.setDate(morning.getDate() + 1)
  morning.setHours(8, 0, 0, 0)
  options.push({ label: 'Until tomorrow morning (8 AM)', shortLabel: 'Tomorrow 8 AM', until: morning })
  return deadline ? options.filter((option) => option.until < deadline) : options
}

/** "6:00 PM", or "tomorrow, 8:00 AM" when it's not today. */
export function snoozedLabel(until: string, now: Date): string {
  const at = new Date(until)
  const sameDay = at.toDateString() === now.toDateString()
  return sameDay ? clockTime(at) : `tomorrow, ${clockTime(at)}`
}

/** The task made from a brief item: its text as the title (in full in the description if long), and its links. */
export function taskFromSummary(item: Summary, today: string): NewTask {
  const long = item.text.length > 200
  const description = [long ? item.text : '', ...(item.links ?? []).map((l) => `${l.label}: ${l.url}`)]
    .filter(Boolean)
    .join('\n')
  return {
    title: long ? `${item.text.slice(0, 199)}…` : item.text,
    due: today,
    description: description || undefined,
    priority: 'normal',
    source: item.source,
  }
}
