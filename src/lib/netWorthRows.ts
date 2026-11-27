// Net worth's stored rows: reading Accounts, Balances, Fidelity links and Holdings from the data API's rows, and saving them. Shared by
// the app (useNetWorth) and the MCP Lambda, so no DOM or AWS imports; the rules themselves are in netWorth.ts.
import type { Account, AccountKind, Balance, FidelityLink, Holding, HoldingsRecord } from '../data/types'
import { saveOrder, writeEither, type ConditionError } from './eitherWrite'
import { isKind, isRhythm } from './netWorth'

/** A `NetWorthAccount` row as the data API returns it. */
export type AccountRecord = {
  id: string
  name: string
  kind: string
  heldAt?: string | null
  updateEvery?: number | null
  closedOn?: string | null
  createdAt?: string
  updatedAt?: string
}

/** A `NetWorthBalance` row as the data API returns it. */
export type BalanceRecord = { id: string; accountId: string; date: string; amount: number; source?: string | null; createdAt?: string; updatedAt?: string }

/** The fields a Balance is saved with. */
export type BalanceFields = { id: string; accountId: string; date: string; amount: number; source: string | null }

/** The Accounts in stored rows; one with an unknown Kind is left out, and an unknown rhythm counts as unset. */
export function accountsFromRows(rows: readonly AccountRecord[]): Account[] {
  return rows
    .filter((a) => isKind(a.kind))
    .map((a) => ({
      id: a.id,
      name: a.name,
      kind: a.kind as AccountKind,
      ...(a.heldAt ? { heldAt: a.heldAt } : {}),
      ...(isRhythm(a.updateEvery) ? { updateEvery: a.updateEvery } : {}),
      ...(a.closedOn ? { closedOn: a.closedOn } : {}),
      ...(a.createdAt !== undefined ? { createdAt: a.createdAt } : {}),
      ...(a.updatedAt !== undefined ? { updatedAt: a.updatedAt } : {}),
    }))
}

/** A Balance from its stored row; no source = Brandon's own. */
export function balanceFromRow(b: BalanceRecord): Balance {
  return {
    id: b.id,
    accountId: b.accountId,
    date: b.date,
    amount: b.amount,
    ...(b.source ? { source: b.source } : {}),
    ...(b.createdAt !== undefined ? { createdAt: b.createdAt } : {}),
    ...(b.updatedAt !== undefined ? { updatedAt: b.updatedAt } : {}),
  }
}

/**
 * Saves a Balance. Its id is its Account and day, the same from every device, so `replaces` (the list read showed one
 * that day) picks update first, else create; if another device created or deleted that row since, the other write.
 */
export function saveBalanceRow<R extends { errors?: readonly ConditionError[] | null }>(
  balance: Balance,
  replaces: boolean,
  model: { create: (row: BalanceFields) => Promise<R>; update: (row: BalanceFields) => Promise<R> },
): Promise<R> {
  const row: BalanceFields = { id: balance.id, accountId: balance.accountId, date: balance.date, amount: balance.amount, source: balance.source ?? null }
  return writeEither(saveOrder(replaces ? 'saved' : 'none'), (kind) => model[kind](row))
}

/** A `FidelityLink` row as the data API returns it (id = the Fidelity account number). */
export type LinkRecord = { id: string; accountId?: string | null; ignored?: boolean | null; name: string; createdAt?: string; updatedAt?: string }

/** The fields a link is saved with. */
export type LinkFields = { id: string; accountId: string | null; ignored: boolean | null; name: string }

/** A Fidelity link from its stored row. */
export function linkFromRow(l: LinkRecord): FidelityLink {
  return {
    id: l.id,
    ...(l.accountId ? { accountId: l.accountId } : {}),
    ...(l.ignored ? { ignored: true } : {}),
    name: l.name,
    ...(l.createdAt !== undefined ? { createdAt: l.createdAt } : {}),
    ...(l.updatedAt !== undefined ? { updatedAt: l.updatedAt } : {}),
  }
}

/** Saves a link. Its id is the Fidelity account number: update when one was read (`exists`), else create; then the other. */
export function saveLinkRow<R extends { errors?: readonly ConditionError[] | null }>(
  link: FidelityLink,
  exists: boolean,
  model: { create: (row: LinkFields) => Promise<R>; update: (row: LinkFields) => Promise<R> },
): Promise<R> {
  const row: LinkFields = { id: link.id, accountId: link.accountId ?? null, ignored: link.ignored ?? null, name: link.name }
  return writeEither(saveOrder(exists ? 'saved' : 'none'), (kind) => model[kind](row))
}

/** A `NetWorthHoldings` row as the data API returns it (id = its Balance's). */
export type HoldingsRow = {
  id: string
  accountId: string
  date: string
  total: number
  holdings?: readonly ({ name: string; symbol?: string | null; quantity?: number | null; price?: number | null; value?: number | null; costBasis?: number | null } | null)[] | null
  createdAt?: string
  updatedAt?: string
}

/** The fields a Holdings record is saved with. */
export type HoldingsFields = { id: string; accountId: string; date: string; total: number; holdings: Holding[] }

/** A day's Holdings from its stored row; missing values are null, and a missing list is none. */
export function holdingsFromRow(r: HoldingsRow): HoldingsRecord {
  const holdings = (r.holdings ?? []).flatMap((h) =>
    h ? [{ name: h.name, symbol: h.symbol ?? '', quantity: h.quantity ?? null, price: h.price ?? null, value: h.value ?? null, costBasis: h.costBasis ?? null }] : [],
  )
  return {
    id: r.id,
    accountId: r.accountId,
    date: r.date,
    total: r.total,
    holdings,
    ...(r.createdAt !== undefined ? { createdAt: r.createdAt } : {}),
    ...(r.updatedAt !== undefined ? { updatedAt: r.updatedAt } : {}),
  }
}

/**
 * Saves a day's Holdings. Its id is that day's Balance's, so a second file for the day replaces it: update when one is
 * expected (`exists`), else create; if that row appeared or went since, the other write.
 */
export function saveHoldingsRow<R extends { errors?: readonly ConditionError[] | null }>(
  record: HoldingsRecord,
  exists: boolean,
  model: { create: (row: HoldingsFields) => Promise<R>; update: (row: HoldingsFields) => Promise<R> },
): Promise<R> {
  const row: HoldingsFields = { id: record.id, accountId: record.accountId, date: record.date, total: record.total, holdings: record.holdings }
  return writeEither(saveOrder(exists ? 'saved' : 'none'), (kind) => model[kind](row))
}
