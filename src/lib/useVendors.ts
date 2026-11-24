import { useCallback, useEffect, useState } from 'react'
import { mockVendors } from '../data/mock'
import type { Vendor } from '../data/types'
import { backendConfigured, client } from './backend'
import { vendorLabel, type VendorFields } from './vendors'
import { paged } from './pageSize'
import { useResumeCount } from './resume'
import { useOptimisticList } from './useOptimistic'
import { useSavedCopy } from './useSavedCopy'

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
function withFields(vendor: Vendor, fields: VendorFields): Vendor {
  const { phone: _p, email: _e, services: _s, notes: _n, ...rest } = vendor
  return { ...rest, ...fields, updatedAt: new Date().toISOString() }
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
    update: useCallback((id: string, fields: VendorFields) => setVendors((prev) => prev.map((v) => (v.id === id ? withFields(v, fields) : v))), []),
    remove: useCallback(async (id: string) => {
      setVendors((prev) => prev.filter((v) => v.id !== id))
      return true
    }, []),
  }
}

// Like Home facts and orders: changes show at once (useOptimisticList), and a cold start shows the copy saved on this device.
function useBackendVendors(): VendorsApi {
  const { saved, accept } = useSavedCopy<Vendor>('vendors')
  const { items, receive, write } = useOptimisticList<Vendor>(() => saved ?? [])
  const [ready, setReady] = useState(saved !== null)
  const resumed = useResumeCount()

  useEffect(() => {
    const sub = client!.models.Vendor.observeQuery(paged()).subscribe({
      next: ({ items, isSynced }) => {
        const list = accept(
          () =>
            items.map((v): Vendor => ({
              id: v.id,
              name: v.name,
              phone: v.phone ?? undefined,
              email: v.email ?? undefined,
              services: v.services ?? undefined,
              notes: v.notes ?? undefined,
              source: v.source ?? undefined,
              createdAt: v.createdAt,
              updatedAt: v.updatedAt,
            })),
          isSynced,
        )
        if (!list) return
        receive(list)
        setReady(true)
      },
      error: (err) => {
        setReady(true)
        console.error('Vendor subscription failed', err)
      },
    })
    return () => sub.unsubscribe()
  }, [accept, receive, resumed])

  const find = useCallback((id: string) => items.find((v) => v.id === id), [items])

  const add = useCallback(
    (fields: VendorFields) => {
      // The id is made here so the row shown now is the same row the server sends back.
      const id = crypto.randomUUID()
      const now = new Date().toISOString()
      const vendor: Vendor = { id, ...fields, createdAt: now, updatedAt: now }
      void write(id, vendor, `add “${vendorLabel(vendor)}”`, () => client!.models.Vendor.create({ id, ...row(fields) }), { creates: true })
    },
    [write],
  )

  const update = useCallback(
    (id: string, fields: VendorFields) => {
      const vendor = find(id)
      if (!vendor) return
      const shown = withFields(vendor, fields)
      // Only the sheet's fields are written; who added it stays.
      void write(id, shown, `save “${vendorLabel(shown)}”`, () => client!.models.Vendor.update({ id, ...row(fields) }))
    },
    [find, write],
  )

  const remove = useCallback(
    (id: string) => {
      const vendor = find(id)
      if (!vendor) return Promise.resolve(false)
      return write(id, null, `delete “${vendorLabel(vendor)}”`, () => client!.models.Vendor.delete({ id }))
    },
    [find, write],
  )

  return { vendors: items, ready, add, update, remove }
}

/** House's Vendor list (House > Home), and what can be done with it. */
export const useVendors = backendConfigured ? useBackendVendors : useLocalVendors
