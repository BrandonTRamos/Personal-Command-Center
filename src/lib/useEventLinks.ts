import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { backendConfigured, client } from './backend'
import { paged } from './pageSize'
import { pairKey, type EventLinkRule } from './mergeEvents'
import { useResumeCount } from './resume'
import { reportSaveError } from './saveErrors'
import { useSavedCopy } from './useSavedCopy'

// Choices just made in this app, shown at once and kept on top of the server's list until it catches up (or, in demo
// mode, for the session).
const pending = new Map<string, EventLinkRule>()
const listeners = new Set<() => void>()
let version = 0
const changed = () => {
  version++
  listeners.forEach((l) => l())
}
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

// A cold start uses the choices saved on this device until the live query answers, so merged events don't show
// apart for a moment (useSavedCopy).
function useServerRules(): EventLinkRule[] {
  const { saved, accept } = useSavedCopy<EventLinkRule>('eventLinks')
  const [rules, setRules] = useState<EventLinkRule[]>(() => saved ?? [])
  const resumed = useResumeCount()
  useEffect(() => {
    if (!backendConfigured) return
    const sub = client!.models.EventLink.observeQuery(paged()).subscribe({
      next: ({ items, isSynced }) => {
        const list = accept(() => items.map((r) => ({ a: r.seriesA, b: r.seriesB, same: r.same })), isSynced)
        if (!list) return
        // Drop pending choices the server now has.
        let dropped = false
        for (const r of list) {
          const key = pairKey(r.a, r.b)
          if (pending.get(key)?.same === r.same) dropped = pending.delete(key) || dropped
        }
        if (dropped) changed()
        setRules(list)
      },
      error: (err) => console.error('Event link subscription failed', err),
    })
    return () => sub.unsubscribe()
  }, [accept, resumed])
  return rules
}

/** Remembered "Same as…" / "Not the same event" choices, including ones still being saved. */
export function useEventLinks(): EventLinkRule[] {
  const server = useServerRules()
  const v = useSyncExternalStore(subscribe, () => version)
  return useMemo(() => {
    void v
    const out = new Map(server.map((r) => [pairKey(r.a, r.b), r]))
    for (const [key, r] of pending) out.set(key, r)
    return [...out.values()]
  }, [server, v])
}

/** Saves choices (shown at once). If saving fails they're undone and the red message says so. */
export async function saveEventLinks(rules: EventLinkRule[], what: string) {
  for (const r of rules) pending.set(pairKey(r.a, r.b), r)
  changed()
  if (!backendConfigured) return
  try {
    for (const r of rules) {
      const id = pairKey(r.a, r.b)
      const row = { id, seriesA: r.a, seriesB: r.b, same: r.same }
      const { data: existing } = await client!.models.EventLink.get({ id })
      const res = existing ? await client!.models.EventLink.update(row) : await client!.models.EventLink.create(row)
      if (res.errors?.length) throw new Error(res.errors.map((e) => e.message).join('; '))
    }
  } catch (err) {
    for (const r of rules) pending.delete(pairKey(r.a, r.b))
    changed()
    reportSaveError(what, err)
  }
}
