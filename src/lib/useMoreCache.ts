// The More hub's Orders, Net worth and AWS tiles, from this device's saved copies (dataCache) only: no live query,
// no subscription and never checkAws (each cost fetch is a $0.01 Cost Explorer request). Only the summaries are kept,
// so no Net worth Balance stays in memory here. Demo mode uses the made-up data its screens show.
import { useState } from 'react'
import type { Account, Balance } from '../data/types'
import { fromSavedCost, type CostSnapshot } from './aws'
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
import { readSavedCopies, useDemoCopies, type PickDemo } from './savedCopies'

export type MoreCache = { orders: OrdersHubSummary; netWorth: NetWorthHubSummary; aws: AwsHubSummary }

const pickDemo: PickDemo<MoreCache> = (data, now) => data.mockMoreCache(now)

/** What the tiles say from the saved copies (each null when its screen hasn't been opened on this device yet). */
function fromSavedCopies(today: string): MoreCache {
  const { orders, instances, apps } = readSavedCopies()
  const cost = readCached<CostSnapshot>('awsCost')?.[0]
  return {
    orders: ordersHubSummary(orders, today),
    netWorth: netWorthHubSummary(
      readCached<Account>('netWorthAccounts'),
      readCached<Balance>('netWorthBalances'),
      today,
    ),
    aws: awsHubSummary(instances, apps, cost ? fromSavedCost(cost) : null),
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
  return useDemoCopies(today, pickDemo) ?? read.cache
}
