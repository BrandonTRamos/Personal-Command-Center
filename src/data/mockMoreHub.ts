// Demo mode's More hub: the Orders, Net worth and AWS tiles from the same made-up data their screens show.
// Loaded with import() only in demo mode, so the made-up data stays out of the signed-in app's main bundle.
import { mockApps, mockCosts, mockInstances } from './mockAws'
import { mockOrders } from './mock'
import { mockNetWorth } from './mockNetWorth'
import { awsHubSummary, netWorthHubSummary, ordersHubSummary } from '../lib/moreHub'
import { toISODate } from '../lib/dates'
import type { SavedCopies } from '../lib/railCounts'
import type { MoreCache } from '../lib/useMoreCache'

/** The desktop rail's Orders and AWS counts in demo mode. */
export const mockSavedCopies = (now: Date): SavedCopies => ({
  orders: mockOrders(now),
  instances: mockInstances(now),
  apps: mockApps(now),
})

export function mockMoreCache(now: Date): MoreCache {
  const today = toISODate(now)
  const { accounts, balances } = mockNetWorth(now)
  return {
    orders: ordersHubSummary(mockOrders(now), today),
    netWorth: netWorthHubSummary(accounts, balances, today),
    aws: awsHubSummary(mockInstances(now), mockApps(now), mockCosts(now)),
  }
}
