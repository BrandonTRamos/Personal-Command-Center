/**
 * What to do when the sign-in screen's file won't load. It's loaded only when signed out and isn't precached, so a
 * page still running a version from before a deploy asks for a file name that no longer exists. Then: if a newer
 * version is waiting (or arrives), let it take over and reload, once per page session (signed out, there's no
 * unsaved work to lose); otherwise, or offline, the caller shows a message with Try again (which calls this again).
 * No DOM or React imports: SignedIn.tsx passes in the browser parts.
 */

export type SignInLoadDeps<T> = {
  /** The dynamic import of the sign-in screen. Throws when its file can't be fetched. */
  load: () => Promise<T>
  /** Whether a newer service worker is waiting, looking for one first. Throws (or false) when it can't tell. */
  findUpdate: () => Promise<boolean>
  /** Tells the waiting service worker to take over; resolves once it has, or gives up. */
  takeOver: () => Promise<void>
  reload: () => void
  /** Whether this page session has already reloaded for this. */
  reloadedBefore: () => boolean
  /** Records the reload; false when it can't be recorded, so reloading could loop. */
  markReloaded: () => boolean
}

export type SignInLoad<T> = { status: 'loaded'; module: T } | { status: 'reloading' } | { status: 'failed' }

export async function loadOrRecover<T>(deps: SignInLoadDeps<T>): Promise<SignInLoad<T>> {
  try {
    return { status: 'loaded', module: await deps.load() }
  } catch {
    // Fall through to recovery.
  }
  if (deps.reloadedBefore()) return { status: 'failed' }
  let update = false
  try {
    update = await deps.findUpdate()
  } catch {
    update = false
  }
  if (!update || !deps.markReloaded()) return { status: 'failed' }
  try {
    await deps.takeOver()
  } catch {
    // A reload still fetches the page again; the next failure (if any) shows the message.
  }
  deps.reload()
  return { status: 'reloading' }
}
