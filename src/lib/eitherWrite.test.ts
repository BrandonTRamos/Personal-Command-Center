import { describe, expect, it } from 'vitest'
import { existenceChanged, saveOrder, writeEither, type Write } from './eitherWrite'

const conditional = [
  { errorType: 'DynamoDB:ConditionalCheckFailedException', message: 'The conditional request failed' },
]

describe('save order', () => {
  it('updates first when a row was loaded, creating it if another device deleted it', () => {
    expect(saveOrder('saved')).toEqual(['update', 'create'])
  })

  it('creates first when the server said there was none, updating if another device made it', () => {
    expect(saveOrder('none')).toEqual(['create', 'update'])
  })
})

describe('save fallbacks', () => {
  it('falls back when the write was refused because the row appeared or vanished', () => {
    expect(existenceChanged(conditional)).toBe(true)
    expect(existenceChanged([{ message: 'The conditional request failed' }])).toBe(true)
  })

  it('does not fall back on other errors or success', () => {
    expect(existenceChanged([{ message: 'Network error' }])).toBe(false)
    expect(existenceChanged([{ message: 'Unauthorized', errorType: 'Unauthorized' }])).toBe(false)
    expect(existenceChanged(undefined)).toBe(false)
    expect(existenceChanged(null)).toBe(false)
    expect(existenceChanged([])).toBe(false)
  })
})

describe('writeEither', () => {
  const recorder = (refuse: Write[], other?: { message: string }[]) => {
    const tried: Write[] = []
    const run = async (kind: Write) => {
      tried.push(kind)
      if (refuse.includes(kind)) return { errors: conditional }
      return other ? { errors: other } : { data: { kind } }
    }
    return { tried, run }
  }

  it('makes only the first write when it saves', async () => {
    const { tried, run } = recorder([])
    expect(await writeEither(['create', 'update'], run)).toEqual({ data: { kind: 'create' } })
    expect(tried).toEqual(['create'])
  })

  it('makes the other write when the row appeared or vanished since it was read', async () => {
    const created = recorder(['create'])
    expect(await writeEither(['create', 'update'], created.run)).toEqual({ data: { kind: 'update' } })
    expect(created.tried).toEqual(['create', 'update'])
    const deleted = recorder(['update'])
    expect(await writeEither(['update', 'create'], deleted.run)).toEqual({ data: { kind: 'create' } })
    expect(deleted.tried).toEqual(['update', 'create'])
  })

  it('gives back any other refusal without trying again', async () => {
    const { tried, run } = recorder([], [{ message: 'Network error' }])
    expect(await writeEither(['create', 'update'], run)).toEqual({ errors: [{ message: 'Network error' }] })
    expect(tried).toEqual(['create'])
  })
})
