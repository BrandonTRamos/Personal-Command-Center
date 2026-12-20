import { toHomeFact } from './modelRows'
import { mockHomeFacts } from '../data/mock'
import type { HomeFact } from '../data/types'
import { backendConfigured, client } from './backend'
import { homeFactLabel, type HomeFactFields } from './homeFacts'
import { paged } from './pageSize'
import { listEdits, liveList, localList, mapRows } from './useLiveList'

export type HomeFactsApi = {
  facts: HomeFact[]
  ready: boolean
  add: (fields: HomeFactFields) => void
  update: (id: string, fields: HomeFactFields) => void
  remove: (id: string) => void
}

const newFact = (fields: HomeFactFields, id: string, now: string): HomeFact => ({
  id,
  ...fields,
  createdAt: now,
  updatedAt: now,
})
const editFact = (fact: HomeFact, fields: HomeFactFields, now: string): HomeFact => ({
  ...fact,
  ...fields,
  updatedAt: now,
})

const useHomeFactList = backendConfigured
  ? liveList('homeFacts', 'Home fact', () => client!.models.HomeFact.observeQuery(paged()), mapRows(toHomeFact))
  : localList(() => mockHomeFacts(new Date()))
const useHomeFactEdits = listEdits<HomeFact, HomeFactFields>({
  label: homeFactLabel,
  newItem: newFact,
  edit: editFact,
  create: ({ id, label, value, area }) => client!.models.HomeFact.create({ id, label, value, area }),
  update: ({ id, label, value, area }) => client!.models.HomeFact.update({ id, label, value, area }),
  remove: (id) => client!.models.HomeFact.delete({ id }),
})

export function useHomeFacts(): HomeFactsApi {
  const list = useHomeFactList()
  return { facts: list.items, ready: list.ready, ...useHomeFactEdits(list) }
}
