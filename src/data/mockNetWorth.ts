// Demo data for the Net worth page (no backend): made-up Accounts in every Kind, each with a Balance on the 1st of
// every month for the last year (one Closed five months ago), generated relative to today, and Holdings for the 401k's and
// the brokerage's Balances read from a Fidelity file. Kept out of mock.ts so it loads with the page.
import type { Account, Balance, FidelityLink, Holding, HoldingsRecord } from './types'
import { balanceId, FIDELITY_FILE } from '../lib/netWorth'
import { toISODate } from '../lib/dates'

type Seed = Account & {
  /** The Balance a year ago, and its change per month (a fraction; negative for a Debt being paid down). */
  start: number
  growth: number
  /** How much it wanders month to month, as a fraction. */
  wobble: number
  /** Months since its latest Balance (0 = this month's 1st), so the demo has an Out of date Account. */
  lastMonthsAgo?: number
  /** Closed this many months ago, on the 15th (after its last Balance), so the demo has a Closed Account. */
  closedMonthsAgo?: number
}

const SEEDS: Seed[] = [
  { id: 'nw-401k', name: '401k', kind: 'retirement', heldAt: 'Fidelity', start: 182_000, growth: 0.011, wobble: 0.025 },
  {
    id: 'nw-roth',
    name: 'Roth IRA',
    kind: 'retirement',
    heldAt: 'Fidelity',
    start: 41_500,
    growth: 0.009,
    wobble: 0.03,
  },
  { id: 'nw-hsa', name: 'HSA', kind: 'retirement', heldAt: 'Fidelity', start: 9_800, growth: 0.014, wobble: 0.02 },
  {
    id: 'nw-brokerage',
    name: 'Brokerage',
    kind: 'investments',
    heldAt: 'Fidelity',
    start: 63_000,
    growth: 0.008,
    wobble: 0.035,
  },
  {
    id: 'nw-checking',
    name: 'Checking',
    kind: 'cash',
    heldAt: 'Main Street Bank',
    start: 6_200,
    growth: 0,
    wobble: 0.18,
  },
  {
    id: 'nw-savings',
    name: 'High-yield savings',
    kind: 'cash',
    heldAt: 'Main Street Bank',
    start: 18_000,
    growth: 0.012,
    wobble: 0.01,
  },
  { id: 'nw-house', name: 'House', kind: 'property', start: 412_000, growth: 0.003, wobble: 0.004 },
  {
    id: 'nw-mortgage',
    name: 'Mortgage',
    kind: 'debt',
    heldAt: 'Main Street Bank',
    start: 298_400,
    growth: -0.0021,
    wobble: 0,
  },
  {
    id: 'nw-student',
    name: 'Student loan',
    kind: 'debt',
    heldAt: 'Nelnet',
    start: 14_900,
    growth: -0.018,
    wobble: 0,
    lastMonthsAgo: 2,
  },
  {
    id: 'nw-old-checking',
    name: 'Old checking',
    kind: 'cash',
    heldAt: 'City Credit Union',
    start: 1_400,
    growth: -0.02,
    wobble: 0.05,
    lastMonthsAgo: 5,
    closedMonthsAgo: 5,
  },
]

/** A steady, repeatable wobble in [-1, 1] for an Account and month (no Math.random, so reloads look the same). */
const wave = (seed: number, month: number) =>
  Math.sin(seed * 12.9898 + month * 78.233) * 0.5 + Math.sin(month * 1.7 + seed) * 0.5

/**
 * What the demo's Fidelity-file Balances held: each Holding's share of the Balance, price and cost basis as a share of
 * its value (null = none, like cash). The last one takes what's left, so a day's Holdings add up to its Balance exactly.
 */
