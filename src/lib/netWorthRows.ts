import type { Account, AccountKind, Balance, FidelityLink, Holding, HoldingsRecord } from '../data/types'
import { saveOrder, writeEither, type ConditionError } from './eitherWrite'
import { isKind, isRhythm } from './netWorth'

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
export type BalanceRecord = {
  id: string
  accountId: string
  date: string
  amount: number
  source?: string | null
  createdAt?: string
  updatedAt?: string
}
export type BalanceFields = { id: string; accountId: string; date: string; amount: number; source: string | null }
export type LinkRecord = {
  id: string
  accountId?: string | null
  ignored?: boolean | null
  name: string
  createdAt?: string
  updatedAt?: string
}
export type LinkFields = { id: string; accountId: string | null; ignored: boolean | null; name: string }
export type HoldingsRow = {
  id: string
  accountId: string
  date: string
  total: number
  createdAt?: string
  updatedAt?: string
  holdings?:
    | readonly ({
        name: string
        symbol?: string | null
        quantity?: number | null
        price?: number | null
        value?: number | null
        costBasis?: number | null
      } | null)[]
    | null
}
export type HoldingsFields = { id: string; accountId: string; date: string; total: number; holdings: Holding[] }

const stamps = (r: { createdAt?: string; updatedAt?: string }) => ({
  ...(r.createdAt !== undefined ? { createdAt: r.createdAt } : {}),
  ...(r.updatedAt !== undefined ? { updatedAt: r.updatedAt } : {}),
})
const saveRow = <F, R extends { errors?: readonly ConditionError[] | null }>(
  row: F,
  exists: boolean,
  model: { create: (r: F) => Promise<R>; update: (r: F) => Promise<R> },
) => writeEither(saveOrder(exists ? 'saved' : 'none'), (kind) => model[kind](row))

export const accountsFromRows = (rows: readonly AccountRecord[]): Account[] =>
  rows
    .filter((a) => isKind(a.kind))
    .map((a) => ({
      id: a.id,
      name: a.name,
      kind: a.kind as AccountKind,
      ...(a.heldAt ? { heldAt: a.heldAt } : {}),
      ...(isRhythm(a.updateEvery) ? { updateEvery: a.updateEvery } : {}),
      ...(a.closedOn ? { closedOn: a.closedOn } : {}),
      ...stamps(a),
    }))

export const balanceFromRow = (b: BalanceRecord): Balance => ({
  id: b.id,
  accountId: b.accountId,
  date: b.date,
  amount: b.amount,
  ...(b.source ? { source: b.source } : {}),
  ...stamps(b),
})

export const saveBalanceRow = <R extends { errors?: readonly ConditionError[] | null }>(
  balance: Balance,
  replaces: boolean,
  model: { create: (row: BalanceFields) => Promise<R>; update: (row: BalanceFields) => Promise<R> },
) =>
  saveRow(
    {
      id: balance.id,
      accountId: balance.accountId,
      date: balance.date,
      amount: balance.amount,
      source: balance.source ?? null,
    },
    replaces,
    model,
  )

export const linkFromRow = (l: LinkRecord): FidelityLink => ({
  id: l.id,
  ...(l.accountId ? { accountId: l.accountId } : {}),
  ...(l.ignored ? { ignored: true } : {}),
  name: l.name,
  ...stamps(l),
})

export const saveLinkRow = <R extends { errors?: readonly ConditionError[] | null }>(
  link: FidelityLink,
  exists: boolean,
  model: { create: (row: LinkFields) => Promise<R>; update: (row: LinkFields) => Promise<R> },
) =>
  saveRow(
    { id: link.id, accountId: link.accountId ?? null, ignored: link.ignored ?? null, name: link.name },
    exists,
    model,
  )

export function holdingsFromRow(r: HoldingsRow): HoldingsRecord {
  const holdings = (r.holdings ?? []).flatMap((h) =>
    h
      ? [
          {
            name: h.name,
            symbol: h.symbol ?? '',
            quantity: h.quantity ?? null,
            price: h.price ?? null,
            value: h.value ?? null,
            costBasis: h.costBasis ?? null,
          },
        ]
      : [],
  )
  return { id: r.id, accountId: r.accountId, date: r.date, total: r.total, holdings, ...stamps(r) }
}

export const saveHoldingsRow = <R extends { errors?: readonly ConditionError[] | null }>(
  record: HoldingsRecord,
  exists: boolean,
  model: { create: (row: HoldingsFields) => Promise<R>; update: (row: HoldingsFields) => Promise<R> },
) =>
  saveRow(
    { id: record.id, accountId: record.accountId, date: record.date, total: record.total, holdings: record.holdings },
    exists,
    model,
  )
