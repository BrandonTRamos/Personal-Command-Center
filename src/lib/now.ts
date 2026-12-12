import { useEffect, useState } from 'react'

const clocks = new Set<(now: Date) => void>()
let timer: number

function tick() {
  const now = new Date()
  clocks.forEach(update => update(now))
}

/** Fresh on mount, then one shared tick for all visible clocks so React can batch their updates. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    if (!clocks.size) {
      timer = window.setInterval(tick, 60_000)
      // Catch up when iOS resumes a suspended home-screen app.
      document.addEventListener('visibilitychange', tick)
    }
    clocks.add(setNow)
    return () => {
      clocks.delete(setNow)
      if (!clocks.size) {
        window.clearInterval(timer)
        document.removeEventListener('visibilitychange', tick)
      }
    }
  }, [])
  return now
}
