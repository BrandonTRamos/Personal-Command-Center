import { expect, it } from 'vitest'
import { taskRecord } from './taskRecord'
import { maintenanceMutation } from './maintenanceMutation'

it('sends server-side version and completion conditions and full subscription fields', async () => {
  const calls: { query: string; variables: unknown }[] = []
  const graphql = async (query: string, variables: unknown) => {
    calls.push({ query, variables })
    return { data: { updateTask: { id: 't', title: 'Roof', done: true, due: null } } }
  }
  const result = await maintenanceMutation(
    graphql,
    'update',
    't',
    { done: true, doneAt: '2026-11-08' },
    { done: false, updatedAt: 'version-1' },
  )
  expect(calls[0].variables).toEqual({
    input: { id: 't', done: true, doneAt: '2026-11-08' },
    condition: { and: [{ done: { eq: false } }, { updatedAt: { eq: 'version-1' } }] },
  })
  expect(calls[0].query).toContain('ModelTaskConditionInput')
  expect(calls[0].query).toContain('maintenanceId maintenanceArea')
  // Every Task field the app reads, or subscribers get rows without it.
  expect(calls[0].query).toContain('usualVendorId')
  expect(result.data?.done).toBe(true)
  await maintenanceMutation(graphql, 'delete', 't', {}, { done: false, updatedAt: 'version-2' })
  expect(calls[1].query).toContain('deleteTask(input: $input, condition: $condition)')
})

it('returns GraphQL conditional failures so a concurrent completion can be adopted safely', async () => {
  const errors = [{ message: 'Conditional request failed' }]
  const result = await maintenanceMutation(
    async () => {
      throw { errors }
    },
    'delete',
    't',
    {},
    { updatedAt: 'changed' },
  )
  expect(result.errors).toEqual(errors)
})

it('round trips tag lists through conditional writes and refreshed Task records', async () => {
  const legacy = { id: 't', title: 'Roof', done: false, due: null }
  expect(taskRecord(legacy).maintenanceTags).toBeUndefined()
  expect(taskRecord({ ...legacy, maintenanceTags: null }).maintenanceTags).toBeUndefined()
  for (const tags of [['Annual', 'Roof & gutters'], []]) {
    await maintenanceMutation(
      async (query, { input }) => {
        expect(query).toContain('maintenanceTags')
        expect(taskRecord(JSON.parse(JSON.stringify({ ...legacy, ...input }))).maintenanceTags).toEqual(tags)
        return {}
      },
      'update',
      't',
      { maintenanceTags: tags },
      { done: false },
    )
  }
})
