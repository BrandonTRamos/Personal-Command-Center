/**
 * Who hears about this device's push state: an open Settings toggle and More's Notifications & Settings row. No DOM
 * or AWS imports, so the ordering rules are tested; push.ts keeps the one announcer.
 */
import type { PushState } from './pushRegistration'

export type PushAnnouncer = {
  listen: (listener: (state: PushState) => void) => () => void
  /** Tells every listener. */
  announce: (state: PushState) => PushState
  /** Taken when a check starts, for announceUnlessNewer. */
  mark: () => number
  /** Announces a check's result unless something was announced since `mark`, so a slow check can't undo a toggle. */
  announceUnlessNewer: (mark: number, state: PushState) => PushState
}

export function pushAnnouncer(): PushAnnouncer {
  const listeners = new Set<(state: PushState) => void>()
  let announced = 0
  const announce = (state: PushState) => {
    announced += 1
    for (const listener of listeners) listener(state)
    return state
  }
  return {
    listen: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    announce,
    mark: () => announced,
    announceUnlessNewer: (mark, state) => (mark === announced ? announce(state) : state),
  }
}

/**
 * Shows `check`'s result (unable to verify if it fails), then every announcement; a check that finishes after an
 * announcement is ignored, so turning push on in Settings while More's opening check is still out isn't undone.
 * Returns a function that stops both.
 */
export function followPushState(
  check: () => Promise<PushState>,
  listen: PushAnnouncer['listen'],
  show: (state: PushState) => void,
): () => void {
  let live = true
  let heard = false
  const stopListening = listen((state) => {
    heard = true
    show(state)
  })
  check().then(
    (state) => {
      if (live && !heard) show(state)
    },
    (err) => {
      console.error('Could not check notifications', err)
      if (live && !heard) show('unverified')
    },
  )
  return () => {
    live = false
    stopListening()
  }
}
