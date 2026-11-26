import { DEFAULT_SETTINGS, type NotifySettings } from '../../amplify/functions/notify/plan'

/** The stored row; the newer fields are missing on older rows. */
type Row = Omit<NotifySettings, 'briefingsEnabled' | 'ordersEnabled' | 'researchEnabled' | 'bookingsEnabled' | 'buildsEnabled'> & {
  briefingsEnabled?: boolean | null
  ordersEnabled?: boolean | null
  researchEnabled?: boolean | null
  bookingsEnabled?: boolean | null
  buildsEnabled?: boolean | null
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

/** `result` is the model `get` response. A request that throws is a failure; the hook doesn't call this for it. */
export function loadOutcome({ data, errors }: GetResult): LoadOutcome {
  if (errors?.length || data === undefined) return { kind: 'failed' }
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
      researchEnabled: data.researchEnabled ?? DEFAULT_SETTINGS.researchEnabled,
      bookingsEnabled: data.bookingsEnabled ?? DEFAULT_SETTINGS.bookingsEnabled,
      buildsEnabled: data.buildsEnabled ?? DEFAULT_SETTINGS.buildsEnabled,
    },
  }
}

/**
 * The settings a push-sender run plans with, by the same rule as `loadOutcome`: the saved values,
 * or the defaults only when the server answered cleanly with no row. A read that failed (errors,
 * or no answer) throws, so the run ends before anything is planned, sent or recorded as sent,
 * shows as a failed run, and the next run tries again.
 */
export function settingsForRun(result: GetResult | null | undefined): NotifySettings {
  const outcome = loadOutcome(result ?? {})
  if (outcome.kind === 'failed') {
    const reasons = (result?.errors ?? []).map((e) => e.message ?? e.errorType).filter(Boolean)
    throw new Error(`Notification settings couldn't be read, so nothing was sent${reasons.length ? `: ${reasons.join('; ')}` : ''}`)
  }
  return outcome.settings
}

export type Write = 'update' | 'create'

/**
 * Which write to try first, and the one to fall back to if the first is refused
 * because the row's existence changed since loading (another device created it, or it was deleted).
 */
export function saveOrder(kind: 'saved' | 'none'): [Write, Write] {
  return kind === 'saved' ? ['update', 'create'] : ['create', 'update']
}

/**
 * Whether a write was refused by DynamoDB's condition check (a create on an existing id, or an
 * update on a missing one), so the other write from `saveOrder` should be tried.
 */
export const existenceChanged = (errors: GraphQLError[] | undefined) =>
  Boolean(errors?.some((e) => /ConditionalCheckFailed/i.test(e.errorType ?? '') || /conditional request failed/i.test(e.message ?? '')))
