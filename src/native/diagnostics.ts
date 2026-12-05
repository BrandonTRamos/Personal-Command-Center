/**
 * What the iPhone app's diagnostics row in Settings (`src/components/NativeDiagnostics.tsx`, ticket 05) shows, for
 * the gate on the phone (ticket 06). Ticket 07 removes the row; `followTaps` is for ticket 08 to keep.
 */
import type { NativeNotifications, Permission } from './notifications'

/**
 * Hands `listener` the address of the tap the app was opened from, then of each tap while it's open, each once.
 * Listens before asking for the first, so no tap falls between the two. Returns a function that stops it; a tap after
 * that is kept for the next page.
 */
export function followTaps(notifications: NativeNotifications, listener: (url: string) => void): () => void {
  let stopped = false
  const stopListening = notifications.onTap(({ url }) => {
    if (!stopped) listener(url)
  })
  notifications.openedFrom().then(
    ({ url }) => {
      if (url !== undefined && !stopped) listener(url)
    },
    // Native code didn't answer: there's no tap to give, and the next one still comes by onTap.
    () => {},
  )
  return () => {
    stopped = true
    stopListening()
  }
}

export type Asked = { permission: Permission; address?: string; error?: string }

/** Whether iOS lets the app notify: `provisional` and `ephemeral` do, quietly. */
export const allowsNotifying = (permission: Permission) =>
  permission === 'granted' || permission === 'provisional' || permission === 'ephemeral'

/** What iOS says now, or `unknown` when native code doesn't answer. */
export function currentPermission(notifications: NativeNotifications): Promise<Permission> {
  return notifications.permission().then(
    ({ permission }) => permission,
    () => 'unknown' as const,
  )
}

/**
 * Asks to notify (iOS asks only the first time) and, when allowed, for the phone's Apple push address. `current` is
 * what iOS said before, kept when asking fails.
 */
export async function askToNotify(notifications: NativeNotifications, current: Permission | null = null): Promise<Asked> {
  let permission: Permission
  try {
    ;({ permission } = await notifications.requestPermission())
  } catch {
    return { permission: current ?? 'unknown', error: 'iOS didn’t answer' }
  }
  if (!allowsNotifying(permission)) return { permission }
  try {
    const { address } = await notifications.register()
    return { permission, address }
  } catch (e) {
    return { permission, error: e instanceof Error ? e.message : 'Apple gave no push address' }
  }
}

export function permissionWords(permission: Permission): string {
  if (permission === 'granted') return 'Allowed'
  if (allowsNotifying(permission)) return 'Allowed quietly'
  switch (permission) {
    case 'denied':
      return 'Not allowed: change it in the iPhone’s Settings > Command > Notifications'
    case 'not-asked':
      return 'Not asked yet'
    default:
      return 'Unknown'
  }
}

/** The row's line for the permission: `null` until iOS has answered. */
export const permissionLine = (permission: Permission | null) => (permission ? permissionWords(permission) : 'Checking…')

/** The row's line for the last tap's address. */
export const tapLine = (tap: string | null) => tap ?? 'None since the app opened'

/** Clears the icon's badge, and says whether it did. */
export function badgeClearedWords(notifications: NativeNotifications): Promise<string> {
  return notifications.setBadge({ count: 0 }).then(
    () => 'Cleared',
    () => 'Couldn’t clear it',
  )
}

/**
 * `CACHE` in `briefingCache.ts`. Not imported from there: importing it here moves that module in the Web app's build,
 * which must stay byte for byte the same.
 */
const BRIEFING_CACHE = 'cc-briefings'

/** The parts of the browser's `caches` this needs. */
export type CacheStore = { has(name: string): Promise<boolean>; open(name: string): Promise<{ keys(): Promise<readonly unknown[]> }> }

/**
 * Whether the browser cache that saved briefings use (`briefingCache.ts`) exists inside the shell, and how many pages
 * are in it. Never makes it: `open` is asked only once `has` says it's there.
 */
export async function briefingCacheWords(store: CacheStore | undefined): Promise<string> {
  if (!store) return 'Not in this shell'
  try {
    if (!(await store.has(BRIEFING_CACHE))) return 'There; no briefings saved yet'
    const count = (await (await store.open(BRIEFING_CACHE)).keys()).length
    return `There; ${count} ${count === 1 ? 'briefing' : 'briefings'} saved`
  } catch (e) {
    return `There, but it couldn’t be read (${e instanceof Error ? e.message : String(e)})`
  }
}
