import { useCallback, useEffect, useState } from 'react'
import { mockNetWorth } from '../data/mockNetWorth'
import type { Account, AccountKind, Balance } from '../data/types'
import { backendConfigured, client } from './backend'
import { isKind, isRhythm, type AccountFields } from './netWorth'
import { existenceChanged } from './notificationSettings'
import { paged } from './pageSize'
import { useResumeCount } from './resume'
import { useOptimisticList } from './useOptimistic'
import { useSavedCopy } from './useSavedCopy'

export type NetWorthApi = {
  accounts: Account[]
  balances: Balance[]
  /** False until both lists (saved or live) have arrived. */
  ready: boolean
  /** An Account checked with `checkAccount`, with its id made by the caller (so a first Balance can name it). */
  addAccount: (account: Account) => void
  /** Fields checked with `checkAccount`; an empty held at is cleared. */
  updateAccount: (id: string, fields: AccountFields) => void
  /** A Balance from `recordBalance`, and the one it replaces that day (same id), if any. */
  saveBalance: (balance: Balance, replaces?: Balance) => void
  /** Removes one Balance from an Account's history. */
  deleteBalance: (balance: Balance) => void
  /** Closes an Account from a day checked with `checkClose`, or reopens it (null, checked with `checkReopen`). */
  setClosed: (id: string, closedOn: string | null) => void
  /** Deletes an Account, then (once that has saved) its Balances. A failed delete puts it back with the red message. */
  deleteAccount: (id: string) => void
}

const label = (name: string) => (name.length > 40 ? `${name.slice(0, 39)}…` : name)
const stamp = <T>(row: T): T => ({ ...row, updatedAt: new Date().toISOString() })

function withFields(account: Account, fields: AccountFields): Account {
  const { heldAt: _h, updateEvery: _u, ...rest } = account
  return stamp({ ...rest, ...fields })
}

function withClosed(account: Account, closedOn: string | null): Account {
  const { closedOn: _c, ...rest } = account
  return stamp(closedOn ? { ...rest, closedOn } : rest)
}

function useLocalNetWorth(): NetWorthApi {
  const [demo] = useState(() => mockNetWorth(new Date()))
  const [accounts, setAccounts] = useState(demo.accounts)
  const [balances, setBalances] = useState(demo.balances)
  return {
    accounts,
    balances,
    ready: true,
    addAccount: useCallback((account: Account) => setAccounts((prev) => [...prev, stamp(account)]), []),
    updateAccount: useCallback((id: string, fields: AccountFields) => setAccounts((prev) => prev.map((a) => (a.id === id ? withFields(a, fields) : a))), []),
    saveBalance: useCallback((balance: Balance) => setBalances((prev) => [...prev.filter((b) => b.id !== balance.id), stamp(balance)]), []),
    deleteBalance: useCallback((balance: Balance) => setBalances((prev) => prev.filter((b) => b.id !== balance.id)), []),
    setClosed: useCallback((id: string, closedOn: string | null) => setAccounts((prev) => prev.map((a) => (a.id === id ? withClosed(a, closedOn) : a))), []),
    deleteAccount: useCallback((id: string) => {
      setAccounts((prev) => prev.filter((a) => a.id !== id))
      setBalances((prev) => prev.filter((b) => b.accountId !== id))
    }, []),
  }
}

