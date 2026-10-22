import { useEffect, useState } from 'react'

/** Current time, refreshed every minute so a long-open PWA rolls over at midnight. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const tick = () => setNow(new Date())
    const id = setInterval(tick, 60_000)
    // Timers pause while a home-screen app is in the background; catch up as soon as it's back.
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])
  return now
}
