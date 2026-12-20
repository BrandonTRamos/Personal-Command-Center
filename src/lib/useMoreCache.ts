// The More hub's Orders, Net worth and AWS tiles, from this device's saved copies (dataCache) only: no live query,
// no subscription and never checkAws (each cost fetch is a $0.01 Cost Explorer request). Only the summaries are kept,
// so no Net worth Balance stays in memory here. Demo mode uses the made-up data its screens show.
import { useEffect, useState } from 'react'
import type { Account, Balance, Order } from '../data/types'
import type { AmplifyApp } from './amplifyApps'
import { fromSavedCost, toInstance, type CostSnapshot, type Instance } from './aws'
import { backendConfigured } from './backend'
import { readCached } from './dataCache'
import {
  awsHubSummary,
  netWorthHubSummary,
  ordersHubSummary,
  type AwsHubSummary,
  type NetWorthHubSummary,
  type OrdersHubSummary,
} from './moreHub'

export type MoreCache = { orders: OrdersHubSummary; netWorth: NetWorthHubSummary; aws: AwsHubSummary }

/** What the tiles say from the saved copies (each null when its screen hasn't been opened on this device yet). */
function fromSavedCopies(today: string): MoreCache {
  const cost = readCached<CostSnapshot>('awsCost')?.[0]
  return {
    orders: ordersHubSummary(readCached<Order>('orders'), today),
    netWorth: netWorthHubSummary(
      readCached<Account>('netWorthAccounts'),
      readCached<Balance>('netWorthBalances'),
      today,
    ),
    aws: awsHubSummary(
      readCached<Instance>('ec2')?.map(toInstance) ?? null,
      readCached<AmplifyApp>('amplifyApps'),
      cost ? fromSavedCost(cost) : null,
    ),
  }
}

/**
 * Read again each time More is shown (`active`; the AWS dashboard opens over it and saves fresh copies) and when the
 * day changes, so Back from AWS shows what that page just loaded.
 */
export function useMoreCache(active: boolean, today: string): MoreCache {
  const shownOn = active ? today : null
  const [read, setRead] = useState(() => ({ shownOn, cache: fromSavedCopies(today) }))
  if (backendConfigured && read.shownOn !== shownOn) {
    setRead({ shownOn, cache: shownOn === null ? read.cache : fromSavedCopies(today) })
  }
  const [demo, setDemo] = useState<MoreCache | null>(null)
  // Demo mode: the made-up data its screens show, made again when the day changes.
  useEffect(() => {
    // The literal build flag also removes this dynamic import and its mock-only chunks.
    if (import.meta.env.CONFIGURED_BUILD || backendConfigured) return
    let live = true
    import('../data/mockMoreHub')
      .then(({ mockMoreCache }) => {
        if (live) setDemo(mockMoreCache(new Date()))
      })
      .catch((err) => console.error('Could not load demo More data', err))
    return () => {
      live = false
    }
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- today regenerates date-sensitive demo counts at midnight using a fresh Date
  }, [today])
  return demo ?? read.cache
}
