// What the rail counts for Orders and AWS: this device's saved copies (dataCache) only, never a query, a subscription
// or checkAws (each cost fetch is a $0.01 Cost Explorer request). Demo mode uses the made-up data those pages show.
import { useEffect, useState } from 'react'
import type { Order } from '../data/types'
import type { AmplifyApp } from '../lib/amplifyApps'
import { toInstance, type Instance } from '../lib/aws'
import { backendConfigured } from '../lib/backend'
import { onDataSaved, readCached, type CachedPart } from '../lib/dataCache'
import { toISODate } from '../lib/dates'
import type { SavedCopies } from '../lib/railCounts'

const PARTS: CachedPart[] = ['orders', 'ec2', 'amplifyApps']

const read = (): SavedCopies => ({
  orders: readCached<Order>('orders'),
  instances: readCached<Instance>('ec2')?.map(toInstance) ?? null,
  apps: readCached<AmplifyApp>('amplifyApps'),
})

/** Read again whenever the open Orders or AWS page saves a newer copy, so the rail keeps up with it. */
export function useSavedCopies(now: Date): SavedCopies {
  const [saved, setSaved] = useState(read)
  useEffect(
    () =>
      onDataSaved((part) => {
        if (PARTS.includes(part)) setSaved(read())
      }),
    [],
  )
  const today = toISODate(now)
  useEffect(() => {
    // The literal build flag also removes this dynamic import and its mock-only chunks.
    if (import.meta.env.CONFIGURED_BUILD || backendConfigured) return
    let live = true
    import('../data/mockMoreHub')
      .then(({ mockSavedCopies }) => {
        if (live) setSaved(mockSavedCopies(new Date()))
      })
      .catch((err) => console.error('Could not load demo rail data', err))
    return () => {
      live = false
    }
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- today regenerates date-sensitive demo counts at midnight using a fresh Date
  }, [today])
  return saved
}
