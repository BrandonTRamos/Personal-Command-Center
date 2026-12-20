import { toVendor } from './modelRows'
import { mockVendors } from '../data/mock'
import type { Vendor } from '../data/types'
import { backendConfigured, client } from './backend'
import { vendorLabel, type VendorFields } from './vendors'
import { paged } from './pageSize'
import { listEdits, liveList, localList, mapRows } from './useLiveList'

export type VendorsApi = {
  vendors: Vendor[]
  ready: boolean
  add: (fields: VendorFields) => void
  update: (id: string, fields: VendorFields) => void
  remove: (id: string) => Promise<boolean>
}

const newVendor = (fields: VendorFields, id: string, now: string): Vendor => ({
  id,
  ...fields,
  createdAt: now,
  updatedAt: now,
})
const withFields = (
  { phone: _p, email: _e, services: _s, notes: _n, ...rest }: Vendor,
  fields: VendorFields,
  now: string,
): Vendor => ({
  ...rest,
  ...fields,
  updatedAt: now,
})
const row = (f: VendorFields) => ({
  name: f.name,
  phone: f.phone ?? null,
  email: f.email ?? null,
  services: f.services ?? null,
  notes: f.notes ?? null,
})

const useVendorList = backendConfigured
  ? liveList('vendors', 'Vendor', () => client!.models.Vendor.observeQuery(paged()), mapRows(toVendor))
  : localList(() => mockVendors(new Date()))
const useVendorEdits = listEdits<Vendor, VendorFields>({
  label: vendorLabel,
  newItem: newVendor,
  edit: withFields,
  create: (v) => client!.models.Vendor.create({ id: v.id, ...row(v) }),
  update: (v) => client!.models.Vendor.update({ id: v.id, ...row(v) }),
  remove: (id) => client!.models.Vendor.delete({ id }),
})

export function useVendors(): VendorsApi {
  const list = useVendorList()
  return { vendors: list.items, ready: list.ready, ...useVendorEdits(list) }
}
