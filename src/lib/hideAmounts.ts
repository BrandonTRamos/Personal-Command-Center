// Hide amounts on the Net worth page: every dollar figure swapped for dots, so the page can be opened on a shared
// screen. Pure apart from the device's saved choice; the spec is .scratch/net-worth-tracker/spec.md.
import { formatMoney } from './netWorth'

/** What a hidden amount shows instead. */
export const HIDDEN_AMOUNT = '••••'

/** An amount as the page shows it: dollars, or dots while amounts are hidden. */
export const shownMoney = (amount: number, hidden: boolean) => (hidden ? HIDDEN_AMOUNT : formatMoney(amount))

/** The button's label: what a tap will do. */
export const toggleLabel = (hidden: boolean) => (hidden ? 'Show amounts' : 'Hide amounts')

// Kept on this device (and kept at sign-out, like the theme); not a `cc-data-*` key, which sign-out clears.
const KEY = 'cc-networth-hidden'
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
// Reaching localStorage can itself throw when the browser blocks site data, so it's fetched inside the try.
const browserStore = (): Store => localStorage

/** Whether amounts were last hidden on this device; shown when nothing is stored or the browser won't say. */
export function readAmountsHidden(store: () => Store = browserStore): boolean {
  try {
    return store().getItem(KEY) === '1'
  } catch {
    return false
  }
}

/** Remembers the choice on this device; if the browser won't store it, it lasts until the page is opened again. */
export function saveAmountsHidden(hidden: boolean, store: () => Store = browserStore) {
  try {
    if (hidden) store().setItem(KEY, '1')
    else store().removeItem(KEY)
  } catch {
    // Private mode or blocked storage.
  }
}
