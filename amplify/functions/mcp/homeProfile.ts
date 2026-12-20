// The Home profile tools (get_home_profile, save_home_fact, save_vendor) over small Home fact and Vendor stores. No AWS imports.
import type { HomeFact, Vendor } from '../../../src/data/types'
import { checkHomeFact, homeFactGroups, jobAreas, type HomeFactFields } from '../../../src/lib/homeFacts'
import { jobsUsingVendor, maintenanceGroups, type MaintenanceGroup } from '../../../src/lib/maintenance'
import { removeVendor, setUsualVendor, type MaintenanceStore } from '../../../src/lib/maintenanceStore'
import { checkVendor, sortVendors, type VendorFields } from '../../../src/lib/vendors'
import { HouseError, validateKeys } from './house'

export type HomeFactStore = {
  list(): Promise<HomeFact[]>
  /** Adds a fact and returns it as saved. */
  create(input: HomeFactFields & { source: string }): Promise<HomeFact>
  /** Replaces the fact's label, value and area (not who added it) and returns it as saved. */
  update(id: string, fields: HomeFactFields): Promise<HomeFact>
  remove(id: string): Promise<void>
}

export type VendorStore = {
  list(): Promise<Vendor[]>
  /** Adds a Vendor and returns it as saved. */
  create(input: VendorFields & { source: string }): Promise<Vendor>
  /** Replaces the Vendor's fields (one left out is cleared; not who added it) and returns it as saved. */
  update(id: string, fields: VendorFields): Promise<Vendor>
  remove(id: string): Promise<void>
}

/** A Home fact as agents see it: `addedBy` is the agent that added it, or "user". */
function factView(f: HomeFact) {
  return { id: f.id, label: f.label, value: f.value, area: f.area, addedBy: f.source ?? 'user' }
}

/** A Vendor as agents see it: empty fields are null, `addedBy` is the agent or "user", `jobs` the Jobs that usually use it, by title. */
function vendorView(v: Vendor, groups: MaintenanceGroup[]) {
  return {
    id: v.id,
    name: v.name,
    phone: v.phone ?? null,
    email: v.email ?? null,
    services: v.services ?? null,
    notes: v.notes ?? null,
    addedBy: v.source ?? 'user',
    jobs: jobsUsingVendor(groups, v.id)
      .map((g) => ({ id: g.id, title: g.current!.title, archived: g.archived }))
      .sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }) || a.id.localeCompare(b.id)),
  }
}

/** Every Home fact, grouped by area (areas and labels alphabetical, as in the app's Home view), and every Vendor by name. */
export async function readHomeProfile(
  store: HomeFactStore,
  vendors: VendorStore,
  maintenance: MaintenanceStore,
  args: Record<string, unknown>,
) {
  validateKeys(args, [])
  const [facts, list, tasks] = await Promise.all([store.list(), vendors.list(), maintenance.list()])
  const groups = maintenanceGroups(tasks)
  return {
    areas: homeFactGroups(facts).map((g) => ({ area: g.area, facts: g.facts.map(factView) })),
    vendors: sortVendors(list).map((v) => vendorView(v, groups)),
  }
}

const FIELDS = ['label', 'value', 'area'] as const

/**
 * Adds a Home fact (no `id`), tagged with the agent's name; edits the one with that `id` (only the given fields
 * change, who added it stays); or removes it (`id` and `remove: true`). Same rules as the app (`checkHomeFact`): a
 * duplicate label in the same area is refused with the existing fact's id.
 */
export async function saveHomeFact(
  store: HomeFactStore,
  maintenance: MaintenanceStore,
  args: Record<string, unknown>,
  agent: string,
) {
  validateKeys(args, ['id', 'remove', ...FIELDS])
  const { id, remove } = args
  if (id !== undefined && typeof id !== 'string') throw new HouseError('id must be a string')
  if (remove !== undefined && remove !== true) throw new HouseError('remove must be true; leave it out to add or edit')
  const given = FIELDS.filter((k) => k in args)
  if (remove && id === undefined) throw new HouseError('remove needs the id of the fact to remove')
  if (remove && given.length) throw new HouseError('remove takes only id')
  if (id !== undefined && !remove && !given.length)
    throw new HouseError('Nothing to change: pass label, value or area, or remove: true')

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
    throw new HouseError(
      existing ? `${check.error} (id ${existing}). Use save_home_fact with id ${existing} to change it.` : check.error,
    )
  }
  if (fact) return { fact: factView(await store.update(fact.id, check.fields)) }
  return { fact: factView(await store.create({ ...check.fields, source: agent })) }
}

const VENDOR_FIELDS = ['name', 'phone', 'email', 'services', 'notes'] as const
const JOB_LISTS = ['usual_for', 'clear_usual_for'] as const

