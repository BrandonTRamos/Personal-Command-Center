import { useCallback, useEffect, useRef, useState } from 'react'
import type { Balance, HoldingsRecord } from '../data/types'
import { client } from './backend'
import { dataSession, readCached, writeCached } from './dataCache'
import { newestHoldings } from './holdings'
import { holdingsFromRow, saveHoldingsRow } from './netWorthRows'
import { PAGE_SIZE } from './pageSize'
import { useOptimisticList } from './useOptimistic'

/** Never the rows themselves in the log: they're what Brandon holds. */
const logged = (err: unknown) => (err instanceof Error ? err.message : String(err))

/**
 * Net worth's Holdings records (backend only; useNetWorth's demo keeps its own). They load per Account when a sheet
 * needs them, never with the page. What's shown is each loaded Account's records plus, for the rest, the newest set
 * per Account saved on this device (once the Balances they're checked against are in), so a sheet shows it at once and
 * offline. Every write goes through the list's `write`, so writes to one record go out in the order they were made.
 */
export function useHoldings(balances: Balance[], balancesReady: boolean) {
  const [session] = useState(dataSession)
  const [initial] = useState(() => readCached<HoldingsRecord>('netWorthHoldings') ?? [])
  const saved = useRef(initial)
  const loaded = useRef(new Map<string, HoldingsRecord[]>())
  const list = useOptimisticList<HoldingsRecord>(() => saved.current)
  // Bumped when Holdings were loaded or written, so the device copy is saved again.
  const [changed, setChanged] = useState(0)

  const receive = list.receive
  const write = list.write
  const show = useCallback(() => {
    const byAccount = loaded.current
    receive([...saved.current.filter((r) => !byAccount.has(r.accountId)), ...[...byAccount.values()].flat()])
    setChanged((n) => n + 1)
  }, [receive])

  /** Every day's records for an Account, read afresh from the server. */
  const listFor = useCallback(async (accountId: string) => {
    const rows: HoldingsRecord[] = []
    let nextToken: string | null | undefined
    do {
      const res = await client!.models.NetWorthHoldings.listNetWorthHoldingsByAccount({ accountId }, { limit: PAGE_SIZE, nextToken })
      if (res.errors?.length) throw new Error(res.errors[0].message)
      rows.push(...res.data.map(holdingsFromRow))
      nextToken = res.nextToken
    } while (nextToken)
    return rows
  }, [])

  /** Loads an Account's records into what's shown; resolves to whether it could (the saved copy stays when not). */
  const load = useCallback(
    (accountId: string) =>
      listFor(accountId).then(
        (rows) => {
          loaded.current.set(accountId, rows)
          show()
          return true
        },
        (err: unknown) => {
          console.error('Couldn’t load Holdings', logged(err))
          return false
        },
      ),
    [listFor, show],
  )

  /** A Fidelity file's record for a day; `exists` when one is probably there to update. */
  const save = useCallback(
    (record: HoldingsRecord, exists: boolean, label: string) =>
      write(record.id, { ...record, updatedAt: new Date().toISOString() }, `save the Holdings for “${label}”`, () => saveHoldingsRow(record, exists, client!.models.NetWorthHoldings), {
        creates: !exists,
      }).then((ok) => {
        if (ok) setChanged((n) => n + 1)
        return ok
      }),
    [write],
  )

  const forget = useCallback(
    (id: string) => {
      for (const [accountId, rows] of loaded.current) loaded.current.set(accountId, rows.filter((r) => r.id !== id))
      saved.current = saved.current.filter((r) => r.id !== id)
      show()
    },
    [show],
  )

  /**
   * A Balance typed over, corrected or deleted takes its Holdings with it once that change has saved (`balanceSaved`).
   * They stopped counting at once (holdingsCount), so this is tidying, done quietly: a failure (or the Balance not
   * saving) leaves a record that's never shown. Queued now, so a later file's record for the same day goes after it.
   */
  const tidy = useCallback(
    (id: string, balanceSaved: Promise<boolean>) => {
      void write(
        id,
        null,
        'tidy Holdings',
        async () => {
          if (!(await balanceSaved)) throw new Error('The balance wasn’t saved')
          return client!.models.NetWorthHoldings.delete({ id })
        },
        { quiet: true },
      ).then((ok) => {
        if (ok) forget(id)
      })
    },
    [write, forget],
  )

  /** Deletes every day's records for a deleted Account, read afresh (not just the ones a sheet loaded). */
  const removeAll = useCallback(
    (accountId: string, label: string) => {
      listFor(accountId).then(
        (rows) => {
          for (const r of rows) void write(r.id, null, `delete the Holdings for “${label}”`, () => client!.models.NetWorthHoldings.delete({ id: r.id }))
        },
        (err: unknown) => console.error('Couldn’t list Holdings to delete', logged(err)),
      )
    },
    [listFor, write],
  )

  const items = list.items
  useEffect(() => {
    if (!changed || !balancesReady) return
    writeCached('netWorthHoldings', newestHoldings(items, balances), session)
  }, [changed, balancesReady, items, balances, session])

  return { items, load, save, tidy, removeAll }
}
