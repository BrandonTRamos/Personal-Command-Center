// The launch screen (#splash in index.html): the radar icon sweeping until the Today screen's data has loaded.

/** At least about half a sweep, so it never just blinks. */
const MIN_MS = 1200
/** Never hold the app back on a slow or offline start. */
const MAX_MS = 5000

type Part = 'tasks' | 'brief' | 'events'
const waiting = new Set<Part>(['tasks', 'brief', 'events'])
let hidden = false

/** Fades the launch screen out (once it has shown for MIN_MS since the page started) and removes it. */
export function hideSplash() {
  if (hidden) return
  hidden = true
  const el = document.getElementById('splash')
  if (!el) return
  window.setTimeout(
    () => {
      el.classList.add('splash-out')
      window.setTimeout(() => el.remove(), 400)
    },
    Math.max(0, MIN_MS - performance.now()),
  )
}

/** A data hook's first answer, or its failure (offline). The launch screen goes once all three are in. */
export function splashLoaded(part: Part) {
  waiting.delete(part)
  if (waiting.size === 0) hideSplash()
}

window.setTimeout(hideSplash, Math.max(0, MAX_MS - performance.now()))
