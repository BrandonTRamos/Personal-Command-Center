import { useCallback, useState } from 'react'
import { toVendor } from './modelRows'
import { mockVendors } from '../data/mock'
import type { Vendor } from '../data/types'
import { backendConfigured, client } from './backend'
import { vendorLabel, type VendorFields } from './vendors'
import { paged } from './pageSize'
import { listEdits, liveList, mapRows } from './useLiveList'

export type VendorsApi = {
  /** Every Vendor. */
  vendors: Vendor[]
  /** False until the first list (saved or live) has arrived. */
  ready: boolean
  /** Fields already checked with `checkVendor`; an optional field left out is cleared. */
  add: (fields: VendorFields) => void
  update: (id: string, fields: VendorFields) => void
  /** True once the server has deleted it (false: the red message is shown and the Vendor is back). */
  remove: (id: string) => Promise<boolean>
}

/** A Vendor with the sheet's fields in place of its own: fields left out are cleared, who added it stays. */
function withFields(vendor: Vendor, fields: VendorFields, now: string): Vendor {
  const { phone: _p, email: _e, services: _s, notes: _n, ...rest } = vendor
  return { ...rest, ...fields, updatedAt: now }
}

/** The fields as written to the server, with null for an empty one so it's cleared there too. */
const row = (fields: VendorFields) => ({
  name: fields.name,
  phone: fields.phone ?? null,
  email: fields.email ?? null,
  services: fields.services ?? null,
  notes: fields.notes ?? null,
})

function useLocalVendors(): VendorsApi {
  const [vendors, setVendors] = useState<Vendor[]>(() => mockVendors(new Date()))
  return {
    vendors,
    ready: true,
    add: useCallback((fields: VendorFields) => {
      const now = new Date().toISOString()
      setVendors((prev) => [...prev, { id: crypto.randomUUID(), ...fields, createdAt: now, updatedAt: now }])
    }, []),
    update: useCallback((id: string, fields: VendorFields) => setVendors((prev) => prev.map((v) => (v.id === id ? withFields(v, fields, new Date().toISOString()) : v))), []),
    remove: useCallback(async (id: string) => {
      setVendors((prev) => prev.filter((v) => v.id !== id))
      return true
    }, []),
  }
}

const useVendorList = liveList(
  'vendors', 'Vendor',
  () => client!.models.Vendor.observeQuery(paged()),
  mapRows(toVendor),
)

const useVendorEdits = listEdits<Vendor, VendorFields>({
  label: vendorLabel,
  newItem: (fields, id, now) => ({ id, ...fields, createdAt: now, updatedAt: now }),
  edit: withFields,
  create: (vendor) => client!.models.Vendor.create({ id: vendor.id, ...row(vendor) }),
  update: (vendor) => client!.models.Vendor.update({ id: vendor.id, ...row(vendor) }),
  remove: id => client!.models.Vendor.delete({ id }),
})

function useBackendVendors(): VendorsApi {
  const list = useVendorList()
  const edits = useVendorEdits(list)
  return { vendors: list.items, ready: list.ready, ...edits }
}

/** House's Vendor list (House > Home), and what can be done with it. */
export const useVendors = backendConfigured ? useBackendVendors : useLocalVendors
