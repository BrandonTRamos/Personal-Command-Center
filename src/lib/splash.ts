// The launch screen (#splash in index.html): the radar icon sweeping until the Today screen's data has loaded,
// with a typed status line and a check as each part arrives.

import { FADE_MS, hideDelay, LINGER_MS, MAX_MS } from './splashTiming'

export type Part = 'brief' | 'tasks' | 'events'
/** Status while each part is the next one still loading, in the order they're shown. */
const STATUS: [Part, string][] = [
  ['brief', 'Pulling today’s brief'],
  ['tasks', 'Checking your tasks'],
  ['events', 'Syncing your calendar'],
]
const waiting = new Set<Part>(STATUS.map(([part]) => part))
/** Whether every part so far was shown from this device's saved copy (no pause on "Locked on" then). */
let allSaved = true
let hidden = false

const splash = () => document.getElementById('splash')
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

let typing: number | undefined
/** Types the status line out a character at a time. */
function setStatus(text: string) {
  const line = splash()?.querySelector('.sp-line')
  if (!line || line.textContent === text) return
  window.clearInterval(typing)
  if (reducedMotion()) {
    line.textContent = text
    return
  }
  let shown = 0
  line.textContent = ''
  typing = window.setInterval(() => {
    line.textContent = text.slice(0, ++shown)
    if (shown >= text.length) window.clearInterval(typing)
  }, 28)
}

function showProgress() {
  const next = STATUS.find(([part]) => waiting.has(part))
  setStatus(next ? next[1] : 'Locked on')
}

/**
 * Fades the launch screen out (once it has shown for MIN_MS since the page started, and after `linger` ms unless
 * everything came from the saved copy) and removes it. It stops catching taps as soon as the fade starts.
 */
export function hideSplash(linger = 0) {
  if (hidden) return
  hidden = true
  const el = splash()
  if (!el) return
  window.setTimeout(
    () => {
      el.classList.add('splash-out')
      window.setTimeout(() => {
        window.clearInterval(typing)
        el.remove()
      }, FADE_MS + 50)
    },
    hideDelay(performance.now(), linger, allSaved && waiting.size === 0),
  )
}

/**
 * A data hook's first answer, or its failure (offline); `saved` when it was shown from this device's saved copy (or
 * demo data). The launch screen goes once all three are in.
 */
export function splashLoaded(part: Part, saved = false) {
  if (!waiting.delete(part)) return
  if (!saved) allSaved = false
  splash()?.querySelector(`[data-part="${part}"]`)?.setAttribute('data-done', '')
  showProgress()
  if (waiting.size === 0) hideSplash(LINGER_MS)
}

if (splash()) {
  showProgress()
  window.setTimeout(
    () => {
      if (hidden) return
      setStatus('Weak signal · opening anyway')
      hideSplash(900)
    },
    Math.max(0, MAX_MS - performance.now()),
  )
}
