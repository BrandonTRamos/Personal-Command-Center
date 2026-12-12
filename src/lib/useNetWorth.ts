import { useCallback, useState } from 'react'
import { mockFidelityLinks, mockNetWorth } from '../data/mockNetWorth'
import type { Account, Balance, FidelityLink, HoldingsRecord, NetWorthSettings } from '../data/types'
import { backendConfigured, client } from './backend'
import { dropsHoldings } from './holdings'
import { accountLabel, type AccountFields } from './netWorth'
import { removeLinkAction, withoutLink } from './fidelityLinks'
import { saveUpload, type UploadOutcome, type UploadSaves } from './fidelitySave'
import type { UploadWrite } from './fidelityUpload'
import { accountsFromRows, balanceFromRow, linkFromRow, saveBalanceRow, saveLinkRow } from './netWorthRows'
import { NET_WORTH_SETTINGS_ID, saveNetWorthSettingsRow, settingsFromRow, startDateFromRow, type NetWorthSettingsRow } from './netWorthSettings'
import { paged } from './pageSize'
import { useHoldings } from './useHoldings'
import { liveList, mapRows } from './useLiveList'

export type NetWorthApi = {
  accounts: Account[]
  balances: Balance[]
  /** Which Account each Fidelity account number goes to (Import from Fidelity). Never shown unmasked. */
  links: FidelityLink[]
  /**
   * The Holdings records loaded so far (`loadHoldings`), plus the newest set per Account saved on this device. Only
   * the ones that count (`holdingsCount` in holdings.ts) are ever shown.
   */
  holdings: HoldingsRecord[]
  /**
   * Loads an Account's Holdings (every day's) when a sheet or the delete confirmation needs them; not with the page.
   * Resolves to whether they could be loaded (the saved copy stays shown when not).
   */
  loadHoldings: (accountId: string) => Promise<boolean>
  /** False until the lists (saved or live) have arrived. */
  ready: boolean
  /**
   * An Account checked with `checkAccount`, with its id made by the caller so its first Balance (from `recordBalance`)
   * can name it. That Balance is saved once the Account has been, so a failed add leaves no Balance behind.
   */
  addAccount: (account: Account, first?: Balance) => void
  /** Fields checked with `checkAccount`; an empty held at is cleared. */
  updateAccount: (id: string, fields: AccountFields) => void
  /** A Balance from `recordBalance`, and the one it replaces that day (same id), if any. Over a file's Balance, its Holdings go. */
  saveBalance: (balance: Balance, replaces?: Balance) => void
  /** Removes one Balance from an Account's history, and its Holdings with it. */
  deleteBalance: (balance: Balance) => void
  /** Closes an Account from a day checked with `checkClose`, or reopens it (null, checked with `checkReopen`). */
  setClosed: (id: string, closedOn: string | null) => void
  /** Deletes an Account, then (once that has saved) its Balances, Holdings and Fidelity link. A failed delete puts it back with the red message. */
  deleteAccount: (id: string) => void
  /**
   * Saves a Fidelity file's review (`uploadWrites`) through `saveUpload` (fidelitySave.ts: per row its new Account,
   * link, Holdings, then Balance, each once the one before has saved). Rows are independent: one that fails is named in
   * the red message and the others stand. Resolves once every row has settled, with how many Balances saved.
   */
  importFidelity: (writes: UploadWrite[]) => Promise<UploadOutcome>
  /**
   * Removes a Fidelity link (an Account's Remove link) or an ignore (the review's Stop ignoring): only the link record
   * goes, so the next upload asks where that Fidelity account goes. Shown at once; put back with the red message if it fails.
   */
  removeLink: (link: FidelityLink) => void
  /** Earliest day shown in the chart, change line and agent history (`YYYY-MM-DD`), or null for the first Balance. */
  startDate: string | null
  /** Saves the shared Net worth history start date (`YYYY-MM-DD` or null for the first Balance). */
  setStartDate: (startDate: string | null) => void
}

const stamp = <T>(row: T): T => ({ ...row, updatedAt: new Date().toISOString() })

function withFields(account: Account, fields: AccountFields): Account {
  const { heldAt: _h, updateEvery: _u, ...rest } = account
  return stamp({ ...rest, ...fields })
}

/** The list with `row` in place of any row with its id (stamped, as a write shows it). */
const put = <T extends { id: string }>(row: T) => (prev: T[]) => [...prev.filter((r) => r.id !== row.id), stamp(row)]

