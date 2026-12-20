import { describe, expect, it } from 'vitest'
import type { Vendor } from '../data/types'
import {
  APP_VENDOR_NAMES,
  checkVendor,
  emailHref,
  phoneHref,
  sortVendors,
  vendorLabel,
  vendorRemovalMessage,
} from './vendors'

const vendor = (v: Partial<Vendor>): Vendor => ({ id: v.id ?? 'v', name: 'Lawn Doctor', ...v })

describe('checkVendor', () => {
  it('trims every field and leaves out empty optional ones', () => {
    expect(
      checkVendor(
        { name: ' Lawn Doctor ', phone: ' (555) 123-4567 ', email: '  ', services: ' Lawn care ', notes: '' },
        { vendors: [] },
      ),
    ).toEqual({
      ok: true,
      fields: { name: 'Lawn Doctor', phone: '(555) 123-4567', services: 'Lawn care' },
    })
  })

  it('refuses a missing name, naming the field', () => {
    expect(checkVendor({ name: '   ', phone: '555-123-4567' }, { vendors: [] }, APP_VENDOR_NAMES)).toEqual({
      ok: false,
      error: 'Name is required',
    })
    expect(checkVendor({ phone: '555-123-4567' }, { vendors: [] })).toEqual({ ok: false, error: 'name is required' })
  })

  it('refuses an over-long field, saying the limit', () => {
    const check = (input: object) => checkVendor({ name: 'Lawn Doctor', ...input }, { vendors: [] }, APP_VENDOR_NAMES)
    expect(check({ name: 'x'.repeat(200) }).ok).toBe(true)
    expect(check({ name: 'x'.repeat(201) })).toEqual({ ok: false, error: 'Name must be at most 200 characters' })
    expect(check({ phone: '5'.repeat(41) })).toEqual({ ok: false, error: 'Phone must be at most 40 characters' })
    expect(check({ email: `${'a'.repeat(250)}@b.co` })).toEqual({
      ok: false,
      error: 'Email must be at most 254 characters',
    })
    expect(check({ services: 'x'.repeat(500) }).ok).toBe(true)
    expect(check({ services: 'x'.repeat(501) })).toEqual({
      ok: false,
      error: 'What they do must be at most 500 characters',
    })
    expect(check({ notes: 'x'.repeat(5000) }).ok).toBe(true)
    expect(check({ notes: 'x'.repeat(5001) })).toEqual({ ok: false, error: 'Notes must be at most 5000 characters' })
  })

  it('refuses a second Vendor with the same name, ignoring case, with the existing id', () => {
    const vendors = [vendor({ id: 'ld' })]
    expect(checkVendor({ name: '  lawn DOCTOR ' }, { vendors }, APP_VENDOR_NAMES)).toEqual({
      ok: false,
      error: 'Lawn Doctor is already in your Vendors',
      existingId: 'ld',
    })
  })

  it('allows editing a Vendor without renaming it, or with a new case', () => {
    const vendors = [vendor({ id: 'ld' }), vendor({ id: 'ps', name: 'Pine State Plumbing' })]
    expect(checkVendor({ name: 'Lawn Doctor', phone: '555-0100' }, { vendors, id: 'ld' }).ok).toBe(true)
    expect(checkVendor({ name: 'LAWN DOCTOR' }, { vendors, id: 'ld' })).toEqual({
      ok: true,
      fields: { name: 'LAWN DOCTOR' },
    })
    expect(checkVendor({ name: 'pine state plumbing' }, { vendors, id: 'ld' })).toMatchObject({
      ok: false,
      existingId: 'ps',
    })
  })

  it('refuses an email address or phone number that is not one', () => {
    const check = (input: object) => checkVendor({ name: 'Lawn Doctor', ...input }, { vendors: [] }, APP_VENDOR_NAMES)
    expect(check({ email: 'office@lawndoctor.com' }).ok).toBe(true)
    expect(check({ email: 'lawndoctor.com' })).toEqual({ ok: false, error: 'Email should look like name@example.com' })
    expect(check({ email: 'office @lawndoctor.com' })).toEqual({
      ok: false,
      error: 'Email should look like name@example.com',
    })
    expect(check({ phone: '+1 (555) 123-4567 ext. 2' }).ok).toBe(true)
    expect(check({ phone: 'call the office' })).toEqual({
      ok: false,
      error: 'Phone should be a phone number, like (555) 123-4567',
    })
  })

  it('refuses a field that is not text', () => {
    expect(checkVendor({ name: 'Lawn Doctor', phone: 5551234567 }, { vendors: [] })).toEqual({
      ok: false,
      error: 'phone must be a string',
    })
    expect(checkVendor({ name: 'Lawn Doctor', notes: null }, { vendors: [] })).toEqual({
      ok: true,
      fields: { name: 'Lawn Doctor' },
    })
  })
})

describe('phoneHref and emailHref', () => {
  it('dials just the digits, a leading + and any extension', () => {
    expect(phoneHref('(555) 123-4567')).toBe('tel:5551234567')
    expect(phoneHref('+1 555.123.4567 ext. 22')).toBe('tel:+15551234567,22')
    expect(phoneHref('555-123-4567 x9')).toBe('tel:5551234567,9')
  })

  it('writes to the address', () => {
    expect(emailHref('office@lawndoctor.com')).toBe('mailto:office@lawndoctor.com')
    expect(emailHref('a+b@x.co')).toBe('mailto:a+b@x.co')
  })
})

describe('sortVendors', () => {
  it('lists Vendors by name, ignoring case, without changing the list it was given', () => {
    const vendors = [
      vendor({ id: 'p', name: 'Pine State Plumbing' }),
      vendor({ id: 'a', name: 'ace Chimney' }),
      vendor({ id: 'l' }),
    ]
    expect(sortVendors(vendors).map((v) => v.id)).toEqual(['a', 'l', 'p'])
    expect(vendors.map((v) => v.id)).toEqual(['p', 'a', 'l'])
  })
})

describe('vendorLabel', () => {
  it('names a Vendor by its name, cut to 40 characters', () => {
    expect(vendorLabel(vendor({}))).toBe('Lawn Doctor')
    expect(vendorLabel(vendor({ name: 'x'.repeat(50) }))).toBe(`${'x'.repeat(39)}…`)
  })
})

describe('vendorRemovalMessage', () => {
  it('says how many jobs use the vendor and that they will have none', () => {
    expect(vendorRemovalMessage(vendor({}), 0)).toBe('“Lawn Doctor” will be removed from your Vendors. No jobs use it.')
    expect(vendorRemovalMessage(vendor({}), 1)).toBe(
      '“Lawn Doctor” will be removed from your Vendors. 1 job uses it and will have no usual vendor.',
    )
    expect(vendorRemovalMessage(vendor({}), 3)).toBe(
      '“Lawn Doctor” will be removed from your Vendors. 3 jobs use it and will have no usual vendor.',
    )
  })
})
