import { useEffect, useRef } from 'react'

// A notification's URL says what to open (amplify/functions/notify/plan.ts): `/?briefing=<id>` for a new briefing,
// `/?page=orders` for an order update, `/?page=aws` for a failed build, `/?note=<id>` for research findings or a follow-up answer, `/?house=<Job id>` for
// a House booking. If the app is already open, the service worker posts that URL to it instead of reloading
// (public/push-sw.js).

export type NotificationTarget = { briefing: string } | { page: 'orders' | 'aws' } | { note: string } | { house: string }

/** `origin` defaults to the app's own. */
export function targetIn(url: string, origin?: string): NotificationTarget | null {
  let params: URLSearchParams
  try {
    params = new URL(url, origin ?? location.origin).searchParams
  } catch {
    return null
  }
  const briefing = params.get('briefing')
  if (briefing) return { briefing }
  const note = params.get('note')
  if (note) return { note }
  const house = params.get('house')
  if (house) return { house }
  const page = params.get('page')
  if (page === 'orders' || page === 'aws') return { page }
  return null
}

/** What the app was opened for, if a notification opened it. */
export const targetFromUrl = () => targetIn(location.href)

/** The note the app was opened for, if any. */
export const noteFromUrl = () => {
  const target = targetFromUrl()
  return target && 'note' in target ? target.note : null
}

/** The House Job the app was opened for (a booked push), if any. */
export const houseFromUrl = () => {
  const target = targetFromUrl()
  return target && 'house' in target ? target.house : null
}

/** The briefing the app was opened for, if any. */
export const briefingFromUrl = () => {
  const target = targetFromUrl()
  return target && 'briefing' in target ? target.briefing : null
}

/** Calls `onOpen` when a notification is tapped while the app is open. Also tidies the URL. */
export function useOpenFromNotification(onOpen: (target: NotificationTarget) => void) {
  const latest = useRef(onOpen)
  useEffect(() => {
    latest.current = onOpen
  })

  useEffect(() => {
    // Read once at startup (see targetFromUrl); drop it so a reload doesn't open it again.
    if (targetFromUrl()) history.replaceState(history.state, '', location.pathname + location.hash)

    const sw = navigator.serviceWorker
    if (!sw) return
    const onMessage = (e: MessageEvent) => {
      const data = e.data as { type?: string; url?: string } | null
      const target = data?.type === 'open' && data.url ? targetIn(data.url) : null
      if (target) latest.current(target)
    }
    sw.addEventListener('message', onMessage)
    return () => sw.removeEventListener('message', onMessage)
  }, [])
}
