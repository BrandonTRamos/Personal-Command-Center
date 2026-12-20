import { describe, expect, it } from 'vitest'
import {
  checkServiceDetails,
  defaultServiceWho,
  parseServiceCost,
  serviceForm,
  serviceFormDetails,
  serviceSummary,
  serviceCostLabel,
} from './serviceDetails'

const vendors = [{ id: 'v1', name: 'Acme Heating' }]

describe('service details rules', () => {
  it('accept dollars from 0 to 1,000,000 with up to two decimal places', () => {
    expect(checkServiceDetails({ cost: 0 }, vendors)).toEqual({ serviceCost: 0 })
    expect(checkServiceDetails({ cost: 1_000_000 }, vendors)).toEqual({ serviceCost: 1_000_000 })
    expect(checkServiceDetails({ cost: 0.29 }, vendors)).toEqual({ serviceCost: 0.29 })
    expect(checkServiceDetails({ cost: 89.5 }, vendors)).toEqual({ serviceCost: 89.5 })
  })

  it('refuse a negative cost, one over the limit and one with more than two decimal places, saying why', () => {
    expect(() => checkServiceDetails({ cost: -1 }, vendors)).toThrow('The cost can’t be negative.')
    expect(() => checkServiceDetails({ cost: 1_000_000.01 }, vendors)).toThrow('The cost can be at most $1,000,000.00.')
    expect(() => checkServiceDetails({ cost: 12.345 }, vendors)).toThrow(
      'The cost can have at most two decimal places (cents).',
    )
    expect(() => checkServiceDetails({ cost: Number.NaN }, vendors)).toThrow(/Enter the cost in dollars/)
  })

  it('read the cost box as dollars, with or without a $ and commas', () => {
    expect(parseServiceCost('')).toBeNull()
    expect(parseServiceCost('  ')).toBeNull()
    expect(parseServiceCost('$1,250.5')).toBe(1250.5)
    expect(parseServiceCost('120')).toBe(120)
    expect(parseServiceCost('.75')).toBe(0.75)
    expect(() => parseServiceCost('-5')).toThrow('The cost can’t be negative.')
    expect(() => parseServiceCost('12.345')).toThrow(/two decimal places/)
    expect(() => parseServiceCost('2000000')).toThrow(/at most \$1,000,000/)
    expect(() => parseServiceCost('about 50')).toThrow('Enter the cost in dollars, like 120 or 89.50.')
  })

  it('keep visit notes to 5000 characters, trimmed, with blank meaning none', () => {
    expect(checkServiceDetails({ notes: 'x'.repeat(5000) }, vendors).serviceNotes).toHaveLength(5000)
    expect(() => checkServiceDetails({ notes: 'x'.repeat(5001) }, vendors)).toThrow(
      'Visit notes can be at most 5000 characters.',
    )
    expect(checkServiceDetails({ notes: '  ' }, vendors)).toEqual({ serviceNotes: undefined })
  })

  it('store who did it as a name: a vendor’s name at the time, a typed name, or nobody for Brandon', () => {
    expect(checkServiceDetails({ who: { vendorId: 'v1' } }, vendors)).toEqual({
      serviceBy: 'Acme Heating',
      serviceVendorId: 'v1',
    })
    expect(checkServiceDetails({ who: { name: ' Joe ' } }, vendors)).toEqual({
      serviceBy: 'Joe',
      serviceVendorId: undefined,
    })
    expect(checkServiceDetails({ who: null }, vendors)).toEqual({ serviceBy: undefined, serviceVendorId: undefined })
    expect(() => checkServiceDetails({ who: { vendorId: 'gone' } }, vendors)).toThrow(/isn’t in your list/)
    expect(() => checkServiceDetails({ who: { name: '  ' } }, vendors)).toThrow('Enter who did it, or choose You.')
    expect(() => checkServiceDetails({ who: { name: 'x'.repeat(201) } }, vendors)).toThrow(/at most 200 characters/)
    expect(checkServiceDetails({}, vendors)).toEqual({})
  })

  it('sum up a visit as who did it and what it cost', () => {
    expect(serviceSummary({})).toBe('You')
    expect(serviceSummary({ serviceBy: 'Acme Heating', serviceCost: 120 })).toBe('Acme Heating · $120.00')
    expect(serviceSummary({ serviceCost: 0 })).toBe('You · $0.00')
  })
})

describe('the service details form', () => {
  const pro = {
    id: 't',
    title: 'Furnace',
    due: null,
    done: false,
    maintenanceId: 't',
    maintenanceWho: 'Pro',
    usualVendorId: 'v1',
  }
  it('starts on the usual vendor for a Pro job, on You for a DIY one, and on what an entry already holds', () => {
    expect(serviceForm(pro, vendors, defaultServiceWho(pro, vendors))).toEqual({
      who: 'vendor:v1',
      name: '',
      cost: '',
      notes: '',
    })
    const diy = { ...pro, maintenanceWho: 'DIY' }
    expect(serviceForm(diy, vendors, defaultServiceWho(diy, vendors)).who).toBe('')
    const entry = { ...pro, done: true, serviceBy: 'Joe', serviceCost: 120.5, serviceNotes: 'Fine' }
    expect(serviceForm(entry, vendors)).toEqual({ who: 'other', name: 'Joe', cost: '120.50', notes: 'Fine' })
    // A Vendor removed (or renamed) since keeps the name stored on the entry.
    expect(serviceForm({ ...entry, serviceBy: 'Old Name', serviceVendorId: 'v1' }, vendors)).toMatchObject({
      who: 'other',
      name: 'Old Name',
    })
    expect(serviceForm({ ...entry, serviceBy: 'Acme Heating', serviceVendorId: 'v1' }, vendors).who).toBe('vendor:v1')
  })

  it('turns into a change, leaving who did it alone when it wasn’t touched', () => {
    const form = { who: 'vendor:v1', name: '', cost: '$45', notes: ' ok ' }
    expect(serviceFormDetails(form)).toEqual({ who: { vendorId: 'v1' }, cost: 45, notes: 'ok' })
    expect(serviceFormDetails({ who: '', name: '', cost: '', notes: '' })).toEqual({
      who: null,
      cost: null,
      notes: null,
    })
    expect(serviceFormDetails({ ...form, who: 'other', name: 'Joe' })).toMatchObject({ who: { name: 'Joe' } })
    expect(serviceFormDetails(form, form)).toEqual({ cost: 45, notes: 'ok' })
    expect(() => serviceFormDetails({ ...form, cost: '-1' })).toThrow(/negative/)
    expect(() => serviceFormDetails({ ...form, who: 'other', name: ' ' })).toThrow('Enter who did it, or choose You.')
    expect(() => serviceFormDetails({ ...form, notes: 'x'.repeat(5001) })).toThrow(
      'Visit notes can be at most 5000 characters.',
    )
  })
})

describe('the cost shown on a completed entry', () => {
  it('is the amount, or Not recorded', () => {
    expect(serviceCostLabel({ serviceCost: 85.5 })).toBe('$85.50')
    expect(serviceCostLabel({ serviceCost: 0 })).toBe('$0.00')
    expect(serviceCostLabel({})).toBe('Not recorded')
  })
})
