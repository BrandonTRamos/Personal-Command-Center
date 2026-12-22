// This device's saved copies (dataCache) behind the More tiles and the desktop rail's counts: never a query, a
// subscription or checkAws (each cost fetch is a $0.01 Cost Explorer request). Demo mode uses the made-up data those
// pages show.
import { useEffect, useState } from 'react'
import type { Order } from '../data/types'
import type { AmplifyApp } from './amplifyApps'
import { toInstance, type Instance } from './aws'
import { backendConfigured } from './backend'
import { readCached } from './dataCache'
import type { SavedCopies } from './railCounts'

/** Each is null when its page hasn't been opened on this device yet. */
export const readSavedCopies = (): SavedCopies => ({
  orders: readCached<Order>('orders'),
  instances: readCached<Instance>('ec2')?.map(toInstance) ?? null,
  apps: readCached<AmplifyApp>('amplifyApps'),
})

/** Takes a client's part of the demo data. */
export type PickDemo<T> = (data: typeof import('../data/mockMoreHub'), now: Date) => T

/**
 * Demo mode's data, made again when the day changes, or null until it loads and in the signed-in app. Define `pick`
 * outside the component, since a new one makes the data again.
 */
export function useDemoCopies<T>(today: string, pick: PickDemo<T>): T | null {
  const [demo, setDemo] = useState<T | null>(null)
  useEffect(() => {
    // The literal build flag also removes this dynamic import and its mock-only chunks.
    if (import.meta.env.CONFIGURED_BUILD || backendConfigured) return
    let live = true
    import('../data/mockMoreHub')
      .then((data) => {
        if (live) setDemo(pick(data, new Date()))
      })
      .catch((err) => console.error('Could not load the demo More and rail data', err))
    return () => {
      live = false
    }
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- today regenerates date-sensitive demo counts at midnight using a fresh Date
  }, [today, pick])
  return demo
}
