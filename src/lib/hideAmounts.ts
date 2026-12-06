// Hide amounts on the Net worth page: every dollar figure swapped for dots, so the page can be opened on a shared
// screen. Pure apart from the device's saved choice; the spec is .scratch/net-worth-tracker/spec.md.
import { deviceFlag, type FlagStore } from './deviceFlag'
import { formatMoney, HIDDEN_AMOUNT } from './netWorth'

// Kept in netWorth.ts (which formats the 1-month change) so the two modules don't import each other.
export { HIDDEN_AMOUNT }

/** An amount as the page shows it: dollars, or dots while amounts are hidden. */
export const shownMoney = (amount: number, hidden: boolean) => (hidden ? HIDDEN_AMOUNT : formatMoney(amount))

/** The button's label: what a tap will do. */
export const toggleLabel = (hidden: boolean) => (hidden ? 'Show amounts' : 'Hide amounts')

// Kept on this device (and kept at sign-out, like the theme).
const flag = deviceFlag('cc-networth-hidden')

/** Whether amounts were last hidden on this device; shown when nothing is stored or the browser won't say. */
export const readAmountsHidden = (store?: () => FlagStore) => flag.read(store)

/** Remembers the choice on this device; if the browser won't store it, it lasts until the page is opened again. */
export const saveAmountsHidden = (hidden: boolean, store?: () => FlagStore) => flag.save(hidden, store)