function withClosed(account: Account, closedOn: string | null): Account {
  const { closedOn: _c, ...rest } = account
  return stamp(closedOn ? { ...rest, closedOn } : rest)
}

function useLocalNetWorth(): NetWorthApi {
  const [demo] = useState(() => mockNetWorth(new Date()))
  const [accounts, setAccounts] = useState(demo.accounts)
  const [balances, setBalances] = useState(demo.balances)
  const [links, setLinks] = useState(mockFidelityLinks)
  const [holdings, setHoldings] = useState(demo.holdings)
  const [startDate, setStartDate] = useState<string | null>(null)
  return {
    accounts,
    balances,
    links,
    holdings,
    loadHoldings: useCallback(() => Promise.resolve(true), []),
    ready: true,
    addAccount: useCallback((account: Account, first?: Balance) => {
      setAccounts(put(account))
      if (first) setBalances(put(first))
    }, []),
    updateAccount: useCallback((id: string, fields: AccountFields) => setAccounts((prev) => prev.map((a) => (a.id === id ? withFields(a, fields) : a))), []),
    saveBalance: useCallback((balance: Balance, replaces?: Balance) => {
      setBalances(put(balance))
      // A Balance's Holdings go when it's typed over, corrected or deleted (they'd no longer count anyway).
      if (dropsHoldings(replaces, balance)) setHoldings((prev) => prev.filter((r) => r.id !== balance.id))
    }, []),
    deleteBalance: useCallback((balance: Balance) => {
      setBalances((prev) => prev.filter((b) => b.id !== balance.id))
      if (dropsHoldings(balance, undefined)) setHoldings((prev) => prev.filter((r) => r.id !== balance.id))
    }, []),
    setClosed: useCallback((id: string, closedOn: string | null) => setAccounts((prev) => prev.map((a) => (a.id === id ? withClosed(a, closedOn) : a))), []),
    deleteAccount: useCallback((id: string) => {
      setAccounts((prev) => prev.filter((a) => a.id !== id))
      setBalances((prev) => prev.filter((b) => b.accountId !== id))
      setHoldings((prev) => prev.filter((r) => r.accountId !== id))
      setLinks((prev) => prev.filter((l) => l.accountId !== id))
    }, []),
    // The same order and rules as the live app's, with writes that always save.
    importFidelity: useCallback(
      (writes: UploadWrite[]) =>
        saveUpload(writes, {
          addAccount: (account) => (setAccounts(put(account)), Promise.resolve(true)),
          saveLink: ({ link }) => (setLinks(put(link)), Promise.resolve(true)),
          saveHoldings: ({ record }) => (setHoldings(put(record)), Promise.resolve(true)),
          saveBalance: (_account, { balance }) => (setBalances(put(balance)), Promise.resolve(true)),
        }),
      [],
    ),
    removeLink: useCallback((link: FidelityLink) => setLinks((prev) => withoutLink(prev, link.id)), []),
    startDate,
    setStartDate,
  }
}

const useAccountList = liveList('netWorthAccounts', 'Account', () => client!.models.NetWorthAccount.observeQuery(paged()), accountsFromRows)
const useBalanceList = liveList('netWorthBalances', 'Balance', () => client!.models.NetWorthBalance.observeQuery(paged()), mapRows(balanceFromRow))
const useLinkList = liveList('fidelityLinks', 'Fidelity link', () => client!.models.FidelityLink.observeQuery(paged()), mapRows(linkFromRow))
const useSettingsList = liveList(
  'netWorthSettings', 'Net worth settings',
  () => client!.models.NetWorthSettings.observeQuery(paged()),
  (rows: NetWorthSettingsRow[]) => rows.filter(row => row.id === NET_WORTH_SETTINGS_ID).map(settingsFromRow),
)

