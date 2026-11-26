// A yes/no choice kept on this device in localStorage (and kept at sign-out, like the theme; not a `cc-data-*` key,
// which sign-out clears). Blocked storage never throws: reading says no, and a save lasts until the page is reopened.

export type FlagStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
// Reaching localStorage can itself throw when the browser blocks site data, so it's fetched inside the try.
const browserStore = (): FlagStore => localStorage

/** Reads and saves the flag under `key`; each takes the store as a function so tests can hand in their own. */
export function deviceFlag(key: string) {
  return {
    read(store: () => FlagStore = browserStore): boolean {
      try {
        return store().getItem(key) === '1'
      } catch {
        return false
      }
    },
    save(on: boolean, store: () => FlagStore = browserStore) {
      try {
        if (on) store().setItem(key, '1')
        else store().removeItem(key)
      } catch {
        // Private mode or blocked storage.
      }
    },
  }
}
