import { useCallback, useEffect, useState } from 'react'
import { mockHomeFacts } from '../data/mock'
import type { HomeFact } from '../data/types'
import { backendConfigured, client } from './backend'
import { homeFactLabel, type HomeFactFields } from './homeFacts'
import { paged } from './pageSize'
import { useResumeCount } from './resume'
import { useOptimisticList } from './useOptimistic'
import { useSavedCopy } from './useSavedCopy'

export type HomeFactsApi = {
  /** Every Home fact. */
  facts: HomeFact[]
  /** False until the first list (saved or live) has arrived. */
  ready: boolean
  /** Fields already checked with `checkHomeFact`. */
  add: (fields: HomeFactFields) => void
  update: (id: string, fields: HomeFactFields) => void
  remove: (id: string) => void
}

function useLocalHomeFacts(): HomeFactsApi {
  const [facts, setFacts] = useState<HomeFact[]>(() => mockHomeFacts(new Date()))
  return {
    facts,
    ready: true,
    add: useCallback((fields: HomeFactFields) => {
      const now = new Date().toISOString()
      setFacts((prev) => [...prev, { id: crypto.randomUUID(), ...fields, createdAt: now, updatedAt: now }])
    }, []),
    update: useCallback(
      (id: string, fields: HomeFactFields) =>
        setFacts((prev) => prev.map((f) => (f.id === id ? { ...f, ...fields, updatedAt: new Date().toISOString() } : f))),
      [],
    ),
    remove: useCallback((id: string) => setFacts((prev) => prev.filter((f) => f.id !== id)), []),
  }
}

// Like orders: changes show at once (useOptimisticList), and a cold start shows the copy saved on this device.
function useBackendHomeFacts(): HomeFactsApi {
  const { saved, accept } = useSavedCopy<HomeFact>('homeFacts')
  const { items, receive, write } = useOptimisticList<HomeFact>(() => saved ?? [])
  const [ready, setReady] = useState(saved !== null)
  const resumed = useResumeCount()

  useEffect(() => {
    const sub = client!.models.HomeFact.observeQuery(paged()).subscribe({
      next: ({ items, isSynced }) => {
        const list = accept(
          () =>
            items.map((f): HomeFact => ({
              id: f.id,
              label: f.label,
              value: f.value,
              area: f.area,
              source: f.source ?? undefined,
              createdAt: f.createdAt,
              updatedAt: f.updatedAt,
            })),
          isSynced,
        )
        if (!list) return
        receive(list)
        setReady(true)
      },
      error: (err) => {
        setReady(true)
        console.error('Home fact subscription failed', err)
      },
    })
    return () => sub.unsubscribe()
  }, [accept, receive, resumed])

  const find = useCallback((id: string) => items.find((f) => f.id === id), [items])

  const add = useCallback(
    (fields: HomeFactFields) => {
      // The id is made here so the row shown now is the same row the server sends back.
      const id = crypto.randomUUID()
      const now = new Date().toISOString()
      const fact: HomeFact = { id, ...fields, createdAt: now, updatedAt: now }
      void write(id, fact, `add “${homeFactLabel(fact)}”`, () => client!.models.HomeFact.create({ id, ...fields }), { creates: true })
    },
    [write],
  )

  const update = useCallback(
    (id: string, fields: HomeFactFields) => {
      const fact = find(id)
      if (!fact) return
      const shown: HomeFact = { ...fact, ...fields, updatedAt: new Date().toISOString() }
      // Only the sheet's fields are written; who added it stays.
      void write(id, shown, `save “${homeFactLabel(shown)}”`, () => client!.models.HomeFact.update({ id, ...fields }))
    },
    [find, write],
  )

  const remove = useCallback(
    (id: string) => {
      const fact = find(id)
      if (!fact) return
      void write(id, null, `delete “${homeFactLabel(fact)}”`, () => client!.models.HomeFact.delete({ id }))
    },
    [find, write],
  )

  return { facts: items, ready, add, update, remove }
}

/** The Home profile's facts (House > Home and each Job's details), and what can be done with them. */
export const useHomeFacts = backendConfigured ? useBackendHomeFacts : useLocalHomeFacts
