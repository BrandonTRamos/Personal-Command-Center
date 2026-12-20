import type { Task } from '../data/types'
import type { TaskExpectation } from './maintenanceStore'
import { taskUpdateFields } from './taskRecord'

type Values = ReturnType<typeof taskUpdateFields>
type Variables = { input: Values; condition: { and: Record<string, { eq: string | boolean }>[] } }
type Result = { data?: Record<string, Task | null>; errors?: readonly { message: string }[] }
export type MaintenanceGraphql = (query: string, variables: Variables) => Promise<Result>

// Raw AppSync model mutations expose conditions, which generated models.update/delete do not expose.
// Returning the full model also delivers a complete subscription event to all open app versions.
const selection = `id title due dueTime remindBefore remindAt done doneAt note source description notes
priority category sortOrder repeat repeatFrom repeatOf nextId waitingSince waitingOn followUp
maintenanceId maintenanceArea maintenanceWho maintenanceTags maintenanceFrequency maintenanceArchived maintenanceError usualVendorId
serviceBy serviceVendorId serviceCost serviceNotes bookingState booker bookingVendorId bookingBy bookingAt
createdAt updatedAt`

export async function maintenanceMutation(
  graphql: MaintenanceGraphql,
  operation: 'update' | 'delete',
  id: string,
  patch: Partial<Task>,
  expected: TaskExpectation,
) {
  const mutation = `${operation}Task`
  const inputType = operation === 'update' ? 'UpdateTaskInput' : 'DeleteTaskInput'
  const variables: Variables = {
    input: { ...(operation === 'update' ? taskUpdateFields(patch) : {}), id },
    condition: {
      and: Object.entries(expected)
        .filter(([, value]) => value !== undefined)
        .map(([field, value]) => ({ [field]: { eq: value! } })),
    },
  }
  try {
    const res = await graphql(
      `mutation MaintenanceWrite($input: ${inputType}!, $condition: ModelTaskConditionInput) { ${mutation}(input: $input, condition: $condition) { ${selection} } }`,
      variables,
    )
    return { data: res.data?.[mutation], errors: res.errors }
  } catch (error) {
    if (error && typeof error === 'object' && 'errors' in error)
      return { data: null, errors: (error as { errors: { message: string }[] }).errors }
    throw error
  }
}