type HoldingSeed = { name: string; symbol: string; share: number; price: number | null; basis: number | null }
const HOLDINGS: Record<string, { months: number[]; items: HoldingSeed[] }> = {
  // The 401k's last two Balances came from files: the newest shows in its sheet, the one before from the history.
  'nw-401k': {
    months: [10, 11],
    items: [
      { name: 'FIDELITY 500 INDEX FUND', symbol: 'FXAIX', share: 0.56, price: 212.4, basis: 0.78 },
      { name: 'FIDELITY TOTAL INTERNATIONAL INDEX', symbol: 'FTIHX', share: 0.24, price: 15.62, basis: 0.91 },
      { name: 'FIDELITY US BOND INDEX', symbol: 'FXNAX', share: 0.15, price: 10.31, basis: 1.06 },
      { name: 'HELD IN MONEY MARKET', symbol: 'SPAXX', share: 0.05, price: null, basis: null },
    ],
  },
  // The brokerage's file is from last month; an agent has recorded a newer Balance since.
  'nw-brokerage': {
    months: [10],
    items: [
      { name: 'FIDELITY ZERO TOTAL MARKET INDEX', symbol: 'FZROX', share: 0.62, price: 19.88, basis: 0.84 },
      { name: 'ACME WIDGETS INC COM', symbol: 'ACME', share: 0.21, price: 146.12, basis: 1.12 },
      { name: 'Pending activity', symbol: '', share: -0.01, price: null, basis: null },
      { name: 'HELD IN MONEY MARKET', symbol: 'SPAXX', share: 0.18, price: null, basis: null },
    ],
  },
}

function holdingsOf(balance: Balance, items: HoldingSeed[]): HoldingsRecord {
  const totalCents = Math.round(balance.amount * 100)
  let left = totalCents
  const holdings: Holding[] = items.map((seed, i) => {
    const valueCents = i === items.length - 1 ? left : Math.round(totalCents * seed.share)
    left -= valueCents
    const value = valueCents / 100
    return {
      name: seed.name,
      symbol: seed.symbol,
      quantity: seed.price === null ? null : Math.round((value / seed.price) * 1000) / 1000,
      price: seed.price,
      value,
      costBasis: seed.basis === null ? null : Math.round(value * seed.basis * 100) / 100,
    }
  })
  return {
    id: balance.id,
    accountId: balance.accountId,
    date: balance.date,
    total: balance.amount,
    holdings,
    createdAt: balance.createdAt,
    updatedAt: balance.updatedAt,
  }
}

export function mockNetWorth(now: Date): { accounts: Account[]; balances: Balance[]; holdings: HoldingsRecord[] } {
  const created = new Date(now.getFullYear() - 1, now.getMonth(), 1).toISOString()
  const accounts: Account[] = SEEDS.map(({ id, name, kind, heldAt, closedMonthsAgo }) => ({
    id,
    name,
    kind,
    ...(heldAt ? { heldAt } : {}),
    ...(closedMonthsAgo !== undefined
      ? { closedOn: toISODate(new Date(now.getFullYear(), now.getMonth() - closedMonthsAgo, 15)) }
      : {}),
    createdAt: created,
    updatedAt: created,
  }))
  const balances: Balance[] = []
  const holdings: HoldingsRecord[] = []
  SEEDS.forEach((seed, i) => {
    for (let month = 0; month < 12 - (seed.lastMonthsAgo ?? 0); month++) {
      const date = toISODate(new Date(now.getFullYear(), now.getMonth() - 11 + month, 1))
      const amount =
        Math.round(seed.start * (1 + seed.growth) ** month * (1 + seed.wobble * wave(i + 1, month)) * 100) / 100
      // The latest brokerage figure came from an agent reading the statement; some came from Fidelity files.
      const fromFile = HOLDINGS[seed.id]?.months.includes(month)
      const source = seed.id === 'nw-brokerage' && month === 11 ? 'Finance agent' : fromFile ? FIDELITY_FILE : undefined
      const at = new Date(`${date}T09:00:00`).toISOString()
      const balance: Balance = {
        id: balanceId(seed.id, date),
        accountId: seed.id,
        date,
        amount,
        ...(source ? { source } : {}),
        createdAt: at,
        updatedAt: at,
      }
      balances.push(balance)
      if (fromFile) holdings.push(holdingsOf(balance, HOLDINGS[seed.id].items))
    }
  })
  return { accounts, balances, holdings }
}

/**
 * The demo's one remembered Fidelity link: the made-up file's brokerage account (src/lib/fixtures/fidelity-positions-made-up.csv,
 * a made-up number) goes to Brokerage, so a demo upload shows a linked row beside the ones to place.
 */
export const mockFidelityLinks: FidelityLink[] = [{ id: 'Z00000001', accountId: 'nw-brokerage', name: 'Individual' }]
