import { useCallback, useEffect, useRef, useState } from 'react'
import type { Balance, HoldingsRecord } from '../data/types'
import { backendConfigured, client } from './backend'
import { dataSession, readCached, writeCached } from './dataCache'
import { newestHoldings } from './holdings'
import { holdingsFromRow, saveHoldingsRow } from './netWorthRows'
import { listAll, PAGE_SIZE } from './pageSize'
import { useOptimisticList } from './useOptimistic'

// Never log the rows themselves: they're what Brandon holds.
const logged = (err: unknown) => (err instanceof Error ? err.message : String(err))

export type HoldingsApi = {
  items: HoldingsRecord[]
  load: (accountId: string) => Promise<boolean>
  save: (record: HoldingsRecord, exists: boolean, label: string) => Promise<boolean>
  tidy: (id: string, balanceSaved: Promise<boolean>) => void
  removeAll: (accountId: string, label: string) => void
}

function useLocalHoldings(_balances: Balance[], _ready: boolean, seed?: () => HoldingsRecord[]): HoldingsApi {
  const [items, setItems] = useState<HoldingsRecord[]>(() => seed?.() ?? [])
  return {
    items,
    load: useCallback(() => Promise.resolve(true), []),
    save: useCallback((record: HoldingsRecord) => {
      const next = { ...record, updatedAt: new Date().toISOString() }
      setItems((prev) => [...prev.filter((r) => r.id !== record.id), next])
      return Promise.resolve(true)
    }, []),
    tidy: useCallback((id: string) => setItems((prev) => prev.filter((r) => r.id !== id)), []),
    removeAll: useCallback(
      (accountId: string) => setItems((prev) => prev.filter((r) => r.accountId !== accountId)),
      [],
    ),
  }
}

function useBackendHoldings(balances: Balance[], balancesReady: boolean): HoldingsApi {
  const [session] = useState(dataSession)
  const [initial] = useState(() => readCached<HoldingsRecord>('netWorthHoldings') ?? [])
  const saved = useRef(initial)
  const loaded = useRef(new Map<string, HoldingsRecord[]>())
  const { items, receive, write } = useOptimisticList<HoldingsRecord>(() => saved.current)
  const [changed, setChanged] = useState(0)

  const show = useCallback(() => {
    const byAccount = loaded.current
    receive([...saved.current.filter((r) => !byAccount.has(r.accountId)), ...[...byAccount.values()].flat()])
    setChanged((n) => n + 1)
  }, [receive])

  const listFor = useCallback(async (accountId: string) => {
    const rows = await listAll((nextToken) =>
      client!.models.NetWorthHoldings.listNetWorthHoldingsByAccount({ accountId }, { limit: PAGE_SIZE, nextToken }),
    )
    return rows.map(holdingsFromRow)
  }, [])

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

  const save = useCallback(
    (record: HoldingsRecord, exists: boolean, label: string) =>
      write(
        record.id,
        { ...record, updatedAt: new Date().toISOString() },
        `save the Holdings for “${label}”`,
        () => saveHoldingsRow(record, exists, client!.models.NetWorthHoldings),
        { creates: !exists },
      ).then((ok) => {
        if (ok) setChanged((n) => n + 1)
        return ok
      }),
    [write],
  )

  const forget = useCallback(
    (id: string) => {
      for (const [accountId, rows] of loaded.current)
        loaded.current.set(
          accountId,
          rows.filter((r) => r.id !== id),
        )
      saved.current = saved.current.filter((r) => r.id !== id)
      show()
    },
    [show],
  )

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

  const removeAll = useCallback(
    (accountId: string, label: string) => {
      listFor(accountId).then(
        (rows) => {
          for (const r of rows)
            void write(r.id, null, `delete the Holdings for “${label}”`, () =>
              client!.models.NetWorthHoldings.delete({ id: r.id }),
            )
        },
        (err: unknown) => console.error('Couldn’t list Holdings to delete', logged(err)),
      )
    },
    [listFor, write],
  )

  useEffect(() => {
    if (changed && balancesReady) writeCached('netWorthHoldings', newestHoldings(items, balances), session)
  }, [changed, balancesReady, items, balances, session])

  return { items, load, save, tidy, removeAll }
}

export const useHoldings = backendConfigured ? useBackendHoldings : useLocalHoldings
