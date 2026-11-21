import { expect, it } from 'vitest'
import { maintenanceMutation } from './maintenanceMutation'

it('sends server-side version and completion conditions and full subscription fields', async () => {
  const calls: { query: string; variables: unknown }[] = []
  const graphql = async (query: string, variables: unknown) => {
    calls.push({ query, variables })
    return { data: { updateTask: { id: 't', title: 'Roof', done: true, due: null } } }
  }
  const result = await maintenanceMutation(graphql, 'update', 't', { done: true, doneAt: '2026-11-08' }, { done: false, updatedAt: 'version-1' })
  expect(calls[0].variables).toEqual({ input: { id: 't', done: true, doneAt: '2026-11-08' }, condition: { and: [{ done: { eq: false } }, { updatedAt: { eq: 'version-1' } }] } })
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
  const result = await maintenanceMutation(async () => { throw { errors } }, 'delete', 't', {}, { updatedAt: 'changed' })
  expect(result.errors).toEqual(errors)
})
