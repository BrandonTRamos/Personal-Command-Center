import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { backendConfigured, client } from './backend'
import { paged } from './pageSize'
import { pairKey, type EventLinkRule } from './mergeEvents'
import { useResumeCount } from './resume'
import { reportSaveError } from './saveErrors'
import { useSavedCopy } from './useSavedCopy'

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

function useServerRules(): EventLinkRule[] {
  const { saved, accept } = useSavedCopy<EventLinkRule>('eventLinks')
  const [rules, setRules] = useState<EventLinkRule[]>(() => saved.list ?? [])
  const resumed = useResumeCount()
  useEffect(() => {
    if (!backendConfigured) return
    const sub = client!.models.EventLink.observeQuery(paged()).subscribe({
      next: ({ items, isSynced }) => {
        const list = accept(() => items.map((r) => ({ a: r.seriesA, b: r.seriesB, same: r.same })), isSynced)
        if (!list) return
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
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- resumed reloads link rules missed while offline so acknowledged pending edits can be removed
  }, [accept, resumed])
  return rules
}

export function useEventLinks(): EventLinkRule[] {
  const server = useServerRules()
  const v = useSyncExternalStore(subscribe, () => version)
  return useMemo(() => {
    void v
    const out = new Map(server.map((r) => [pairKey(r.a, r.b), r]))
    for (const [key, r] of pending) out.set(key, r)
    return [...out.values()]
    // oxlint-disable-next-line react/memo-dependencies -- v tracks in-place edits to pending that must invalidate the merge even when server is unchanged
  }, [server, v])
}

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
