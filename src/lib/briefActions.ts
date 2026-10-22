// What can be done with a brief item besides checking it off: turn it into a task, or snooze it.
import type { NewTask, Summary } from '../data/types'

const fTime = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' })

export function snoozeOptions(now: Date): { label: string; until: Date }[] {
  const options = [{ label: 'For an hour', until: new Date(now.getTime() + 60 * 60_000) }]
  const evening = new Date(now)
  evening.setHours(18, 0, 0, 0)
  // Only while "this evening" is still a while off.
  if (now.getTime() < evening.getTime() - 60 * 60_000) options.push({ label: 'Until this evening (6 PM)', until: evening })
  const morning = new Date(now)
  morning.setDate(morning.getDate() + 1)
  morning.setHours(8, 0, 0, 0)
  options.push({ label: 'Until tomorrow morning (8 AM)', until: morning })
  return options
}

/** "6:00 PM", or "tomorrow, 8:00 AM" when it's not today. */
export function snoozedLabel(until: string, now: Date): string {
  const at = new Date(until)
  const sameDay = at.toDateString() === now.toDateString()
  return sameDay ? fTime.format(at) : `tomorrow, ${fTime.format(at)}`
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
