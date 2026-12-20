import { useEffect, useState } from 'react'

const clocks = new Set<(now: Date) => void>()
let timer: number

function tick() {
  const now = new Date()
  clocks.forEach((update) => update(now))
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

/** Refresh the shared clock between minute ticks, including after a change of device time. */
export function useTickAt(at: number, now: Date) {
  useEffect(() => {
    if (!Number.isFinite(at)) return
    const alarm = window.setTimeout(tick, Math.max(0, at - Date.now()))
    return () => window.clearTimeout(alarm)
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- now forces a fresh timeout delay after a device clock change even when the deadline stays fixed
  }, [at, now])
}
