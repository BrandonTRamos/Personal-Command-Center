import { useCallback, useEffect, useState } from 'react'
import { mockFidelityLinks, mockNetWorth } from '../data/mockNetWorth'
import type { Account, Balance, FidelityLink } from '../data/types'
import { backendConfigured, client } from './backend'
import { accountLabel, type AccountFields } from './netWorth'
import { withoutLink } from './fidelityLinks'
import type { UploadWrite } from './fidelityUpload'
import { accountsFromRows, balanceFromRow, linkFromRow, saveBalanceRow, saveLinkRow } from './netWorthRows'
import { paged } from './pageSize'
import { useResumeCount } from './resume'
import { useOptimisticList } from './useOptimistic'
import { useSavedCopy } from './useSavedCopy'

export type NetWorthApi = {
  accounts: Account[]
  balances: Balance[]
  /** Which Account each Fidelity account number goes to (Import from Fidelity). Never shown unmasked. */
  links: FidelityLink[]
  /** False until the lists (saved or live) have arrived. */
  ready: boolean
  /**
   * An Account checked with `checkAccount`, with its id made by the caller so its first Balance (from `recordBalance`)
   * can name it. That Balance is saved once the Account has been, so a failed add leaves no Balance behind.
   */
  addAccount: (account: Account, first?: Balance) => void
  /** Fields checked with `checkAccount`; an empty held at is cleared. */
  updateAccount: (id: string, fields: AccountFields) => void
  /** A Balance from `recordBalance`, and the one it replaces that day (same id), if any. */
  saveBalance: (balance: Balance, replaces?: Balance) => void
  /** Removes one Balance from an Account's history. */
  deleteBalance: (balance: Balance) => void
  /** Closes an Account from a day checked with `checkClose`, or reopens it (null, checked with `checkReopen`). */
  setClosed: (id: string, closedOn: string | null) => void
  /** Deletes an Account, then (once that has saved) its Balances and Fidelity link. A failed delete puts it back with the red message. */
  deleteAccount: (id: string) => void
  /**
   * Saves a Fidelity file's review (`uploadWrites`): per row its new Account (when it's new), then once that has saved
   * its link, then once that has saved its Balance; an ignored row only its link. Rows are independent: one that fails
   * is named in the red message and the others stand.
   */
  importFidelity: (writes: UploadWrite[]) => void
  /**
   * Removes a Fidelity link (an Account's Remove link) or an ignore (the review's Stop ignoring): only the link record
   * goes, so the next upload asks where that Fidelity account goes. Shown at once; put back with the red message if it fails.
   */
  removeLink: (link: FidelityLink) => void
}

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
  const [links, setLinks] = useState(mockFidelityLinks)
  return {
    accounts,
    balances,
    links,
    ready: true,
    addAccount: useCallback((account: Account, first?: Balance) => {
      setAccounts((prev) => [...prev, stamp(account)])
      if (first) setBalances((prev) => [...prev, stamp(first)])
    }, []),
    updateAccount: useCallback((id: string, fields: AccountFields) => setAccounts((prev) => prev.map((a) => (a.id === id ? withFields(a, fields) : a))), []),
    saveBalance: useCallback((balance: Balance) => setBalances((prev) => [...prev.filter((b) => b.id !== balance.id), stamp(balance)]), []),
    deleteBalance: useCallback((balance: Balance) => setBalances((prev) => prev.filter((b) => b.id !== balance.id)), []),
    setClosed: useCallback((id: string, closedOn: string | null) => setAccounts((prev) => prev.map((a) => (a.id === id ? withClosed(a, closedOn) : a))), []),
    deleteAccount: useCallback((id: string) => {
      setAccounts((prev) => prev.filter((a) => a.id !== id))
      setBalances((prev) => prev.filter((b) => b.accountId !== id))
      setLinks((prev) => prev.filter((l) => l.accountId !== id))
    }, []),
    importFidelity: useCallback((writes: UploadWrite[]) => {
      const made = writes.flatMap((w) => (w.createAccount && w.account ? [stamp(w.account)] : []))
      setAccounts((prev) => [...prev, ...made])
      const linked = writes.flatMap((w) => (w.link ? [stamp(w.link.link)] : []))
      const recorded = writes.flatMap((w) => (w.balance ? [stamp(w.balance.balance)] : []))
      setLinks((prev) => [...prev.filter((l) => !linked.some((n) => n.id === l.id)), ...linked])
      setBalances((prev) => [...prev.filter((b) => !recorded.some((r) => r.id === b.id)), ...recorded])
    }, []),
    removeLink: useCallback((link: FidelityLink) => setLinks((prev) => withoutLink(prev, link.id)), []),
  }
}

