// The More hub's Orders, Net worth and AWS tiles, from this device's saved copies (dataCache) only: no live query,
// no subscription and never checkAws (each cost fetch is a $0.01 Cost Explorer request). Only the summaries are kept,
// so no Net worth Balance stays in memory here. Demo mode uses the made-up data its screens show.
import { useEffect, useState } from 'react'
import type { Account, Balance, Order } from '../data/types'
import type { AmplifyApp } from './amplifyApps'
import { fromSavedCost, toInstance, type CostSnapshot, type Instance } from './aws'
import { backendConfigured } from './backend'
import { readCached } from './dataCache'
import { toISODate } from './dates'
import { awsHubSummary, netWorthHubSummary, ordersHubSummary, type AwsHubSummary, type NetWorthHubSummary, type OrdersHubSummary } from './moreHub'

export type MoreCache = { orders: OrdersHubSummary; netWorth: NetWorthHubSummary; aws: AwsHubSummary }

/** What the tiles say from the saved copies (each null when its screen hasn't been opened on this device yet). */
function fromSavedCopies(now: Date): MoreCache {
  const today = toISODate(now)
  const cost = readCached<CostSnapshot>('awsCost')?.[0]
  return {
    orders: ordersHubSummary(readCached<Order>('orders'), today),
    netWorth: netWorthHubSummary(readCached<Account>('netWorthAccounts'), readCached<Balance>('netWorthBalances'), today),
    aws: awsHubSummary(
      readCached<Instance>('ec2')?.map(toInstance) ?? null,
      readCached<AmplifyApp>('amplifyApps'),
      cost ? fromSavedCost(cost) : null,
    ),
  }
}

/** Read once when More opens. */
export function useMoreCache(): MoreCache {
  const [cache, setCache] = useState(() => fromSavedCopies(new Date()))
  useEffect(() => {
    if (backendConfigured) return
    let live = true
    void import('../data/mockMoreHub').then(({ mockMoreCache }) => {
      if (live) setCache(mockMoreCache(new Date()))
    })
    return () => {
      live = false
    }
  }, [])
  return cache
}
