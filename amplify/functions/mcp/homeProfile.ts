// The Home profile tools (get_home_profile, save_home_fact) over a small Home fact store. No AWS imports.
import type { HomeFact } from '../../../src/data/types'
import { checkHomeFact, homeFactGroups, jobAreas, type HomeFactFields } from '../../../src/lib/homeFacts'
import type { MaintenanceStore } from '../../../src/lib/maintenanceStore'
import { HouseError } from './house'

export type HomeFactStore = {
  list(): Promise<HomeFact[]>
  /** Adds a fact and returns it as saved. */
  create(input: HomeFactFields & { source: string }): Promise<HomeFact>
  /** Replaces the fact's label, value and area (not who added it) and returns it as saved. */
  update(id: string, fields: HomeFactFields): Promise<HomeFact>
  remove(id: string): Promise<void>
}

/** A Home fact as agents see it: `addedBy` is the agent that added it, or "user". */
function factView(f: HomeFact) {
  return { id: f.id, label: f.label, value: f.value, area: f.area, addedBy: f.source ?? 'user' }
}

const validateKeys = (args: Record<string, unknown>, keys: string[]) => {
  for (const key of Object.keys(args)) if (!keys.includes(key)) throw new HouseError(`Unknown field: ${key}`)
}

/** Every Home fact, grouped by area (areas and labels alphabetical, as in the app's Home view). */
export async function readHomeProfile(store: HomeFactStore, args: Record<string, unknown>) {
  validateKeys(args, [])
  return { areas: homeFactGroups(await store.list()).map((g) => ({ area: g.area, facts: g.facts.map(factView) })) }
}

const FIELDS = ['label', 'value', 'area'] as const

/**
 * Adds a Home fact (no `id`), tagged with the agent's name; edits the one with that `id` (only the given fields
 * change, who added it stays); or removes it (`id` and `remove: true`). Same rules as the app (`checkHomeFact`): a
 * duplicate label in the same area is refused with the existing fact's id.
 */
export async function saveHomeFact(store: HomeFactStore, maintenance: MaintenanceStore, args: Record<string, unknown>, agent: string) {
  validateKeys(args, ['id', 'remove', ...FIELDS])
  const { id, remove } = args
  if (id !== undefined && typeof id !== 'string') throw new HouseError('id must be a string')
  if (remove !== undefined && remove !== true) throw new HouseError('remove must be true; leave it out to add or edit')
  const given = FIELDS.filter((k) => k in args)
  if (remove && id === undefined) throw new HouseError('remove needs the id of the fact to remove')
  if (remove && given.length) throw new HouseError('remove takes only id')
  if (id !== undefined && !remove && !given.length) throw new HouseError('Nothing to change: pass label, value or area, or remove: true')

  const [facts, tasks] = await Promise.all([store.list(), maintenance.list()])
  const fact = id === undefined ? undefined : facts.find((f) => f.id === id)
  if (id !== undefined && !fact) throw new HouseError(`No Home fact with id ${id}. Read get_home_profile for the ids.`)
  if (fact && remove) {
    await store.remove(fact.id)
    return { removed: { id: fact.id, label: fact.label, area: fact.area } }
  }
  const input = fact ? { ...fact, ...Object.fromEntries(given.map((k) => [k, args[k]])) } : args
  const check = checkHomeFact(input, { facts, areas: jobAreas(tasks), id: fact?.id })
  if (!check.ok) {
    const existing = check.existingId
    throw new HouseError(existing ? `${check.error} (id ${existing}). Use save_home_fact with id ${existing} to change it.` : check.error)
  }
  if (fact) return { fact: factView(await store.update(fact.id, check.fields)) }
  return { fact: factView(await store.create({ ...check.fields, source: agent })) }
}
