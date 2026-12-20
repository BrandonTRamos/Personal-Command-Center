import { expect, it } from 'vitest'
import { taskRecord, taskUpdateFields } from './taskRecord'

it('preserves maintenance metadata without leaking GraphQL response fields into successor writes', () => {
  const task = taskRecord({
    id: 't',
    title: 'Roof',
    done: false,
    due: null,
    maintenanceId: 'root',
    notes: null,
    __typename: 'Task',
    serverOnly: 'ignored',
  })
  expect(task).toMatchObject({ id: 't', maintenanceId: 'root', due: null, notes: undefined })
  expect(task).not.toHaveProperty('__typename')
  expect(task).not.toHaveProperty('serverOnly')
  expect(taskUpdateFields({ repeat: undefined, nextId: undefined, maintenanceArchived: false })).toEqual({
    repeat: null,
    nextId: null,
    maintenanceArchived: false,
  })
})
