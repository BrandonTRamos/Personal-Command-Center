import { diffRecords } from './ec2'

type Inventory<Row, T> = {
  label: 'Instances' | 'Apps'
  load: (region: string) => Promise<T[]>
  list: (
    nextToken?: string,
  ) => Promise<{ data: Row[]; nextToken?: string | null; errors?: readonly { message: string }[] }>
  read: (row: Row) => T
  same: (a: T, b: T) => boolean
  save: (record: T, exists: boolean) => Promise<void>
  remove: (id: string) => Promise<unknown>
}

/** Reconcile only regions that answered. A failed region keeps every saved row. */
export async function sweep<Row, T extends { id: string; region: string }>(
  enabled: Promise<string[]>,
  inventory: Inventory<Row, T>,
) {
  const all = await enabled
  const results = await Promise.allSettled(all.map((region) => inventory.load(region)))
  const checked: string[] = [],
    failed: string[] = []
  const fresh: T[] = []
  results.forEach((res, i) => {
    if (res.status === 'fulfilled') {
      checked.push(all[i])
      fresh.push(...res.value)
    } else {
      failed.push(all[i])
      const service = inventory.label === 'Apps' ? 'Amplify in ' : ''
      console.error(`Couldn't check ${service}${all[i]}`, res.reason)
    }
  })
  const stored: T[] = []
  let nextToken: string | undefined
  do {
    const res = await inventory.list(nextToken)
    if (res.errors?.length) throw new Error(res.errors.map((e) => e.message).join('; '))
    stored.push(...res.data.map((row) => inventory.read(row)))
    nextToken = res.nextToken ?? undefined
  } while (nextToken)

  const { create, update, remove } = diffRecords(stored, fresh, checked, inventory.same)
  await Promise.all([
    ...create.map((r) => inventory.save(r, false)),
    ...update.map((r) => inventory.save(r, true)),
    ...remove.map((id) => inventory.remove(id)),
  ])
  if (create.length + update.length + remove.length) {
    console.log(inventory.label + ' changed', {
      created: create.length,
      updated: update.length,
      removed: remove.length,
    })
  }
  return failed
}
