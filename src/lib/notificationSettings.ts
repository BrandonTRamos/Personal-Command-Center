import { DEFAULT_SETTINGS, type NotifySettings } from '../../amplify/functions/notify/plan'

/** The stored row; the two newer fields are missing on older rows. */
type Row = Omit<NotifySettings, 'briefingsEnabled' | 'ordersEnabled'> & {
  briefingsEnabled?: boolean | null
  ordersEnabled?: boolean | null
}
type GraphQLError = { message?: string; errorType?: string }
type GetResult = { data?: Row | null; errors?: GraphQLError[] }

/**
 * What the Settings screen should show after loading the shared settings row:
 * the saved values, the defaults (only when the server answered cleanly with no row),
 * or a failure to offer Try again for.
 */
export type LoadOutcome =
  | { kind: 'saved'; settings: NotifySettings }
  | { kind: 'none'; settings: NotifySettings }
  | { kind: 'failed' }

/** `result` is the model `get` response, or whatever the request threw. */
export function loadOutcome(result: unknown): LoadOutcome {
  if (!result || typeof result !== 'object' || result instanceof Error || !('data' in result)) return { kind: 'failed' }
  const { data, errors } = result as GetResult
  if (errors?.length) return { kind: 'failed' }
  if (!data) return { kind: 'none', settings: DEFAULT_SETTINGS }
  return {
    kind: 'saved',
    settings: {
      briefEnabled: data.briefEnabled,
      briefTime: data.briefTime,
      remindersEnabled: data.remindersEnabled,
      reminderMinutes: data.reminderMinutes,
      briefingsEnabled: data.briefingsEnabled ?? DEFAULT_SETTINGS.briefingsEnabled,
      ordersEnabled: data.ordersEnabled ?? DEFAULT_SETTINGS.ordersEnabled,
    },
  }
}

type Write = 'update' | 'create'

/**
 * Which write to try first, and the one to fall back to if the first is refused
 * because the row's existence changed since loading (another device created it, or it was deleted).
 */
export function saveOrder(kind: 'saved' | 'none'): [Write, Write] {
  return kind === 'saved' ? ['update', 'create'] : ['create', 'update']
}

/** DynamoDB's condition check: a create on an existing id, or an update on a missing one. */
const conditionFailed = (errors: GraphQLError[] | undefined) =>
  Boolean(errors?.some((e) => /ConditionalCheckFailed/i.test(e.errorType ?? '') || /conditional request failed/i.test(e.message ?? '')))

/** A create refused because the row already exists. */
export const alreadyExists = conditionFailed
/** An update refused because the row doesn't exist. */
export const notFound = conditionFailed
