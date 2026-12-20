import { expect, it, vi } from 'vitest'
import { sweep } from './inventory'

const row = (id: string, region = 'ready', version = 1) => ({ id, region, version })
const inventory = () => ({
  label: 'Apps' as const,
  load: async (region: string) => {
    if (region === 'unavailable') throw new Error('Offline')
    return [row('same'), row('changed', region, 2), row('new')]
  },
  list: async (token?: string) =>
    token
      ? { data: [row('same'), row('changed'), row('gone'), row('keep', 'unavailable')] }
      : { data: [], nextToken: 'next' },
  read: (item: ReturnType<typeof row>) => item,
  same: (a: ReturnType<typeof row>, b: ReturnType<typeof row>) => a.version === b.version,
  save: vi.fn(async () => {}),
  remove: vi.fn(async () => {}),
})

it('reads past empty pages and updates only the regions that answered', async () => {
  const data = inventory()
  const log = vi.spyOn(console, 'log').mockImplementation(() => {})
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    expect(await sweep(Promise.resolve(['ready', 'unavailable']), data)).toEqual(['unavailable'])
    expect(data.save.mock.calls).toEqual([
      [row('new'), false],
      [row('changed', 'ready', 2), true],
    ])
    expect(data.remove).toHaveBeenCalledExactlyOnceWith('gone')
  } finally {
    log.mockRestore()
    error.mockRestore()
  }
})

it('never starts writes from a partial inventory', async () => {
  const data = inventory()
  const list = async (token?: string) => (token ? { data: [], errors: [{ message: 'Offline' }] } : data.list())
  await expect(sweep(Promise.resolve(['ready']), { ...data, list })).rejects.toThrow('Offline')
  expect(data.save).not.toHaveBeenCalled()
  expect(data.remove).not.toHaveBeenCalled()
})
