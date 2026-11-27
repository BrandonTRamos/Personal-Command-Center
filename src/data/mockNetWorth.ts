// Demo data for the Net worth page (no backend): made-up Accounts in every Kind, each with a Balance on the 1st of
// every month for the last year (one Closed five months ago), generated relative to today. Kept out of mock.ts so it loads with the page.
import type { Account, Balance, FidelityLink } from './types'
import { balanceId } from '../lib/netWorth'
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
  { id: 'nw-roth', name: 'Roth IRA', kind: 'retirement', heldAt: 'Fidelity', start: 41_500, growth: 0.009, wobble: 0.03 },
  { id: 'nw-hsa', name: 'HSA', kind: 'retirement', heldAt: 'Fidelity', start: 9_800, growth: 0.014, wobble: 0.02 },
  { id: 'nw-brokerage', name: 'Brokerage', kind: 'investments', heldAt: 'Fidelity', start: 63_000, growth: 0.008, wobble: 0.035 },
  { id: 'nw-checking', name: 'Checking', kind: 'cash', heldAt: 'Main Street Bank', start: 6_200, growth: 0, wobble: 0.18 },
  { id: 'nw-savings', name: 'High-yield savings', kind: 'cash', heldAt: 'Main Street Bank', start: 18_000, growth: 0.012, wobble: 0.01 },
  { id: 'nw-house', name: 'House', kind: 'property', start: 412_000, growth: 0.003, wobble: 0.004 },
  { id: 'nw-mortgage', name: 'Mortgage', kind: 'debt', heldAt: 'Main Street Bank', start: 298_400, growth: -0.0021, wobble: 0 },
  { id: 'nw-student', name: 'Student loan', kind: 'debt', heldAt: 'Nelnet', start: 14_900, growth: -0.018, wobble: 0, lastMonthsAgo: 2 },
  { id: 'nw-old-checking', name: 'Old checking', kind: 'cash', heldAt: 'City Credit Union', start: 1_400, growth: -0.02, wobble: 0.05, lastMonthsAgo: 5, closedMonthsAgo: 5 },
]

/** A steady, repeatable wobble in [-1, 1] for an Account and month (no Math.random, so reloads look the same). */
const wave = (seed: number, month: number) => Math.sin(seed * 12.9898 + month * 78.233) * 0.5 + Math.sin(month * 1.7 + seed) * 0.5

export function mockNetWorth(now: Date): { accounts: Account[]; balances: Balance[] } {
  const created = new Date(now.getFullYear() - 1, now.getMonth(), 1).toISOString()
  const accounts: Account[] = SEEDS.map(({ id, name, kind, heldAt, closedMonthsAgo }) => ({
    id,
    name,
    kind,
    ...(heldAt ? { heldAt } : {}),
    ...(closedMonthsAgo !== undefined ? { closedOn: toISODate(new Date(now.getFullYear(), now.getMonth() - closedMonthsAgo, 15)) } : {}),
    createdAt: created,
    updatedAt: created,
  }))
  const balances: Balance[] = []
  SEEDS.forEach((seed, i) => {
    for (let month = 0; month < 12 - (seed.lastMonthsAgo ?? 0); month++) {
      const date = toISODate(new Date(now.getFullYear(), now.getMonth() - 11 + month, 1))
      const amount = Math.round(seed.start * (1 + seed.growth) ** month * (1 + seed.wobble * wave(i + 1, month)) * 100) / 100
      // The latest brokerage figure came from an agent reading the statement.
      const source = seed.id === 'nw-brokerage' && month === 11 ? 'Finance agent' : undefined
      const at = new Date(`${date}T09:00:00`).toISOString()
      balances.push({ id: balanceId(seed.id, date), accountId: seed.id, date, amount, ...(source ? { source } : {}), createdAt: at, updatedAt: at })
    }
  })
  return { accounts, balances }
}

/**
 * The demo's one remembered Fidelity link: the made-up file's brokerage account (src/lib/fixtures/fidelity-positions-made-up.csv,
 * a made-up number) goes to Brokerage, so a demo upload shows a linked row beside the ones to place.
 */
export const mockFidelityLinks: FidelityLink[] = [{ id: 'Z00000001', accountId: 'nw-brokerage', name: 'Individual' }]