// Like Vendors: changes show at once (useOptimisticList), and a cold start shows the copy saved on this device.
function useBackendNetWorth(): NetWorthApi {
  const savedAccounts = useSavedCopy<Account>('netWorthAccounts')
  const savedBalances = useSavedCopy<Balance>('netWorthBalances')
  const accounts = useOptimisticList<Account>(() => savedAccounts.saved ?? [])
  const balances = useOptimisticList<Balance>(() => savedBalances.saved ?? [])
  const [accountsReady, setAccountsReady] = useState(savedAccounts.saved !== null)
  const [balancesReady, setBalancesReady] = useState(savedBalances.saved !== null)
  const resumed = useResumeCount()

  const acceptAccounts = savedAccounts.accept
  const receiveAccounts = accounts.receive
  useEffect(() => {
    const sub = client!.models.NetWorthAccount.observeQuery(paged()).subscribe({
      next: ({ items, isSynced }) => {
        const list = acceptAccounts(
          () =>
            items
              .filter((a) => isKind(a.kind))
              .map((a): Account => ({
                id: a.id,
                name: a.name,
                kind: a.kind as AccountKind,
                heldAt: a.heldAt ?? undefined,
                updateEvery: isRhythm(a.updateEvery) ? a.updateEvery : undefined,
                closedOn: a.closedOn ?? undefined,
                createdAt: a.createdAt,
                updatedAt: a.updatedAt,
              })),
          isSynced,
        )
        if (!list) return
        receiveAccounts(list)
        setAccountsReady(true)
      },
      error: (err) => {
        setAccountsReady(true)
        console.error('Account subscription failed', err)
      },
    })
    return () => sub.unsubscribe()
  }, [acceptAccounts, receiveAccounts, resumed])

  const acceptBalances = savedBalances.accept
  const receiveBalances = balances.receive
  useEffect(() => {
    const sub = client!.models.NetWorthBalance.observeQuery(paged()).subscribe({
      next: ({ items, isSynced }) => {
        const list = acceptBalances(
          () =>
            items.map((b): Balance => ({
              id: b.id,
              accountId: b.accountId,
              date: b.date,
              amount: b.amount,
              source: b.source ?? undefined,
              createdAt: b.createdAt,
              updatedAt: b.updatedAt,
            })),
          isSynced,
        )
        if (!list) return
        receiveBalances(list)
        setBalancesReady(true)
      },
      error: (err) => {
        setBalancesReady(true)
        console.error('Balance subscription failed', err)
      },
    })
    return () => sub.unsubscribe()
  }, [acceptBalances, receiveBalances, resumed])

  const writeAccount = accounts.write
  const addAccount = useCallback(
    (account: Account) => {
      const { id, name, kind, heldAt, updateEvery } = account
      void writeAccount(id, stamp(account), `add “${label(name)}”`, () => client!.models.NetWorthAccount.create({ id, name, kind, heldAt: heldAt ?? null, updateEvery: updateEvery ?? null }), {
        creates: true,
      })
    },
    [writeAccount],
  )

  const accountList = accounts.items
  const updateAccount = useCallback(
    (id: string, fields: AccountFields) => {
      const account = accountList.find((a) => a.id === id)
      if (!account) return
      const shown = withFields(account, fields)
      void writeAccount(id, shown, `save “${label(shown.name)}”`, () =>
        client!.models.NetWorthAccount.update({ id, name: fields.name, kind: fields.kind, heldAt: fields.heldAt ?? null, updateEvery: fields.updateEvery ?? null }),
      )
    },
    [accountList, writeAccount],
  )

  const writeBalance = balances.write
  const saveBalance = useCallback(
    (balance: Balance, replaces?: Balance) => {
      const name = accountList.find((a) => a.id === balance.accountId)?.name ?? 'the account'
      const row = { id: balance.id, accountId: balance.accountId, date: balance.date, amount: balance.amount, source: balance.source ?? null }
      const run = (kind: 'create' | 'update') => (kind === 'create' ? client!.models.NetWorthBalance.create(row) : client!.models.NetWorthBalance.update(row))
      // One Balance per Account per day: the id is the same from every device, so if another device created (or
      // deleted) that day's row since this list loaded, the first write is refused and the other one replaces it.
      const order: ['create' | 'update', 'create' | 'update'] = replaces ? ['update', 'create'] : ['create', 'update']
      void writeBalance(
        balance.id,
        stamp(balance),
        `save the balance for “${label(name)}”`,
        async () => {
          const first = await run(order[0])
          return existenceChanged(first.errors) ? run(order[1]) : first
        },
        { creates: !replaces },
      )
    },
    [accountList, writeBalance],
  )

  const deleteBalance = useCallback(
    (balance: Balance) => {
      const name = accountList.find((a) => a.id === balance.accountId)?.name ?? 'the account'
      void writeBalance(balance.id, null, `delete a balance for “${label(name)}”`, () => client!.models.NetWorthBalance.delete({ id: balance.id }))
    },
    [accountList, writeBalance],
  )

  // Only the closing date is written, so closing can't overwrite another device's rename.
  const setClosed = useCallback(
    (id: string, closedOn: string | null) => {
      const account = accountList.find((a) => a.id === id)
      if (!account) return
      void writeAccount(id, withClosed(account, closedOn), `${closedOn ? 'close' : 'reopen'} “${label(account.name)}”`, () => client!.models.NetWorthAccount.update({ id, closedOn }))
    },
    [accountList, writeAccount],
  )

  const balanceList = balances.items
  const deleteAccount = useCallback(
    (id: string) => {
      const account = accountList.find((a) => a.id === id)
      if (!account) return
      const history = balanceList.filter((b) => b.accountId === id)
      void writeAccount(id, null, `delete “${label(account.name)}”`, () => client!.models.NetWorthAccount.delete({ id })).then((ok) => {
        // Its Balances go once the Account's own delete has saved; until then (or if one fails) the rules ignore them.
        if (!ok) return
        for (const b of history) void writeBalance(b.id, null, `delete a balance for “${label(account.name)}”`, () => client!.models.NetWorthBalance.delete({ id: b.id }))
      })
    },
    [accountList, balanceList, writeAccount, writeBalance],
  )

  return { accounts: accountList, balances: balanceList, ready: accountsReady && balancesReady, addAccount, updateAccount, saveBalance, deleteBalance, setClosed, deleteAccount }
}

/** The Net worth page's Accounts and Balances, and what can be done with them. */
export const useNetWorth = backendConfigured ? useBackendNetWorth : useLocalNetWorth
