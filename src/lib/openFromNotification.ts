import { useEffect, useRef } from 'react'

// A "new briefing" notification opens `/?briefing=<id>` (amplify/functions/notify/plan.ts). If the app is already
// open, the service worker posts that URL to it instead of reloading (public/push-sw.js).

function briefingIn(url: string): string | null {
  try {
    return new URL(url, location.origin).searchParams.get('briefing')
  } catch {
    return null
  }
}

/** The briefing the app was opened for, if any. */
export const briefingFromUrl = () => briefingIn(location.href)

/** Calls `onBriefing` when a notification for a briefing is tapped while the app is open. Also tidies the URL. */
export function useOpenFromNotification(onBriefing: (id: string) => void) {
  const latest = useRef(onBriefing)
  useEffect(() => {
    latest.current = onBriefing
  })

  useEffect(() => {
    // Read once at startup (see briefingFromUrl); drop it so a reload doesn't open it again.
    if (briefingFromUrl()) history.replaceState(history.state, '', location.pathname + location.hash)

    const sw = navigator.serviceWorker
    if (!sw) return
    const onMessage = (e: MessageEvent) => {
      const data = e.data as { type?: string; url?: string } | null
      const id = data?.type === 'open' && data.url ? briefingIn(data.url) : null
      if (id) latest.current(id)
    }
    sw.addEventListener('message', onMessage)
    return () => sw.removeEventListener('message', onMessage)
  }, [])
}
