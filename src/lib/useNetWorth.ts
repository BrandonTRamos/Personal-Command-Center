import { useCallback, useState } from 'react'
import { mockFidelityLinks, mockNetWorth } from '../data/mockNetWorth'
import type { Account, Balance, FidelityLink, HoldingsRecord, NetWorthSettings } from '../data/types'
import { backendConfigured, client } from './backend'
import { dropsHoldings } from './holdings'
import { accountLabel, type AccountFields } from './netWorth'
import { removeLinkAction } from './fidelityLinks'
import { saveUpload, type UploadOutcome, type UploadSaves } from './fidelitySave'
import type { UploadWrite } from './fidelityUpload'
import { accountsFromRows, balanceFromRow, linkFromRow, saveBalanceRow, saveLinkRow } from './netWorthRows'
import {
  NET_WORTH_SETTINGS_ID,
  saveNetWorthSettingsRow,
  settingsFromRow,
  startDateFromRow,
  type NetWorthSettingsRow,
} from './netWorthSettings'
import { paged } from './pageSize'
import { useHoldings } from './useHoldings'
import { liveList, localList, mapRows } from './useLiveList'

export type NetWorthApi = {
  accounts: Account[]
  balances: Balance[]
  links: FidelityLink[]
  holdings: HoldingsRecord[]
  loadHoldings: (accountId: string) => Promise<boolean>
  ready: boolean
  addAccount: (account: Account, first?: Balance) => void
  updateAccount: (id: string, fields: AccountFields) => void
  saveBalance: (balance: Balance, replaces?: Balance) => void
  deleteBalance: (balance: Balance) => void
  setClosed: (id: string, closedOn: string | null) => void
  deleteAccount: (id: string) => void
  importFidelity: (writes: UploadWrite[]) => Promise<UploadOutcome>
  removeLink: (link: FidelityLink) => void
  startDate: string | null
  setStartDate: (startDate: string | null) => void
}

const stamp = <T>(row: T): T => ({ ...row, updatedAt: new Date().toISOString() })
const withFields = ({ heldAt: _h, updateEvery: _u, ...rest }: Account, fields: AccountFields): Account =>
  stamp({ ...rest, ...fields })
const withClosed = ({ closedOn: _c, ...rest }: Account, closedOn: string | null): Account =>
  stamp(closedOn ? { ...rest, closedOn } : rest)
const accountRow = ({ id, name, kind, heldAt, updateEvery }: Account) => ({
  id,
  name,
  kind,
  heldAt: heldAt ?? null,
  updateEvery: updateEvery ?? null,
})

const useAccountList = backendConfigured
  ? liveList(
      'netWorthAccounts',
      'Account',
      () => client!.models.NetWorthAccount.observeQuery(paged()),
      accountsFromRows,
    )
  : localList((): Account[] => [])
const useBalanceList = backendConfigured
  ? liveList(
      'netWorthBalances',
      'Balance',
      () => client!.models.NetWorthBalance.observeQuery(paged()),
      mapRows(balanceFromRow),
    )
  : localList((): Balance[] => [])
const useLinkList = backendConfigured
  ? liveList(
      'fidelityLinks',
      'Fidelity link',
      () => client!.models.FidelityLink.observeQuery(paged()),
      mapRows(linkFromRow),
    )
  : localList(() => mockFidelityLinks)
const useSettingsList = backendConfigured
  ? liveList(
      'netWorthSettings',
      'Net worth settings',
      () => client!.models.NetWorthSettings.observeQuery(paged()),
      (rows: NetWorthSettingsRow[]) => rows.filter((row) => row.id === NET_WORTH_SETTINGS_ID).map(settingsFromRow),
    )
  : localList((): NetWorthSettings[] => [{ id: NET_WORTH_SETTINGS_ID, startDate: null }])

