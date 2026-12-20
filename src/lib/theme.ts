import { useSyncExternalStore } from 'react'

/** "system" follows the device's light/dark setting. */
export type ThemePref = 'system' | 'light' | 'dark'

/** The choices, in order, for the desktop sidebar's dropdown and Settings' Appearance switch. */
export const THEME_OPTIONS: { value: ThemePref; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

// Also read by the inline script in index.html, which applies the theme before first paint.
const KEY = 'cc-theme'
// Matches --bg in each theme, for the browser/status bar colour.
const BAR = { light: '#F3F6F8', dark: '#101419' }

const media = window.matchMedia('(prefers-color-scheme: dark)')
const listeners = new Set<() => void>()

function read(): ThemePref {
  try {
    const value = localStorage.getItem(KEY)
    return value === 'light' || value === 'dark' ? value : 'system'
  } catch {
    return 'system'
  }
}

let pref = read()

const resolved = () => (pref === 'system' ? (media.matches ? 'dark' : 'light') : pref)

function apply() {
  const mode = resolved()
  document.documentElement.dataset.theme = mode
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR[mode])
}

function notify() {
  listeners.forEach((listener) => listener())
}

media.addEventListener('change', () => {
  if (pref === 'system') apply()
  notify()
})

export function setThemePref(next: ThemePref) {
  pref = next
  try {
    if (next === 'system') localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, next)
  } catch {
    // Private mode or blocked storage: the choice still applies for this session.
  }
  apply()
  notify()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useThemePref(): ThemePref {
  return useSyncExternalStore(
    subscribe,
    () => pref,
    () => 'system',
  )
}

/** The theme actually showing: the preference, or the device's setting when it's "system". */
export function useResolvedTheme(): 'light' | 'dark' {
  return useSyncExternalStore(subscribe, resolved, () => 'light')
}

apply()
