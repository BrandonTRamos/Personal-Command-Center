import type { Task, Vendor } from '../data/types'
import { bookingVendorOf, isBooked } from './booking'
import { maintenanceWhoChoice } from './maintenance'

export const SERVICE_COST_MAX = 1_000_000
export const SERVICE_NOTES_MAX = 5000
export const SERVICE_BY_MAX = 200

export type ServiceWho = { vendorId: string } | { name: string }
export type ServiceDetails = { who?: ServiceWho | null; cost?: number | null; notes?: string | null }
export type ServiceFields = Pick<Task, 'serviceBy' | 'serviceVendorId' | 'serviceCost' | 'serviceNotes'>
export const NO_SERVICE_DETAILS: ServiceFields = {
  serviceBy: undefined,
  serviceVendorId: undefined,
  serviceCost: undefined,
  serviceNotes: undefined,
}

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
export const formatServiceCost = (cost: number) => money.format(cost)

export function checkServiceCost(cost: number): number {
  if (typeof cost !== 'number' || !Number.isFinite(cost))
    throw new Error('Enter the cost in dollars, like 120 or 89.50.')
  if (cost < 0) throw new Error('The cost can’t be negative.')
  if (cost > SERVICE_COST_MAX) throw new Error(`The cost can be at most ${formatServiceCost(SERVICE_COST_MAX)}.`)
  const cents = Math.round(cost * 100)
  if (Math.abs(cents - cost * 100) > 1e-6) throw new Error('The cost can have at most two decimal places (cents).')
  return cents / 100
}

export function parseServiceCost(text: string): number | null {
  const cleaned = text.trim().replace(/^\$/, '').replace(/,/g, '').trim()
  if (!cleaned) return null
  if (cleaned.startsWith('-')) throw new Error('The cost can’t be negative.')
  if (!/^(\d+(\.\d*)?|\.\d+)$/.test(cleaned)) throw new Error('Enter the cost in dollars, like 120 or 89.50.')
  if (/\.\d{3,}$/.test(cleaned)) throw new Error('The cost can have at most two decimal places (cents).')
  return checkServiceCost(Number(cleaned))
}

export function checkServiceDetails(details: ServiceDetails, vendors: Vendor[]): Partial<ServiceFields> {
  const fields: Partial<ServiceFields> = {},
    { who, cost, notes } = details
  if (who === null) Object.assign(fields, { serviceBy: undefined, serviceVendorId: undefined })
  else if (who && 'vendorId' in who) {
    const vendor = vendors.find((v) => v.id === who.vendorId)
    if (!vendor) throw new Error('That vendor isn’t in your list. Pick another, or type a name.')
    Object.assign(fields, { serviceBy: vendor.name, serviceVendorId: vendor.id })
  } else if (who) {
    const name = typeof who.name === 'string' ? who.name.trim() : ''
    if (!name) throw new Error('Enter who did it, or choose You.')
    if (name.length > SERVICE_BY_MAX) throw new Error(`Who did it can be at most ${SERVICE_BY_MAX} characters.`)
    Object.assign(fields, { serviceBy: name, serviceVendorId: undefined })
  }
  if (cost !== undefined) fields.serviceCost = cost === null ? undefined : checkServiceCost(cost)
  if (notes !== undefined) {
    const text = notes?.trim() ?? ''
    if (text.length > SERVICE_NOTES_MAX) throw new Error(`Visit notes can be at most ${SERVICE_NOTES_MAX} characters.`)
    fields.serviceNotes = text || undefined
  }
  return fields
}

export function defaultServiceWho(task: Task, vendors: Vendor[]): ServiceWho | null {
  const booked = isBooked(task) ? bookingVendorOf(task, vendors) : undefined
  if (booked) return { vendorId: booked.id }
  const usual = task.usualVendorId ? vendors.find((v) => v.id === task.usualVendorId) : undefined
  return usual && maintenanceWhoChoice(task.maintenanceWho) === 'Pro' ? { vendorId: usual.id } : null
}

export const serviceByLabel = (task: Pick<Task, 'serviceBy'>) => task.serviceBy || 'You'
export const serviceSummary = (task: Pick<Task, 'serviceBy' | 'serviceCost'>) =>
  [serviceByLabel(task), task.serviceCost == null ? '' : formatServiceCost(task.serviceCost)]
    .filter(Boolean)
    .join(' · ')
export const serviceCostLabel = (task: Pick<Task, 'serviceCost'>) =>
  task.serviceCost == null ? 'Not recorded' : formatServiceCost(task.serviceCost)

export type ServiceForm = { who: string; name: string; cost: string; notes: string }

export function serviceForm(task: Task, vendors: Vendor[], fallback: ServiceWho | null = null): ServiceForm {
  const cost = task.serviceCost == null ? '' : task.serviceCost.toFixed(2),
    notes = task.serviceNotes ?? ''
  if (task.serviceBy) {
    const vendor = vendors.find((v) => v.id === task.serviceVendorId && v.name === task.serviceBy)
    return vendor
      ? { who: `vendor:${vendor.id}`, name: '', cost, notes }
      : { who: 'other', name: task.serviceBy, cost, notes }
  }
  const who = !fallback ? '' : 'vendorId' in fallback ? `vendor:${fallback.vendorId}` : 'other'
  return { who, name: fallback && 'name' in fallback ? fallback.name : '', cost, notes }
}

export function serviceFormDetails(form: ServiceForm, initial?: ServiceForm): ServiceDetails {
  const untouched = initial && form.who === initial.who && (form.who !== 'other' || form.name === initial.name)
  const who: ServiceWho | null = form.who.startsWith('vendor:')
    ? { vendorId: form.who.slice(7) }
    : form.who === 'other'
      ? { name: form.name }
      : null
  const details: ServiceDetails = {
    ...(untouched ? {} : { who }),
    cost: parseServiceCost(form.cost),
    notes: form.notes.trim() || null,
  }
  checkServiceDetails({ ...details, who: who && 'name' in who ? who : undefined }, [])
  return details
}