export function useNetWorth(): NetWorthApi {
  const [demo] = useState(() => (backendConfigured ? null : mockNetWorth(new Date())))
  const accounts = useAccountList(undefined, demo ? () => demo.accounts : undefined)
  const balances = useBalanceList(undefined, demo ? () => demo.balances : undefined)
  const links = useLinkList()
  const settings = useSettingsList()
  const holdings = useHoldings(balances.items, balances.ready, demo ? () => demo.holdings : undefined)

  const { items: accountList, write: writeAccount } = accounts
  const { items: balanceList, write: writeBalance } = balances
  const { items: linkList, write: writeLink } = links
  const { tidy: tidyHoldings, removeAll: removeHoldings, save: saveHoldings } = holdings

  const updateAccount = useCallback(
    (id: string, fields: AccountFields) => {
      const account = accountList.find((a) => a.id === id)
      if (!account) return
      const shown = withFields(account, fields)
      void writeAccount(id, shown, `save “${accountLabel(shown)}”`, () =>
        client!.models.NetWorthAccount.update(accountRow(shown)),
      )
    },
    [accountList, writeAccount],
  )

  // One Balance per Account per day: same id from every device, so concurrent creates/deletes reconcile in saveBalanceRow.
  const writeBalanceOf = useCallback(
    (account: Pick<Account, 'name'> | undefined, balance: Balance, replaces?: Balance) =>
      writeBalance(
        balance.id,
        stamp(balance),
        `save the balance for “${account ? accountLabel(account) : 'the account'}”`,
        () => saveBalanceRow(balance, Boolean(replaces), client!.models.NetWorthBalance),
        { creates: !replaces },
      ),
    [writeBalance],
  )

  const saveBalance = useCallback(
    (balance: Balance, replaces?: Balance) => {
      const saved = writeBalanceOf(
        accountList.find((a) => a.id === balance.accountId),
        balance,
        replaces,
      )
      if (replaces && dropsHoldings(replaces, balance)) tidyHoldings(replaces.id, saved)
    },
    [accountList, writeBalanceOf, tidyHoldings],
  )

  const addAccount = useCallback(
    (account: Account, first?: Balance) => {
      void writeAccount(
        account.id,
        stamp(account),
        `add “${accountLabel(account)}”`,
        () => client!.models.NetWorthAccount.create(accountRow(account)),
        { creates: true },
      ).then((ok) => {
        if (ok && first) void writeBalanceOf(account, first)
      })
    },
    [writeAccount, writeBalanceOf],
  )

  const deleteBalance = useCallback(
    (balance: Balance) => {
      const account = accountList.find((a) => a.id === balance.accountId)
      const deleted = writeBalance(
        balance.id,
        null,
        `delete a balance for “${account ? accountLabel(account) : 'the account'}”`,
        () => client!.models.NetWorthBalance.delete({ id: balance.id }),
      )
      if (dropsHoldings(balance, undefined)) tidyHoldings(balance.id, deleted)
    },
    [accountList, writeBalance, tidyHoldings],
  )

  // Only closedOn is written so closing cannot overwrite another device's rename.
  const setClosed = useCallback(
    (id: string, closedOn: string | null) => {
      const account = accountList.find((a) => a.id === id)
      if (account)
        void writeAccount(
          id,
          withClosed(account, closedOn),
          `${closedOn ? 'close' : 'reopen'} “${accountLabel(account)}”`,
          () => client!.models.NetWorthAccount.update({ id, closedOn }),
        )
    },
    [accountList, writeAccount],
  )

  const deleteAccount = useCallback(
    (id: string) => {
      const account = accountList.find((a) => a.id === id)
      if (!account) return
      const history = balanceList.filter((b) => b.accountId === id)
      const linked = linkList.filter((l) => l.accountId === id)
      const label = accountLabel(account)
      void writeAccount(id, null, `delete “${label}”`, () => client!.models.NetWorthAccount.delete({ id })).then(
        (ok) => {
          if (!ok) return
          for (const b of history)
            void writeBalance(b.id, null, `delete a balance for “${label}”`, () =>
              client!.models.NetWorthBalance.delete({ id: b.id }),
            )
          for (const l of linked)
            void writeLink(l.id, null, `delete the Fidelity link for “${label}”`, () =>
              client!.models.FidelityLink.delete({ id: l.id }),
            )
          removeHoldings(id, label)
        },
      )
    },
    [accountList, balanceList, linkList, writeAccount, writeBalance, writeLink, removeHoldings],
  )

  const importFidelity = useCallback(
    (writes: UploadWrite[]) => {
      const saves: UploadSaves = {
        addAccount: (account, label) =>
          writeAccount(
            account.id,
            stamp(account),
            `add “${label}”`,
            () => client!.models.NetWorthAccount.create(accountRow(account)),
            { creates: true },
          ),
        saveLink: ({ link, exists }, label) =>
          writeLink(
            link.id,
            stamp(link),
            `save the Fidelity link for “${label}”`,
            () => saveLinkRow(link, exists, client!.models.FidelityLink),
            { creates: !exists },
          ),
        saveHoldings: ({ record, exists }, label) => saveHoldings(record, exists, label),
        saveBalance: (account, { balance, replaces }) => writeBalanceOf(account, balance, replaces),
      }
      return saveUpload(writes, saves)
    },
    [writeAccount, writeLink, saveHoldings, writeBalanceOf],
  )

  const removeLink = useCallback(
    (link: FidelityLink) => {
      const account = link.ignored ? undefined : accountList.find((a) => a.id === link.accountId)
      void writeLink(link.id, null, removeLinkAction(link, account), () =>
        client!.models.FidelityLink.delete({ id: link.id }),
      )
    },
    [accountList, writeLink],
  )

  const settingsRow = settings.items.find((r) => r.id === NET_WORTH_SETTINGS_ID)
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
    startDate: startDateFromRow(settingsRow),
    setStartDate,
  }
}
