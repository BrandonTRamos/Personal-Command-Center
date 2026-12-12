/** Group in input order, including the order of each group's first appearance. */
export function groupBy<T, K>(items: readonly T[], key: (item: T, index: number) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>()
  items.forEach((item, i) => {
    const k = key(item, i)
    const group = groups.get(k)
    if (group) group.push(item)
    else groups.set(k, [item])
  })
  return groups
}

// A batched lookup should choose the same first match as rows.find, even across overlapping pages.
export function indexById<T extends { id: string }>(rows: readonly T[]) {
  const index = new Map<string, T>()
  for (const row of rows) if (!index.has(row.id)) index.set(row.id, row)
  return index
}

/** Same locale and case/accent rules as the app's name lists, with one collator per session. */
export const byName = new Intl.Collator(undefined, { sensitivity: 'base' }).compare
