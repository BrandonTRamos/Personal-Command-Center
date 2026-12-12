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

/** Follows `nextToken` until a list query is exhausted. */
export async function listAll<T>(
  page: (nextToken?: string) => Promise<{ data: T[]; nextToken?: string | null; errors?: unknown }>,
): Promise<T[]> {
  const items: T[] = []
  let nextToken: string | undefined
  do {
    const res = await page(nextToken)
    if (res.errors) throw new Error(`List failed: ${JSON.stringify(res.errors)}`)
    items.push(...res.data)
    nextToken = res.nextToken ?? undefined
  } while (nextToken)
  return items
}
