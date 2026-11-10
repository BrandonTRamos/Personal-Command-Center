// How long the launch screen (src/lib/splash.ts) stays. Pure, so it can be tested without a DOM.

/** Shortest time on screen, from when the page started loading, so it never just blinks. */
export const MIN_MS = 600
/** Never hold the app back on a slow or offline start. */
export const MAX_MS = 5000
/** Pause on "Locked on" after the last part arrives from the network, long enough to see the checks tick. */
export const LINGER_MS = 250
/** Fade-out length; keep in step with the `#splash` transition in src/index.css. */
export const FADE_MS = 250

/**
 * How long to wait before fading out, given `elapsed` ms since the page started and the pause asked for. When every
 * part was shown from this device's saved copy (or demo data), the app is already showing real content, so it goes as
 * soon as MIN_MS allows, with no pause.
 */
export function hideDelay(elapsed: number, linger: number, allSaved = false): number {
  return Math.max(0, MIN_MS - elapsed, allSaved ? 0 : linger)
}