/** A job list argument: job ids (or any of their occurrence ids), each a known, unarchived Job with an open occurrence. */
function jobList(value: unknown, name: string, groups: MaintenanceGroup[]): MaintenanceGroup[] {
  if (value === undefined) return []
  if (!Array.isArray(value) || value.some((id) => typeof id !== 'string'))
    throw new HouseError(`${name} must be a list of job ids`)
  return (value as string[]).map((id) => {
    const group = groups.find((g) => g.id === id || g.current?.id === id || g.history.some((t) => t.id === id))
    if (!group) throw new HouseError(`No House job with id ${id}. Read get_house for the ids.`)
    const title = `“${(group.current ?? group.root).title}” (id ${group.id})`
    if (group.archived)
      throw new HouseError(`${title} is archived. Use house_action restore before changing its usual Vendor.`)
    if (!group.current)
      throw new HouseError(`${title} is waiting for its next occurrence. Use house_action retry first.`)
    return group
  })
}

/**
 * Adds a Vendor (no `id`), tagged with the agent's name; edits the one with that `id` (only the given fields change,
 * "" or null clears an optional one, who added it stays); or removes it (`id` and `remove: true`), clearing it from
 * its Jobs. Same rules as the app (`checkVendor`): a duplicate name is refused with the existing Vendor's id.
 * `usual_for` makes it those Jobs' usual Vendor and `clear_usual_for` takes it off those Jobs (ones using a different
 * Vendor are left alone); every Job is checked before anything is written.
 */
export async function saveVendor(
  store: VendorStore,
  maintenance: MaintenanceStore,
  args: Record<string, unknown>,
  agent: string,
) {
  validateKeys(args, ['id', 'remove', ...VENDOR_FIELDS, ...JOB_LISTS])
  const { id, remove } = args
  if (id !== undefined && typeof id !== 'string') throw new HouseError('id must be a string')
  if (remove !== undefined && remove !== true) throw new HouseError('remove must be true; leave it out to add or edit')
  const given = VENDOR_FIELDS.filter((k) => k in args)
  if (remove && id === undefined) throw new HouseError('remove needs the id of the Vendor to remove')
  if (remove && Object.keys(args).length > 2) throw new HouseError('remove takes only id')
  if (id !== undefined && !remove && !given.length && !JOB_LISTS.some((k) => k in args)) {
    throw new HouseError(
      'Nothing to change: pass name, phone, email, services, notes, usual_for or clear_usual_for, or remove: true',
    )
  }

  const [vendors, tasks] = await Promise.all([store.list(), maintenance.list()])
  const vendor = id === undefined ? undefined : vendors.find((v) => v.id === id)
  if (id !== undefined && !vendor) throw new HouseError(`No Vendor with id ${id}. Read get_home_profile for the ids.`)
  if (vendor && remove) {
    const { cleared, failed } = (await removeVendor(maintenance, vendor.id, (vendorId) => store.remove(vendorId)))!
    if (failed)
      throw new HouseError(
        `${vendor.name} (id ${vendor.id}) was removed, but ${failed} ${failed === 1 ? 'job still names' : 'jobs still name'} it (they show no usual Vendor). Read get_house before retrying.`,
      )
    return { removed: { id: vendor.id, name: vendor.name }, jobs_cleared: cleared }
  }

  const groups = maintenanceGroups(tasks)
  const use = jobList(args.usual_for, 'usual_for', groups)
  const clear = jobList(args.clear_usual_for, 'clear_usual_for', groups)
  const both = use.find((g) => clear.includes(g))
  if (both) throw new HouseError(`Job ${both.id} is in both usual_for and clear_usual_for`)
  let saved = vendor
  if (!vendor || given.length) {
    const input = vendor ? { ...vendor, ...Object.fromEntries(given.map((k) => [k, args[k]])) } : args
    const check = checkVendor(input, { vendors, id: vendor?.id })
    if (!check.ok) {
      const existing = check.existingId
      throw new HouseError(
        existing ? `${check.error} (id ${existing}). Use save_vendor with id ${existing} to change it.` : check.error,
      )
    }
    saved = vendor
      ? await store.update(vendor.id, check.fields)
      : await store.create({ ...check.fields, source: agent })
  }
  const changes = [
    ...use.filter((g) => g.current!.usualVendorId !== saved!.id).map((g) => [g, saved!.id] as const),
    ...clear.filter((g) => g.current!.usualVendorId === saved!.id).map((g) => [g, null] as const),
  ]
  for (const [group, vendorId] of changes) {
    try {
      await setUsualVendor(maintenance, group.current!.id, vendorId)
    } catch {
      throw new HouseError(
        `${saved!.name} (id ${saved!.id}) was saved, but changing the usual Vendor of “${group.current!.title}” (id ${group.id}) failed. Read get_home_profile before retrying.`,
      )
    }
  }
  return { vendor: vendorView(saved!, changes.length ? maintenanceGroups(await maintenance.list()) : groups) }
}
