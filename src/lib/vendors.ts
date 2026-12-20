// Vendors (House > Home): rules shared by the app and the agent tools. No DOM or AWS imports.
import { byName } from './lists'
import type { Vendor } from '../data/types'
import { messageLabel } from './messageLabel'

export const VENDOR_NAME_MAX = 200
export const VENDOR_PHONE_MAX = 40
export const VENDOR_EMAIL_MAX = 254
export const VENDOR_SERVICES_MAX = 500
export const VENDOR_NOTES_MAX = 5000

/** What the user or an agent sets on a Vendor (not who added it or when). Empty optional fields are left out. */
export type VendorFields = Pick<Vendor, 'name' | 'phone' | 'email' | 'services' | 'notes'>
export type VendorInput = { [K in keyof VendorFields]?: unknown }

/** How each field is named in error messages: the agent tools' argument names by default. */
export const MCP_VENDOR_NAMES: Record<keyof VendorFields, string> = {
  name: 'name',
  phone: 'phone',
  email: 'email',
  services: 'services',
  notes: 'notes',
}
export const APP_VENDOR_NAMES: Record<keyof VendorFields, string> = {
  name: 'Name',
  phone: 'Phone',
  email: 'Email',
  services: 'What they do',
  notes: 'Notes',
}

type Check = { ok: true; fields: VendorFields } | { ok: false; error: string; existingId?: string }

const LIMITS: [keyof VendorFields, number][] = [
  ['name', VENDOR_NAME_MAX],
  ['phone', VENDOR_PHONE_MAX],
  ['email', VENDOR_EMAIL_MAX],
  ['services', VENDOR_SERVICES_MAX],
  ['notes', VENDOR_NOTES_MAX],
]

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
/** An extension at the end: "x2", "ext. 2", "extension 2", "#2". */
const EXTENSION = /\s*(?:x|ext\.?|extension|#)\s*(\d+)$/i

/** Digits, spaces and the usual punctuation, with at least three digits and an optional extension. */
function isPhone(phone: string): boolean {
  const main = phone.replace(EXTENSION, '')
  return /^[+\d\s().\-/]+$/.test(main) && (main.match(/\d/g)?.length ?? 0) >= 3
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

/**
 * Trimmed fields (empty optional ones left out), or why they can't be saved. A second Vendor with the same name
 * (ignoring case) is refused with the existing Vendor's id; `id` is the Vendor being edited.
 */
export function checkVendor(
  input: VendorInput,
  context: { vendors: Vendor[]; id?: string },
  names: Record<keyof VendorFields, string> = MCP_VENDOR_NAMES,
): Check {
  const fields: Partial<VendorFields> = {}
  for (const [key, max] of LIMITS) {
    const raw = input[key]
    if (raw !== undefined && raw !== null && typeof raw !== 'string')
      return { ok: false, error: `${names[key]} must be a string` }
    const value = (raw ?? '').trim()
    if (value.length > max) return { ok: false, error: `${names[key]} must be at most ${max} characters` }
    if (value) fields[key] = value
  }
  if (!fields.name) return { ok: false, error: `${names.name} is required` }
  if (fields.phone && !isPhone(fields.phone))
    return { ok: false, error: `${names.phone} should be a phone number, like (555) 123-4567` }
  if (fields.email && !EMAIL.test(fields.email))
    return { ok: false, error: `${names.email} should look like name@example.com` }
  const existing = context.vendors.find((v) => v.id !== context.id && same(v.name.trim(), fields.name!))
  if (existing) return { ok: false, error: `${existing.name} is already in your Vendors`, existingId: existing.id }
  return { ok: true, fields: fields as VendorFields }
}

/** A tap-to-call link: the digits and a leading +, then any extension after a pause (","). */
export function phoneHref(phone: string): string {
  const trimmed = phone.trim()
  const ext = trimmed.match(EXTENSION)?.[1]
  const main = trimmed.replace(EXTENSION, '')
  const digits = (main.startsWith('+') ? '+' : '') + main.replace(/\D/g, '')
  return `tel:${digits}${ext ? `,${ext}` : ''}`
}

/** A tap-to-email link. */
export function emailHref(email: string): string {
  return `mailto:${email.trim()}`
}

/** The Home view's list: by name, ignoring case. */
export function sortVendors(vendors: Vendor[]): Vendor[] {
  return [...vendors].sort((a, b) => byName(a.name, b.name) || a.id.localeCompare(b.id))
}

/** How a Vendor is named in messages ("Couldn't delete “…”"). */
export function vendorLabel(vendor: Pick<Vendor, 'name'>): string {
  return messageLabel(vendor.name)
}

/** The confirmation before removing a Vendor: how many Jobs use it, which go back to having no usual Vendor. */
export function vendorRemovalMessage(vendor: Pick<Vendor, 'name'>, jobs: number): string {
  const start = `“${vendor.name.trim()}” will be removed from your Vendors.`
  if (!jobs) return `${start} No jobs use it.`
  return `${start} ${jobs} ${jobs === 1 ? 'job uses' : 'jobs use'} it and will have no usual vendor.`
}
