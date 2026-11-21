// Service details on a completed House Occurrence: who did it, what it cost and notes on the visit. Pure, shared by
// the app and the agent tools, like the notes and orders rules.
import type { Task, Vendor } from '../data/types'
import { bookingVendorOf, isBooked } from './booking'
import { maintenanceWhoChoice } from './maintenance'

export const SERVICE_COST_MAX = 1_000_000
export const SERVICE_NOTES_MAX = 5000
export const SERVICE_BY_MAX = 200

/** Who did it: a Vendor from the list (its name is stored as it is now), a typed name, or null for Brandon himself. */
export type ServiceWho = { vendorId: string } | { name: string }
/** A change to Service details: a field left out stays as it is, null clears it (for `who`, null = Brandon). */
export type ServiceDetails = { who?: ServiceWho | null; cost?: number | null; notes?: string | null }
export type ServiceFields = Pick<Task, 'serviceBy' | 'serviceVendorId' | 'serviceCost' | 'serviceNotes'>
/** Every Service details field, cleared: what a new Occurrence starts with. */
export const NO_SERVICE_DETAILS: ServiceFields = { serviceBy: undefined, serviceVendorId: undefined, serviceCost: undefined, serviceNotes: undefined }

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
/** "$1,234.50". */
export const formatServiceCost = (cost: number) => money.format(cost)

export function checkServiceCost(cost: number): number {
  if (typeof cost !== 'number' || !Number.isFinite(cost)) throw new Error('Enter the cost in dollars, like 120 or 89.50.')
  if (cost < 0) throw new Error('The cost can’t be negative.')
  if (cost > SERVICE_COST_MAX) throw new Error(`The cost can be at most ${formatServiceCost(SERVICE_COST_MAX)}.`)
  const cents = Math.round(cost * 100)
  if (Math.abs(cents - cost * 100) > 1e-6) throw new Error('The cost can have at most two decimal places (cents).')
  return cents / 100
}

/** The cost box's text as dollars: '' = no cost; "$1,250.5" = 1250.5. Throws a plain message otherwise. */
export function parseServiceCost(text: string): number | null {
  const cleaned = text.trim().replace(/^\$/, '').replace(/,/g, '').trim()
  if (!cleaned) return null
  if (cleaned.startsWith('-')) throw new Error('The cost can’t be negative.')
  if (!/^(\d+(\.\d*)?|\.\d+)$/.test(cleaned)) throw new Error('Enter the cost in dollars, like 120 or 89.50.')
  if (/\.\d{3,}$/.test(cleaned)) throw new Error('The cost can have at most two decimal places (cents).')
  return checkServiceCost(Number(cleaned))
}

/**
 * Checks a change and turns it into the Task fields to write: only the fields given, undefined = clear.
 * A Vendor must be in `vendors`; its name is stored as text, so removing the Vendor later never changes history.
 */
export function checkServiceDetails(details: ServiceDetails, vendors: Vendor[]): Partial<ServiceFields> {
  const fields: Partial<ServiceFields> = {}
  const { who, cost, notes } = details
  if (who === null) Object.assign(fields, { serviceBy: undefined, serviceVendorId: undefined })
  else if (who && 'vendorId' in who) {
    const vendor = vendors.find(v => v.id === who.vendorId)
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

/**
 * Who did it when nobody says: the booked Vendor when the Occurrence is Booked, else the Job's usual Vendor when the
 * Job is Pro (a mixed imported label doesn't count), else Brandon (null). `task` is the open Occurrence being completed.
 */
export function defaultServiceWho(task: Task, vendors: Vendor[]): ServiceWho | null {
  const booked = isBooked(task) ? bookingVendorOf(task, vendors) : undefined
  if (booked) return { vendorId: booked.id }
  const usual = task.usualVendorId ? vendors.find(v => v.id === task.usualVendorId) : undefined
  return usual && maintenanceWhoChoice(task.maintenanceWho) === 'Pro' ? { vendorId: usual.id } : null
}

/** Who did a visit, as History shows it: the stored name, or "You". */
export const serviceByLabel = (task: Pick<Task, 'serviceBy'>) => task.serviceBy || 'You'

/** "Acme Heating · $120.00", or "You" when nothing but the default is recorded. */
export const serviceSummary = (task: Pick<Task, 'serviceBy' | 'serviceCost'>) =>
  [serviceByLabel(task), task.serviceCost == null ? '' : formatServiceCost(task.serviceCost)].filter(Boolean).join(' · ')
/** A completed entry's cost for its details: "$85.50", or "Not recorded". */
export const serviceCostLabel = (task: Pick<Task, 'serviceCost'>) => task.serviceCost == null ? 'Not recorded' : formatServiceCost(task.serviceCost)

/**
 * The job sheet's Service details fields as typed. `who`: '' = You, `vendor:<id>` = a Vendor from the list,
 * 'other' = the typed `name` (a one-off hire). `cost` is the box's text.
 */
export type ServiceForm = { who: string; name: string; cost: string; notes: string }

/** The form filled from an entry's Service details, else from `fallback` (the completion default). */
export function serviceForm(task: Task, vendors: Vendor[], fallback: ServiceWho | null = null): ServiceForm {
  const cost = task.serviceCost === undefined || task.serviceCost === null ? '' : task.serviceCost.toFixed(2)
  const notes = task.serviceNotes ?? ''
  if (task.serviceBy) {
    // A Vendor renamed or removed since keeps the name stored on the entry.
    const vendor = vendors.find(v => v.id === task.serviceVendorId && v.name === task.serviceBy)
    return vendor ? { who: `vendor:${vendor.id}`, name: '', cost, notes } : { who: 'other', name: task.serviceBy, cost, notes }
  }
  const who = !fallback ? '' : 'vendorId' in fallback ? `vendor:${fallback.vendorId}` : 'other'
  return { who, name: fallback && 'name' in fallback ? fallback.name : '', cost, notes }
}

/** The form as a change (throws a plain message for a bad cost). With `initial`, an untouched who did it is left out, keeping the stored name. */
export function serviceFormDetails(form: ServiceForm, initial?: ServiceForm): ServiceDetails {
  const untouched = initial && form.who === initial.who && (form.who !== 'other' || form.name === initial.name)
  const who: ServiceWho | null = form.who.startsWith('vendor:') ? { vendorId: form.who.slice(7) } : form.who === 'other' ? { name: form.name } : null
  const notes = form.notes.trim()
  const details: ServiceDetails = { ...(untouched ? {} : { who }), cost: parseServiceCost(form.cost), notes: notes || null }
  // The same rules the store applies (a Vendor's name is filled in there), so the form says what's wrong before saving.
  checkServiceDetails({ ...details, who: who && 'name' in who ? who : undefined }, [])
  return details
}
