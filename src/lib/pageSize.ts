/**
 * Rows per list request. AppSync's default is 100, so a few hundred events took several back-to-back requests;
 * at 1000 most lists arrive in one. Used by the app's live queries and the Lambdas' list loops.
 */
export const PAGE_SIZE = 1000

/**
 * observeQuery options with the page size added. The runtime passes `limit` on to each `list` request (and leaves
 * it out of the live subscriptions), but observeQuery's types don't include it.
 */
export function paged<T extends object>(options?: T): T {
  return { ...options, limit: PAGE_SIZE } as T
}