// Like Vendors: changes show at once (useOptimisticList), and a cold start shows the copy saved on this device.
function useBackendNetWorth(): NetWorthApi {
  const savedAccounts = useSavedCopy<Account>('netWorthAccounts')
  const savedBalances = useSavedCopy<Balance>('netWorthBalances')
  const accounts = useOptimisticList<Account>(() => savedAccounts.saved ?? [])
  const balances = useOptimisticList<Balance>(() => savedBalances.saved ?? [])
  const savedLinks = useSavedCopy<FidelityLink>('fidelityLinks')
  const links = useOptimisticList<FidelityLink>(() => savedLinks.saved ?? [])
  const [accountsReady, setAccountsReady] = useState(savedAccounts.saved !== null)
  const [balancesReady, setBalancesReady] = useState(savedBalances.saved !== null)
  const [linksReady, setLinksReady] = useState(savedLinks.saved !== null)
  const resumed = useResumeCount()

  const acceptAccounts = savedAccounts.accept
  const receiveAccounts = accounts.receive
  useEffect(() => {
    const sub = client!.models.NetWorthAccount.observeQuery(paged()).subscribe({
      next: ({ items, isSynced }) => {
        const list = acceptAccounts(() => accountsFromRows(items), isSynced)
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
        const list = acceptBalances(() => items.map(balanceFromRow), isSynced)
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

  const acceptLinks = savedLinks.accept
  const receiveLinks = links.receive
  useEffect(() => {
    const sub = client!.models.FidelityLink.observeQuery(paged()).subscribe({
      next: ({ items, isSynced }) => {
        const list = acceptLinks(() => items.map(linkFromRow), isSynced)
        if (!list) return
        receiveLinks(list)
        setLinksReady(true)
      },
      error: (err) => {
        setLinksReady(true)
        // Never the rows themselves: they hold Fidelity account numbers.
        console.error('Fidelity link subscription failed', err)
      },
    })
    return () => sub.unsubscribe()
  }, [acceptLinks, receiveLinks, resumed])

  const writeAccount = accounts.write
  const accountList = accounts.items
  const updateAccount = useCallback(
    (id: string, fields: AccountFields) => {
      const account = accountList.find((a) => a.id === id)
      if (!account) return
      const shown = withFields(account, fields)
      void writeAccount(id, shown, `save “${accountLabel(shown)}”`, () =>
        client!.models.NetWorthAccount.update({ id, name: fields.name, kind: fields.kind, heldAt: fields.heldAt ?? null, updateEvery: fields.updateEvery ?? null }),
      )
    },
    [accountList, writeAccount],
  )

  const writeBalance = balances.write
  // One Balance per Account per day: the id is the same from every device, so if another device created (or deleted)
  // that day's row since this list loaded, the first write is refused and the other one replaces it (saveBalanceRow).
  const writeBalanceOf = useCallback(
    (account: Pick<Account, 'name'> | undefined, balance: Balance, replaces?: Balance) =>
      void writeBalance(
        balance.id,
        stamp(balance),
        `save the balance for “${account ? accountLabel(account) : 'the account'}”`,
        () => saveBalanceRow(balance, Boolean(replaces), { create: (row) => client!.models.NetWorthBalance.create(row), update: (row) => client!.models.NetWorthBalance.update(row) }),
        { creates: !replaces },
      ),
    [writeBalance],
  )
  const saveBalance = useCallback(
    (balance: Balance, replaces?: Balance) => writeBalanceOf(accountList.find((a) => a.id === balance.accountId), balance, replaces),
    [accountList, writeBalanceOf],
  )

  const addAccount = useCallback(
    (account: Account, first?: Balance) => {
      const { id, name, kind, heldAt, updateEvery } = account
      void writeAccount(id, stamp(account), `add “${accountLabel(account)}”`, () => client!.models.NetWorthAccount.create({ id, name, kind, heldAt: heldAt ?? null, updateEvery: updateEvery ?? null }), {
        creates: true,
      }).then((ok) => {
        // Its first Balance is saved once the Account has been, so a failed add leaves no Balance without an Account.
        if (ok && first) writeBalanceOf(account, first)
      })
    },
    [writeAccount, writeBalanceOf],
  )

  const deleteBalance = useCallback(
    (balance: Balance) => {
      const account = accountList.find((a) => a.id === balance.accountId)
      void writeBalance(balance.id, null, `delete a balance for “${account ? accountLabel(account) : 'the account'}”`, () => client!.models.NetWorthBalance.delete({ id: balance.id }))
    },
    [accountList, writeBalance],
  )

  // Only the closing date is written, so closing can't overwrite another device's rename.
  const setClosed = useCallback(
    (id: string, closedOn: string | null) => {
      const account = accountList.find((a) => a.id === id)
      if (!account) return
      void writeAccount(id, withClosed(account, closedOn), `${closedOn ? 'close' : 'reopen'} “${accountLabel(account)}”`, () => client!.models.NetWorthAccount.update({ id, closedOn }))
    },
    [accountList, writeAccount],
  )

  const balanceList = balances.items
  const linkList = links.items
  const writeLink = links.write
  const deleteAccount = useCallback(
    (id: string) => {
      const account = accountList.find((a) => a.id === id)
      if (!account) return
      const history = balanceList.filter((b) => b.accountId === id)
      const linked = linkList.filter((l) => l.accountId === id)
      void writeAccount(id, null, `delete “${accountLabel(account)}”`, () => client!.models.NetWorthAccount.delete({ id })).then((ok) => {
        // Its Balances and link go once the Account's own delete has saved; until then (or if one fails) the rules
        // ignore them (a link to a deleted Account counts as no link).
        if (!ok) return
        for (const b of history) void writeBalance(b.id, null, `delete a balance for “${accountLabel(account)}”`, () => client!.models.NetWorthBalance.delete({ id: b.id }))
        for (const l of linked) void writeLink(l.id, null, `delete the Fidelity link for “${accountLabel(account)}”`, () => client!.models.FidelityLink.delete({ id: l.id }))
      })
    },
    [accountList, balanceList, linkList, writeAccount, writeBalance, writeLink],
  )

  const importFidelity = useCallback(
    (writes: UploadWrite[]) => {
      for (const { account, createAccount, link, balance } of writes) {
        // Named by its Account, else (Ignore) by Fidelity's name for it; never by its number.
        const label = account ? accountLabel(account) : accountLabel({ name: link?.link.name ?? 'the account' })
        const saveBalanceOf = () => {
          if (account && balance) writeBalanceOf(account, balance.balance, balance.replaces)
        }
        // The link first, so a Balance never lands without the choice that put it there being remembered.
        const saveLinkThenBalance = () => {
          if (!link) return saveBalanceOf()
          void writeLink(link.link.id, stamp(link.link), `save the Fidelity link for “${label}”`, () =>
            saveLinkRow(link.link, link.exists, { create: (row) => client!.models.FidelityLink.create(row), update: (row) => client!.models.FidelityLink.update(row) }),
            { creates: !link.exists },
          ).then((ok) => {
            if (ok) saveBalanceOf()
          })
        }
        if (!createAccount || !account) {
          saveLinkThenBalance()
          continue
        }
        // A new Account first: when it fails, no link or Balance is left behind.
        const { id, name, kind, heldAt, updateEvery } = account
        void writeAccount(id, stamp(account), `add “${label}”`, () => client!.models.NetWorthAccount.create({ id, name, kind, heldAt: heldAt ?? null, updateEvery: updateEvery ?? null }), {
          creates: true,
        }).then((ok) => {
          if (ok) saveLinkThenBalance()
        })
      }
    },
    [writeAccount, writeBalanceOf, writeLink],
  )

  const removeLink = useCallback(
    (link: FidelityLink) => {
      const account = link.ignored ? undefined : accountList.find((a) => a.id === link.accountId)
      // Named by its Account, else by Fidelity's name for it; never by its number.
      const action = link.ignored || !account ? `stop ignoring “${accountLabel({ name: link.name })}”` : `remove the Fidelity link for “${accountLabel(account)}”`
      void writeLink(link.id, null, action, () => client!.models.FidelityLink.delete({ id: link.id }))
    },
    [accountList, writeLink],
  )

  return {
    accounts: accountList,
    balances: balanceList,
    links: linkList,
    ready: accountsReady && balancesReady && linksReady,
    addAccount,
    updateAccount,
    saveBalance,
    deleteBalance,
    setClosed,
    deleteAccount,
    importFidelity,
    removeLink,
  }
}

/** The Net worth page's Accounts and Balances, and what can be done with them. */
export const useNetWorth = backendConfigured ? useBackendNetWorth : useLocalNetWorth
