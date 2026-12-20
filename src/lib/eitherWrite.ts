// Saving a row whose id is the same from every device (one Settings row, one Balance per Account per day): create or
// update, and if another device created or deleted that row since it was read, the other write. Shared by the app and
// the Lambdas, so no DOM or AWS imports.

export type Write = 'update' | 'create'

/** The part of an AppSync error this looks at. */
export type ConditionError = { message?: string; errorType?: string }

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
export const existenceChanged = (errors: readonly ConditionError[] | null | undefined) =>
  Boolean(
    errors?.some(
      (e) => /ConditionalCheckFailed/i.test(e.errorType ?? '') || /conditional request failed/i.test(e.message ?? ''),
    ),
  )

/** Runs the first write of `order`, and the second only if the first was refused by `existenceChanged`. */
export async function writeEither<R extends { errors?: readonly ConditionError[] | null }>(
  order: readonly [Write, Write],
  run: (kind: Write) => Promise<R>,
): Promise<R> {
  const first = await run(order[0])
  return existenceChanged(first.errors) ? run(order[1]) : first
}