function useBackendNetWorth(): NetWorthApi {
  const accounts = useAccountList()
  const balances = useBalanceList()
  const links = useLinkList()
  const settings = useSettingsList()
  const holdings = useHoldings(balances.items, balances.ready)
  const tidyHoldings = holdings.tidy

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
      writeBalance(balance.id, stamp(balance), `save the balance for “${account ? accountLabel(account) : 'the account'}”`, () => saveBalanceRow(balance, Boolean(replaces), client!.models.NetWorthBalance), {
        creates: !replaces,
      }),
    [writeBalance],
  )
  const saveBalance = useCallback(
    (balance: Balance, replaces?: Balance) => {
      const saved = writeBalanceOf(accountList.find((a) => a.id === balance.accountId), balance, replaces)
      if (replaces && dropsHoldings(replaces, balance)) tidyHoldings(replaces.id, saved)
    },
    [accountList, writeBalanceOf, tidyHoldings],
  )

  const addAccount = useCallback(
    (account: Account, first?: Balance) => {
      const { id, name, kind, heldAt, updateEvery } = account
      void writeAccount(id, stamp(account), `add “${accountLabel(account)}”`, () => client!.models.NetWorthAccount.create({ id, name, kind, heldAt: heldAt ?? null, updateEvery: updateEvery ?? null }), {
        creates: true,
      }).then((ok) => {
        // Its first Balance is saved once the Account has been, so a failed add leaves no Balance without an Account.
        if (ok && first) void writeBalanceOf(account, first)
      })
    },
    [writeAccount, writeBalanceOf],
  )

  const deleteBalance = useCallback(
    (balance: Balance) => {
      const account = accountList.find((a) => a.id === balance.accountId)
      const deleted = writeBalance(balance.id, null, `delete a balance for “${account ? accountLabel(account) : 'the account'}”`, () => client!.models.NetWorthBalance.delete({ id: balance.id }))
      if (dropsHoldings(balance, undefined)) tidyHoldings(balance.id, deleted)
    },
    [accountList, writeBalance, tidyHoldings],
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
  const removeHoldings = holdings.removeAll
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
        removeHoldings(id, accountLabel(account))
      })
    },
    [accountList, balanceList, linkList, writeAccount, writeBalance, writeLink, removeHoldings],
  )

  const saveHoldings = holdings.save
  const importFidelity = useCallback((writes: UploadWrite[]) => {
    const saves: UploadSaves = {
      addAccount: (account, label) => {
        const { id, name, kind, heldAt, updateEvery } = account
        return writeAccount(id, stamp(account), `add “${label}”`, () => client!.models.NetWorthAccount.create({ id, name, kind, heldAt: heldAt ?? null, updateEvery: updateEvery ?? null }), { creates: true })
      },
      saveLink: ({ link, exists }, label) =>
        writeLink(link.id, stamp(link), `save the Fidelity link for “${label}”`, () => saveLinkRow(link, exists, client!.models.FidelityLink), { creates: !exists }),
      saveHoldings: ({ record, exists }, label) => saveHoldings(record, exists, label),
      saveBalance: (account, { balance, replaces }) => writeBalanceOf(account, balance, replaces),
    }
    return saveUpload(writes, saves)
  }, [writeAccount, writeLink, saveHoldings, writeBalanceOf])

  const removeLink = useCallback(
    (link: FidelityLink) => {
      const account = link.ignored ? undefined : accountList.find((a) => a.id === link.accountId)
      void writeLink(link.id, null, removeLinkAction(link, account), () => client!.models.FidelityLink.delete({ id: link.id }))
    },
    [accountList, writeLink],
  )

  const settingsRow = settings.items.find((r) => r.id === NET_WORTH_SETTINGS_ID)
  const startDate = startDateFromRow(settingsRow)
  const writeSettings = settings.write
  const setStartDate = useCallback(
    (nextDate: string | null) => {
      const exists = Boolean(settingsRow)
      const next: NetWorthSettings = { id: NET_WORTH_SETTINGS_ID, startDate: nextDate }
      void writeSettings(
        NET_WORTH_SETTINGS_ID,
        stamp(next),
        'save the Net worth start date',
        () => saveNetWorthSettingsRow(next, exists, client!.models.NetWorthSettings),
        { creates: !exists },
      )
    },
    [settingsRow, writeSettings],
  )

  return {
    accounts: accountList,
    balances: balanceList,
    links: linkList,
    holdings: holdings.items,
    loadHoldings: holdings.load,
    ready: accounts.ready && balances.ready && links.ready && settings.ready,
    addAccount,
    updateAccount,
    saveBalance,
    deleteBalance,
    setClosed,
    deleteAccount,
    importFidelity,
    removeLink,
    startDate,
    setStartDate,
  }
}

/** The Net worth page's Accounts and Balances, and what can be done with them. */
export const useNetWorth = backendConfigured ? useBackendNetWorth : useLocalNetWorth
