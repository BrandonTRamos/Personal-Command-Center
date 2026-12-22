import type { Briefing, Order, Task } from '../data/types'
import type { AmplifyApp } from './amplifyApps'
import type { Instance } from './aws'
import { awsProblems, type AwsProblem } from './awsProblems'
import { briefingSummary } from './briefings'
import { toISODate } from './dates'
import type { NewResearch } from './notes'
import { ordersByArrival } from './orders'
import { isOverdue } from './tasks'

/** From this device's saved copies, each null until its page has been opened here. */
export type SavedCopies = { orders: Order[] | null; instances: Instance[] | null; apps: AmplifyApp[] | null }
export type RailInput = SavedCopies & { tasks: Task[]; briefings: Briefing[]; research: NewResearch[] }

/** `text` is drawn in the wide rail and `spoken` ends the button's accessible name. Red means late or failed. */
export type RailCount = { text: string; spoken: string; tone: 'danger' | 'accent' }
export type RailCounts = Partial<Record<'tasks' | 'briefings' | 'notes' | 'orders' | 'aws', RailCount>>

/** "2 late", from the Late group on Orders, or null. The rail and More both say it. */
export function lateOrdersWords(orders: Order[] | null, today: string): string | null {
  const late = ordersByArrival(orders ?? [], today).find((g) => g.id === 'late')?.orders.length
  return late ? `${late} late` : null
}

/** What's wrong on AWS, in the words the rail and More both use. */
export function awsWords(problems: AwsProblem[]): string {
  const failed = problems.filter((p) => p.kind === 'deploy').length
  if (failed === problems.length) return `${failed} failed`
  return failed ? `${problems.length} problems` : `${problems.length} unhealthy`
}

/** What's waiting on each page, by the page's own rules. A page with nothing waiting is left out. */
export function railCounts(input: RailInput, now: Date): RailCounts {
  const { tasks, briefings, research, orders, instances, apps } = input
  const late = tasks.filter((t) => isOverdue(t, now)).length
  const { unread } = briefingSummary(briefings)
  const lateOrders = lateOrdersWords(orders, toISODate(now))
  const counts: RailCounts = {}
  if (late) counts.tasks = { text: `${late}`, spoken: `${late} late`, tone: 'danger' }
  if (unread) counts.briefings = { text: `${unread}`, spoken: `${unread} unread`, tone: 'accent' }
  if (research.length)
    counts.notes = {
      text: `${research.length}`,
      spoken: `${research.length} with new research or answers`,
      tone: 'accent',
    }
  if (lateOrders) counts.orders = { text: lateOrders, spoken: lateOrders, tone: 'danger' }
  const problems = awsProblems(instances, apps)
  if (problems.length) {
    const words = awsWords(problems)
    counts.aws = { text: words, spoken: words, tone: 'danger' }
  }
  return counts
}
