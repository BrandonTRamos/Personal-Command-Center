import { useCallback, useState } from 'react'
import { toHomeFact } from './modelRows'
import { mockHomeFacts } from '../data/mock'
import type { HomeFact } from '../data/types'
import { backendConfigured, client } from './backend'
import { homeFactLabel, type HomeFactFields } from './homeFacts'
import { paged } from './pageSize'
import { listEdits, liveList, mapRows } from './useLiveList'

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

const useHomeFactList = liveList(
  'homeFacts', 'Home fact',
  () => client!.models.HomeFact.observeQuery(paged()),
  mapRows(toHomeFact),
)

const useHomeFactEdits = listEdits<HomeFact, HomeFactFields>({
  label: homeFactLabel,
  newItem: (fields, id, now) => ({ id, ...fields, createdAt: now, updatedAt: now }),
  edit: (fact, fields, now) => ({ ...fact, ...fields, updatedAt: now }),
  create: ({ id, label, value, area }) => client!.models.HomeFact.create({ id, label, value, area }),
  update: ({ id, label, value, area }) => client!.models.HomeFact.update({ id, label, value, area }),
  remove: id => client!.models.HomeFact.delete({ id }),
})

function useBackendHomeFacts(): HomeFactsApi {
  const list = useHomeFactList()
  const edits = useHomeFactEdits(list)
  return { facts: list.items, ready: list.ready, ...edits }
}

/** The Home profile's facts (House > Home and each Job's details), and what can be done with them. */
export const useHomeFacts = backendConfigured ? useBackendHomeFacts : useLocalHomeFacts
