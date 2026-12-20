import { describe, expect, it } from 'vitest'
import type { HomeFact } from '../data/types'
import type { Task } from '../data/types'
import { APP_HOME_FACT_NAMES, checkHomeFact, factsForArea, homeFactGroups, homeFactLabel, jobAreas } from './homeFacts'

const fact = (f: Partial<HomeFact>): HomeFact => ({
  id: f.id ?? 'f',
  label: 'Furnace filter size',
  value: '16×25×1',
  area: 'Heating & cooling',
  ...f,
})
const areas = ['Heating & cooling', 'Plumbing / water heater', 'Fireplace / chimney']

describe('checkHomeFact', () => {
  it('trims the label, value and area', () => {
    expect(
      checkHomeFact(
        { label: ' Furnace filter size ', value: ' 16×25×1 ', area: ' Heating & cooling ' },
        { facts: [], areas },
      ),
    ).toEqual({
      ok: true,
      fields: { label: 'Furnace filter size', value: '16×25×1', area: 'Heating & cooling' },
    })
  })

  it('refuses a missing label, value or area, naming the field', () => {
    const check = (input: object) =>
      checkHomeFact(
        { label: 'Furnace filter size', value: '16×25×1', area: 'Heating & cooling', ...input },
        { facts: [], areas },
        APP_HOME_FACT_NAMES,
      )
    expect(check({ label: '  ' })).toEqual({ ok: false, error: 'Label is required' })
    expect(check({ value: undefined })).toEqual({ ok: false, error: 'Value is required' })
    expect(check({ area: '' })).toEqual({ ok: false, error: 'Area is required' })
  })

  it('names fields as the agent tools do by default', () => {
    expect(checkHomeFact({ label: 'Fireplace', value: 'Yes' }, { facts: [], areas })).toEqual({
      ok: false,
      error: 'area is required',
    })
    expect(
      checkHomeFact({ label: 'Fireplace', value: true, area: 'Fireplace / chimney' }, { facts: [], areas }),
    ).toEqual({ ok: false, error: 'value must be a string' })
  })

  it('refuses an over-long label, value or area', () => {
    const check = (input: object) =>
      checkHomeFact(
        { label: 'Furnace filter size', value: '16×25×1', area: 'Heating & cooling', ...input },
        { facts: [], areas },
        APP_HOME_FACT_NAMES,
      )
    expect(check({ label: 'x'.repeat(200) }).ok).toBe(true)
    expect(check({ label: 'x'.repeat(201) })).toEqual({ ok: false, error: 'Label must be at most 200 characters' })
    expect(check({ value: 'x'.repeat(1000) }).ok).toBe(true)
    expect(check({ value: 'x'.repeat(1001) })).toEqual({ ok: false, error: 'Value must be at most 1000 characters' })
    expect(check({ area: 'x'.repeat(201) })).toEqual({ ok: false, error: 'Area must be at most 200 characters' })
  })

  it('spells an area like the existing Job area that differs only by case', () => {
    const result = checkHomeFact(
      { label: 'Water heater model', value: 'Rheem XE50', area: 'plumbing / WATER heater' },
      { facts: [], areas },
    )
    expect(result).toEqual({
      ok: true,
      fields: { label: 'Water heater model', value: 'Rheem XE50', area: 'Plumbing / water heater' },
    })
  })

  it("spells an area like an earlier fact's new area, and allows a new one", () => {
    const facts = [fact({ id: 'g', label: 'Garage door opener', value: 'Chamberlain', area: 'Garage' })]
    expect(
      checkHomeFact({ label: 'Opener remote battery', value: 'CR2032', area: 'garage' }, { facts, areas }),
    ).toMatchObject({ ok: true, fields: { area: 'Garage' } })
    expect(
      checkHomeFact({ label: 'Pool size', value: '15,000 gallons', area: 'Pool' }, { facts, areas }),
    ).toMatchObject({ ok: true, fields: { area: 'Pool' } })
  })

  it('refuses a second fact with the same label and area, ignoring case, with the existing id', () => {
    const facts = [fact({ id: 'filter' })]
    expect(
      checkHomeFact(
        { label: 'furnace FILTER size', value: '20×25×1', area: 'heating & cooling' },
        { facts, areas },
        APP_HOME_FACT_NAMES,
      ),
    ).toEqual({
      ok: false,
      error: 'Heating & cooling already has “Furnace filter size”',
      existingId: 'filter',
    })
  })

  it('allows the same label under another area, and editing a fact without renaming it', () => {
    const facts = [fact({ id: 'filter' })]
    expect(
      checkHomeFact({ label: 'Furnace filter size', value: '16×25×1', area: 'Whole house' }, { facts, areas }).ok,
    ).toBe(true)
    expect(
      checkHomeFact(
        { label: 'Furnace filter size', value: '20×25×1', area: 'Heating & cooling' },
        { facts, areas, id: 'filter' },
      ).ok,
    ).toBe(true)
  })
})

describe('homeFactGroups', () => {
  it('groups facts by area, areas and labels in alphabetical order', () => {
    const facts = [
      fact({ id: 'wh', label: 'Water heater installed', value: '2019', area: 'Plumbing / water heater' }),
      fact({ id: 'filter' }),
      fact({ id: 'thermo', label: 'Air conditioner', value: 'Carrier 24ACC6', area: 'Heating & cooling' }),
    ]
    expect(homeFactGroups(facts).map((g) => [g.area, g.facts.map((f) => f.id)])).toEqual([
      ['Heating & cooling', ['thermo', 'filter']],
      ['Plumbing / water heater', ['wh']],
    ])
  })

  it('has no groups without facts', () => {
    expect(homeFactGroups([])).toEqual([])
  })
})

describe('factsForArea', () => {
  const facts = [
    fact({ id: 'filter' }),
    fact({ id: 'fp', label: 'Fireplace', value: 'Yes', area: 'Fireplace / chimney' }),
  ]

  it("lists the facts filed under a Job's area, ignoring case", () => {
    expect(factsForArea(facts, 'heating & COOLING').map((f) => f.id)).toEqual(['filter'])
  })

  it('lists nothing when the area has no facts, or the Job has no area', () => {
    expect(factsForArea(facts, 'Roof')).toEqual([])
    expect(factsForArea(facts, undefined)).toEqual([])
  })
})

describe('jobAreas', () => {
  it("lists each House Job's area once, alphabetically, leaving ordinary tasks out", () => {
    const task = (t: Partial<Task>): Task => ({ id: t.id ?? 't', title: 'Job', due: null, done: false, ...t })
    const tasks = [
      task({ id: 'a', maintenanceId: 'm1', maintenanceArea: 'Roof' }),
      task({ id: 'b', maintenanceId: 'm2', maintenanceArea: 'Heating & cooling' }),
      task({ id: 'c', maintenanceId: 'm2', maintenanceArea: 'Heating & cooling', done: true }),
      task({ id: 'd', category: 'Home' }),
    ]
    expect(jobAreas(tasks)).toEqual(['Heating & cooling', 'Roof'])
  })
})

describe('homeFactLabel', () => {
  it('names a fact by its label, cut to 40 characters', () => {
    expect(homeFactLabel(fact({}))).toBe('Furnace filter size')
    expect(homeFactLabel(fact({ label: 'x'.repeat(50) }))).toBe(`${'x'.repeat(39)}…`)
  })
})
